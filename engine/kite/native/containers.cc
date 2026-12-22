#include "chrome/browser/kite/containers.h"

#include <algorithm>
#include <array>
#include <memory>
#include <utility>

#include "base/functional/callback_helpers.h"
#include "base/strings/strcat.h"
#include "base/strings/string_util.h"
#include "base/strings/utf_string_conversions.h"
#include "base/values.h"
#include "chrome/browser/profiles/profile.h"
#include "components/prefs/pref_service.h"
#include "content/public/browser/browsing_data_remover.h"
#include "content/public/browser/navigation_controller.h"
#include "content/public/browser/security_principal.h"
#include "content/public/browser/site_instance.h"
#include "content/public/browser/storage_partition.h"
#include "content/public/browser/storage_partition_config.h"
#include "content/public/browser/web_contents.h"
#include "content/public/common/referrer.h"
#include "third_party/blink/public/common/storage_key/storage_key.h"
#include "ui/base/page_transition_types.h"
#include "url/gurl.h"

#if BUILDFLAG(IS_ANDROID)
#include "base/memory/weak_ptr.h"
#include "base/no_destructor.h"
#include "chrome/browser/ui/android/tab_model/tab_model.h"
#include "chrome/browser/ui/android/tab_model/tab_model_list.h"
#else
#include "chrome/browser/ui/browser_window/public/browser_window_interface.h"
#include "chrome/browser/ui/navigator/browser_navigator_params.h"
#include "chrome/browser/ui/tabs/tab_enums.h"
#include "chrome/browser/ui/tabs/tab_strip_model.h"
#endif

namespace kite {

namespace {

constexpr char kDomainStart[] = "kite-container-";
constexpr size_t kMaxIdLength = 24;

std::string DomainOf(const std::string& id) {
  return base::StrCat({kDomainStart, id});
}

content::StoragePartitionConfig PartitionOf(Profile* profile,
                                            const std::string& id) {
  return content::StoragePartitionConfig::Create(profile, DomainOf(id),
                                                 std::string(), false);
}

std::string ContainerOf(content::SiteInstance* instance) {
  if (!instance) {
    return std::string();
  }
  const std::string& domain = instance->GetSecurityPrincipal()
                                  .GetStoragePartitionConfig()
                                  .partition_domain();
  return base::StartsWith(domain, kDomainStart)
             ? domain.substr(sizeof(kDomainStart) - 1)
             : std::string();
}

const base::DictValue* FindContainer(Profile* profile, const std::string& id) {
  for (const base::Value& item :
       profile->GetPrefs()->GetList(kContainersPrefName)) {
    const std::string* found =
        item.is_dict() ? item.GetDict().FindString("id") : nullptr;
    if (found && *found == id) {
      return &item.GetDict();
    }
  }
  return nullptr;
}

bool MayOpenIn(Profile* profile, const std::string& id, const GURL& url) {
  return !profile->IsOffTheRecord() && FindContainer(profile, id) &&
         url.SchemeIsHTTPOrHTTPS();
}

void Load(content::WebContents* page, const GURL& url) {
  page->GetController().LoadURL(url, content::Referrer(),
                                ui::PAGE_TRANSITION_AUTO_TOPLEVEL,
                                std::string());
}

#if BUILDFLAG(IS_ANDROID)
base::WeakPtr<content::WebContents>& Remembered() {
  static base::NoDestructor<base::WeakPtr<content::WebContents>> page;
  return *page;
}
#else
bool IsBrowserPage(const GURL& url) {
  return url.SchemeIs("chrome") || url.SchemeIs("chrome-untrusted") ||
         url.SchemeIs("chrome-extension") || url.SchemeIs("devtools") ||
         url.SchemeIs("view-source");
}
#endif

}  // namespace

base::ListValue DefaultContainers() {
  base::ListValue list;
  for (const auto& [id, name, color] :
       {std::array{"personal", "Personal", "sky"},
        std::array{"work", "Work", "rose"},
        std::array{"banking", "Banking", "mint"},
        std::array{"shopping", "Shopping", "gold"}}) {
    base::DictValue item;
    item.Set("id", id);
    item.Set("name", name);
    item.Set("color", color);
    list.Append(std::move(item));
  }
  return list;
}

bool IsContainerId(const std::string& id) {
  return !id.empty() && id.size() <= kMaxIdLength &&
         std::ranges::all_of(id, [](char c) {
           return base::IsAsciiLower(c) || base::IsAsciiDigit(c);
         });
}

std::string ContainerOf(content::WebContents* contents) {
  return contents ? ContainerOf(contents->GetSiteInstance()) : std::string();
}

SkColor ContainerColor(Profile* profile, const std::string& id) {
  const base::DictValue* container = FindContainer(profile, id);
  const std::string* color =
      container ? container->FindString("color") : nullptr;
  for (const auto& [name, value] : {std::pair{"sky", 0x4A8BFF},
                                    std::pair{"lavender", 0x7C5CFF},
                                    std::pair{"rose", 0xE0579B},
                                    std::pair{"gold", 0xE8A33A},
                                    std::pair{"mint", 0x2DA37A}}) {
    if (color && *color == name) {
      return SkColorSetA(static_cast<SkColor>(value), SK_AlphaOPAQUE);
    }
  }
  return SkColorSetRGB(0x5B, 0x6B, 0x8C);
}

std::u16string ContainerName(Profile* profile, const std::string& id) {
  const base::DictValue* container = FindContainer(profile, id);
  const std::string* name =
      container ? container->FindString("name") : nullptr;
  return name && !name->empty() ? base::UTF8ToUTF16(*name) : u"Container";
}

scoped_refptr<content::SiteInstance> ContainerSiteInstance(
    Profile* profile,
    const std::string& id,
    const GURL& url) {
  return content::SiteInstance::CreateForFixedStoragePartition(
      profile, url, PartitionOf(profile, id));
}

scoped_refptr<content::SiteInstance> SiteInstanceForRestoredTab(
    Profile* profile,
    const std::map<std::string, std::string>& extra_data) {
  const auto found = extra_data.find(kContainerKey);
  if (found == extra_data.end() || !IsContainerId(found->second) ||
      profile->IsOffTheRecord()) {
    return nullptr;
  }
  return ContainerSiteInstance(profile, found->second, GURL());
}

#if BUILDFLAG(IS_ANDROID)
std::unique_ptr<content::WebContents> ContentsForLink(
    content::WebContents* source,
    const GURL& url,
    bool hidden) {
  const std::string id = ContainerOf(source);
  if (id.empty() || !url.SchemeIsHTTPOrHTTPS()) {
    return nullptr;
  }
  Profile* profile = Profile::FromBrowserContext(source->GetBrowserContext());
  content::WebContents::CreateParams create(
      profile, ContainerSiteInstance(profile, id, url));
  create.initially_hidden = hidden;
  return content::WebContents::Create(create);
}

void RememberContainer(content::WebContents* contents,
                       std::map<std::string, std::string>& extra_data) {
  const std::string container = ContainerOf(contents);
  if (container.empty()) {
    extra_data.erase(kContainerKey);
  } else {
    extra_data[kContainerKey] = container;
  }
}

void RememberPage(content::WebContents* page) {
  Remembered() = page ? page->GetWeakPtr() : nullptr;
}

content::WebContents* RememberedPage() {
  return Remembered().get();
}

void OpenInContainer(content::WebContents* page,
                     const std::string& id,
                     const GURL& url) {
  TabModel* tabs = TabModelList::GetTabModelForWebContents(page);
  if (!tabs || !MayOpenIn(tabs->GetProfile(), id, url)) {
    return;
  }
  std::unique_ptr<content::WebContents> contents =
      content::WebContents::Create(content::WebContents::CreateParams(
          tabs->GetProfile(),
          ContainerSiteInstance(tabs->GetProfile(), id, url)));
  content::WebContents* opened = contents.get();
  if (tabs->CreateTab(nullptr, std::move(contents), TabModel::kInvalidIndex,
                      TabModel::TabLaunchType::FROM_CHROME_UI,
                      /*should_pin=*/false)) {
    Load(opened, url);
  }
}
#else
scoped_refptr<content::SiteInstance> SiteInstanceForLink(
    const NavigateParams& params,
    const GURL& url) {
  Profile* profile = params.browser->GetProfile();
  if (profile->IsOffTheRecord() || !url.SchemeIsHTTPOrHTTPS() ||
      !ui::PageTransitionCoreTypeIs(params.transition,
                                    ui::PAGE_TRANSITION_LINK)) {
    return nullptr;
  }
  content::SiteInstance* source = params.source_site_instance.get();
  if (!source && params.source_contents) {
    source = params.source_contents->GetSiteInstance();
  }
  if (!source || source->GetBrowserContext() != profile) {
    return nullptr;
  }
  const std::string id = ContainerOf(source);
  return id.empty() ? nullptr : ContainerSiteInstance(profile, id, url);
}

void LeaveContainerForBrowserPages(NavigateParams& params) {
  using Disposition = decltype(params.disposition);
  if (params.disposition == Disposition::kCurrentTab &&
      params.source_contents && IsBrowserPage(params.url) &&
      !ContainerOf(params.source_contents.get()).empty()) {
    params.disposition = Disposition::kNewForegroundTab;
    params.source_site_instance = nullptr;
  }
}

void OpenInContainer(BrowserWindowInterface* browser,
                     const std::string& id,
                     const GURL& url) {
  Profile* profile = browser->GetProfile();
  if (!MayOpenIn(profile, id, url)) {
    return;
  }
  std::unique_ptr<content::WebContents> contents =
      content::WebContents::Create(content::WebContents::CreateParams(
          profile, ContainerSiteInstance(profile, id, url)));
  content::WebContents* opened = contents.get();
  browser->GetTabStripModel()->AddWebContents(
      std::move(contents), -1, ui::PAGE_TRANSITION_AUTO_TOPLEVEL,
      AddTabTypes::ADD_ACTIVE);
  Load(opened, url);
}
#endif

void ClearContainers(Profile* profile,
                     uint64_t remove_mask,
                     base::Time begin,
                     base::Time end) {
  if (profile->IsOffTheRecord() ||
      !(remove_mask & content::BrowsingDataRemover::DATA_TYPE_COOKIES)) {
    return;
  }
  for (const base::Value& item :
       profile->GetPrefs()->GetList(kContainersPrefName)) {
    const std::string* id =
        item.is_dict() ? item.GetDict().FindString("id") : nullptr;
    if (id && IsContainerId(*id)) {
      profile->GetStoragePartition(PartitionOf(profile, *id))
          ->ClearData(content::StoragePartition::REMOVE_DATA_MASK_ALL,
                      blink::StorageKey(), begin, end, base::DoNothing());
    }
  }
}

void ForgetContainer(Profile* profile, const std::string& id) {
  profile->AsyncObliterateStoragePartition(DomainOf(id), base::DoNothing(),
                                           base::DoNothing());
}

}  // namespace kite
