#ifndef CHROME_BROWSER_UI_WEBUI_KITE_KITE_UI_H_
#define CHROME_BROWSER_UI_WEBUI_KITE_KITE_UI_H_

#include "content/public/browser/web_ui_controller.h"
#include "content/public/browser/webui_config.h"
#include "content/public/common/url_constants.h"

class KiteUI;

inline constexpr char kKiteUIHost[] = "kite";

class KiteUIConfig : public content::DefaultWebUIConfig<KiteUI> {
 public:
  KiteUIConfig()
      : DefaultWebUIConfig(content::kChromeUIScheme, kKiteUIHost) {}
};

class KiteUI : public content::WebUIController {
 public:
  explicit KiteUI(content::WebUI* web_ui);

  KiteUI(const KiteUI&) = delete;
  KiteUI& operator=(const KiteUI&) = delete;

  ~KiteUI() override;
};

#endif  // CHROME_BROWSER_UI_WEBUI_KITE_KITE_UI_H_
