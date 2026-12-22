#ifndef CHROME_BROWSER_KITE_ELEMENT_BLOCKER_H_
#define CHROME_BROWSER_KITE_ELEMENT_BLOCKER_H_

#include <optional>
#include <string>
#include <string_view>

#include "base/memory/weak_ptr.h"
#include "base/timer/timer.h"
#include "base/values.h"
#include "components/prefs/pref_change_registrar.h"
#include "content/public/browser/web_contents_observer.h"
#include "content/public/browser/web_contents_user_data.h"
#include "ui/gfx/geometry/point_f.h"

class PrefService;

namespace kite {

inline constexpr char kHiddenPartsPrefName[] = "kite.hidden_parts";

class ElementBlocker : public content::WebContentsObserver,
                       public content::WebContentsUserData<ElementBlocker> {
 public:
  ElementBlocker(const ElementBlocker&) = delete;
  ElementBlocker& operator=(const ElementBlocker&) = delete;
  ~ElementBlocker() override;

  static bool WorksOn(content::WebContents* contents);
  static void Start(content::WebContents* contents,
                    std::optional<gfx::PointF> place);
  static void ShowAgain(PrefService* prefs,
                        const std::string& host,
                        std::string_view part);
  static void ShowAllAgain(PrefService* prefs, const std::string& host);

  void DidFinishNavigation(content::NavigationHandle* handle) override;
  void DOMContentLoaded(content::RenderFrameHost* frame) override;
  void DocumentOnLoadCompletedInPrimaryMainFrame() override;

 private:
  friend class content::WebContentsUserData<ElementBlocker>;
  explicit ElementBlocker(content::WebContents* contents);

  PrefService* prefs();
  std::string Host();
  void Pick(std::optional<gfx::PointF> place);
  void AskPicker();
  void OnAnswer(std::string host, base::Value answer);
  size_t HiddenHere();
  bool Remember(const std::string& host, const std::string& part);
  void HideParts();

  PrefChangeRegistrar registrar_;
  base::RepeatingTimer asking_;
  bool hid_something_ = false;
  base::WeakPtrFactory<ElementBlocker> weak_factory_{this};

  WEB_CONTENTS_USER_DATA_KEY_DECL();
};

}  // namespace kite

#endif  // CHROME_BROWSER_KITE_ELEMENT_BLOCKER_H_
