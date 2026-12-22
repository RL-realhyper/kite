#include "chrome/browser/kite/element_blocker.h"

#include <utility>

#include "base/functional/bind.h"
#include "base/json/json_writer.h"
#include "base/location.h"
#include "base/strings/strcat.h"
#include "base/strings/string_number_conversions.h"
#include "base/strings/utf_string_conversions.h"
#include "base/time/time.h"
#include "chrome/browser/profiles/profile.h"
#include "chrome/common/chrome_isolated_world_ids.h"
#include "chrome/grit/kite_shield_resources.h"
#include "components/prefs/pref_service.h"
#include "components/prefs/scoped_user_pref_update.h"
#include "content/public/browser/navigation_handle.h"
#include "content/public/browser/render_frame_host.h"
#include "content/public/browser/web_contents.h"
#include "ui/base/resource/resource_bundle.h"
#include "url/gurl.h"

namespace kite {

namespace {

constexpr base::TimeDelta kAskEvery = base::Milliseconds(200);
constexpr size_t kMostSites = 1000;
constexpr size_t kMostParts = 200;
constexpr size_t kLongestPart = 1000;

std::string_view Script(int id) {
  return ui::ResourceBundle::GetSharedInstance().GetRawDataResource(id);
}

bool IsSafePart(const std::string& part) {
  return !part.empty() && part.size() <= kLongestPart &&
         part.find_first_of("{}<;\n\r") == std::string::npos;
}

void Run(content::WebContents* contents,
         const std::string& script,
         content::RenderFrameHost::JavaScriptResultCallback callback) {
  content::RenderFrameHost* frame = contents->GetPrimaryMainFrame();
  if (frame->IsRenderFrameLive()) {
    frame->ExecuteJavaScriptInIsolatedWorld(base::UTF8ToUTF16(script),
                                            std::move(callback),
                                            ISOLATED_WORLD_ID_CHROME_INTERNAL);
  }
}

}  // namespace

ElementBlocker::ElementBlocker(content::WebContents* contents)
    : content::WebContentsObserver(contents),
      content::WebContentsUserData<ElementBlocker>(*contents) {
  registrar_.Init(prefs());
  registrar_.Add(kHiddenPartsPrefName,
                 base::BindRepeating(&ElementBlocker::HideParts,
                                     base::Unretained(this)));
}

ElementBlocker::~ElementBlocker() = default;

bool ElementBlocker::WorksOn(content::WebContents* contents) {
  return contents && FromWebContents(contents) &&
         contents->GetLastCommittedURL().SchemeIsHTTPOrHTTPS();
}

void ElementBlocker::Start(content::WebContents* contents,
                           std::optional<gfx::PointF> place) {
  if (WorksOn(contents)) {
    FromWebContents(contents)->Pick(place);
  }
}

void ElementBlocker::ShowAgain(PrefService* prefs,
                               const std::string& host,
                               std::string_view part) {
  ScopedDictPrefUpdate update(prefs, kHiddenPartsPrefName);
  base::ListValue* parts = update->FindList(host);
  if (!parts) {
    return;
  }
  parts->EraseIf([part](const base::Value& value) {
    return value.is_string() && value.GetString() == part;
  });
  if (parts->empty()) {
    update->Remove(host);
  }
}

void ElementBlocker::ShowAllAgain(PrefService* prefs, const std::string& host) {
  ScopedDictPrefUpdate update(prefs, kHiddenPartsPrefName);
  update->Remove(host);
}

PrefService* ElementBlocker::prefs() {
  return Profile::FromBrowserContext(web_contents()->GetBrowserContext())
      ->GetPrefs();
}

std::string ElementBlocker::Host() {
  const GURL& address = web_contents()->GetLastCommittedURL();
  return address.SchemeIsHTTPOrHTTPS() ? std::string(address.host())
                                       : std::string();
}

size_t ElementBlocker::HiddenHere() {
  const base::ListValue* parts =
      prefs()->GetDict(kHiddenPartsPrefName).FindList(Host());
  return parts ? parts->size() : 0;
}

void ElementBlocker::Pick(std::optional<gfx::PointF> place) {
  const std::string start =
      place ? base::StrCat({"{x:", base::NumberToString(place->x()),
                            ",y:", base::NumberToString(place->y()), "}"})
            : "null";
  Run(web_contents(),
      base::StrCat({Script(IDR_KITE_SHIELD_PICKER), "(", start, ",",
                    base::NumberToString(HiddenHere()), ")"}),
      base::NullCallback());
  asking_.Start(FROM_HERE, kAskEvery,
                base::BindRepeating(&ElementBlocker::AskPicker,
                                    base::Unretained(this)));
}

void ElementBlocker::AskPicker() {
  const std::string host = Host();
  if (host.empty() ||
      !web_contents()->GetPrimaryMainFrame()->IsRenderFrameLive()) {
    asking_.Stop();
    return;
  }
  Run(web_contents(), "globalThis.kitePicker?.take()",
      base::BindOnce(&ElementBlocker::OnAnswer, weak_factory_.GetWeakPtr(),
                     host));
}

void ElementBlocker::OnAnswer(std::string host, base::Value answer) {
  if (!answer.is_dict() || host != Host()) {
    asking_.Stop();
    return;
  }
  const base::DictValue& said = answer.GetDict();
  if (const std::string* part = said.FindString("block")) {
    Remember(host, *part);
  } else if (const std::string* shown = said.FindString("show")) {
    ShowAgain(prefs(), host, *shown);
  } else if (said.FindBool("showAll").value_or(false)) {
    ShowAllAgain(prefs(), host);
  } else if (!said.FindBool("open").value_or(false)) {
    asking_.Stop();
  }
}

bool ElementBlocker::Remember(const std::string& host,
                              const std::string& part) {
  if (!IsSafePart(part)) {
    return false;
  }
  ScopedDictPrefUpdate update(prefs(), kHiddenPartsPrefName);
  if (!update->contains(host) && update->size() >= kMostSites) {
    return false;
  }
  base::ListValue* parts = update->EnsureList(host);
  if (parts->size() >= kMostParts || parts->contains(part)) {
    return false;
  }
  parts->Append(part);
  return true;
}

void ElementBlocker::HideParts() {
  const std::string host = Host();
  const base::ListValue* parts =
      host.empty() ? nullptr
                   : prefs()->GetDict(kHiddenPartsPrefName).FindList(host);
  if (!parts && !hid_something_) {
    return;
  }
  base::ListValue safe;
  if (parts) {
    for (const base::Value& part : *parts) {
      if (part.is_string() && IsSafePart(part.GetString())) {
        safe.Append(part.GetString());
      }
    }
  }
  const std::optional<std::string> list = base::WriteJson(safe);
  if (!list) {
    return;
  }
  hid_something_ = !safe.empty();
  Run(web_contents(),
      base::StrCat({Script(IDR_KITE_SHIELD_HIDE), "(", *list, ")"}),
      base::NullCallback());
}

void ElementBlocker::DidFinishNavigation(content::NavigationHandle* handle) {
  if (!handle->IsInPrimaryMainFrame() || !handle->HasCommitted() ||
      handle->IsSameDocument()) {
    return;
  }
  asking_.Stop();
  hid_something_ = handle->IsServedFromBackForwardCache();
  HideParts();
}

void ElementBlocker::DOMContentLoaded(content::RenderFrameHost* frame) {
  if (frame->IsInPrimaryMainFrame()) {
    HideParts();
  }
}

void ElementBlocker::DocumentOnLoadCompletedInPrimaryMainFrame() {
  HideParts();
}

WEB_CONTENTS_USER_DATA_KEY_IMPL(ElementBlocker);

}  // namespace kite
