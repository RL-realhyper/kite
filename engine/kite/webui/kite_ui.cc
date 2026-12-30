#include "chrome/browser/ui/webui/kite/kite_ui.h"

#include <memory>

#include "chrome/browser/profiles/profile.h"
#include "chrome/browser/ui/webui/kite/kite_containers_handler.h"
#include "chrome/browser/ui/webui/kite/kite_downloads_handler.h"
#include "chrome/browser/ui/webui/kite/kite_languages_handler.h"
#include "chrome/browser/ui/webui/kite/kite_panel_handler.h"
#include "chrome/browser/ui/webui/kite/kite_password_handler.h"
#include "chrome/browser/ui/webui/kite/kite_prefs_handler.h"
#include "chrome/browser/ui/webui/kite/kite_profiles_handler.h"
#include "chrome/browser/ui/webui/kite/kite_sites_handler.h"
#include "chrome/browser/ui/webui/kite/kite_start_handler.h"
#include "chrome/browser/ui/webui/kite/kite_sync_handler.h"
#include "chrome/browser/ui/webui/kite/kite_translator_handler.h"
#include "chrome/browser/ui/webui/kite/kite_update_handler.h"
#include "chrome/browser/ui/webui/kite/kite_vane_handler.h"
#include "chrome/browser/ui/webui/kite/kite_vpn_handler.h"
#include "chrome/browser/ui/webui/kite/kite_workspaces_handler.h"
#include "chrome/grit/kite_webui_resources.h"
#include "chrome/grit/kite_webui_resources_map.h"
#include "content/public/browser/web_ui.h"
#include "content/public/browser/web_ui_data_source.h"
#include "services/network/public/mojom/content_security_policy.mojom.h"
#include "ui/webui/webui_util.h"

KiteUI::KiteUI(content::WebUI* web_ui) : content::WebUIController(web_ui) {
  content::WebUIDataSource* source = content::WebUIDataSource::CreateAndAdd(
      Profile::FromWebUI(web_ui), kKiteUIHost);
  webui::SetupWebUIDataSource(source, kKiteWebuiResources,
                              IDR_KITE_WEBUI_SETTINGS_HTML);
  source->AddResourcePath("settings", IDR_KITE_WEBUI_SETTINGS_HTML);
  source->AddResourcePath("downloads", IDR_KITE_WEBUI_DOWNLOADS_HTML);
  source->AddResourcePath("welcome", IDR_KITE_WEBUI_WELCOME_HTML);
  source->AddResourcePath("scratchpad", IDR_KITE_WEBUI_SCRATCHPAD_HTML);
  source->AddResourcePath("files", IDR_KITE_WEBUI_FILES_HTML);
  source->AddResourcePath("panel", IDR_KITE_WEBUI_PANEL_HTML);
  source->AddResourcePath("passwords", IDR_KITE_WEBUI_PASSWORDS_HTML);
  source->AddResourcePath("shield", IDR_KITE_WEBUI_SHIELD_HTML);
  source->AddResourcePath("sync", IDR_KITE_WEBUI_SYNC_HTML);
  source->AddResourcePath("translator", IDR_KITE_WEBUI_TRANSLATOR_HTML);
  source->AddResourcePath("vpn", IDR_KITE_WEBUI_VPN_HTML);
  source->AddResourcePath("workspaces", IDR_KITE_WEBUI_WORKSPACES_HTML);
  source->SetRequestFilter(
      base::BindRepeating(&kite::TranslatorService::IsFile),
      base::BindRepeating(
          &kite::TranslatorService::ReadFile,
          kite::TranslatorService::FolderFor(Profile::FromWebUI(web_ui))));
  source->DisableTrustedTypesCSP();
  source->OverrideContentSecurityPolicy(
      network::mojom::CSPDirectiveName::MediaSrc, "media-src blob:;");
  source->OverrideContentSecurityPolicy(
      network::mojom::CSPDirectiveName::ScriptSrc,
      "script-src 'self' 'wasm-unsafe-eval';");
  source->OverrideContentSecurityPolicy(
      network::mojom::CSPDirectiveName::WorkerSrc, "worker-src 'self';");
  source->OverrideContentSecurityPolicy(
      network::mojom::CSPDirectiveName::StyleSrc,
      "style-src 'self' 'unsafe-inline';");
  source->OverrideContentSecurityPolicy(
      network::mojom::CSPDirectiveName::ImgSrc, "img-src 'self' data: blob:;");
  source->OverrideContentSecurityPolicy(
      network::mojom::CSPDirectiveName::FontSrc, "font-src 'self' data:;");
  source->OverrideContentSecurityPolicy(
      network::mojom::CSPDirectiveName::ConnectSrc, "connect-src 'self';");
  web_ui->AddMessageHandler(std::make_unique<KiteContainersHandler>());
  web_ui->AddMessageHandler(std::make_unique<KiteDownloadsHandler>());
  web_ui->AddMessageHandler(std::make_unique<KiteLanguagesHandler>());
  web_ui->AddMessageHandler(std::make_unique<KitePanelHandler>());
  web_ui->AddMessageHandler(std::make_unique<KitePasswordHandler>());
  web_ui->AddMessageHandler(std::make_unique<KitePrefsHandler>());
  web_ui->AddMessageHandler(std::make_unique<KiteProfilesHandler>());
  web_ui->AddMessageHandler(std::make_unique<KiteSitesHandler>());
  web_ui->AddMessageHandler(std::make_unique<KiteStartHandler>());
  web_ui->AddMessageHandler(std::make_unique<KiteSyncHandler>());
  web_ui->AddMessageHandler(std::make_unique<KiteTranslatorHandler>());
  web_ui->AddMessageHandler(std::make_unique<KiteUpdateHandler>());
  web_ui->AddMessageHandler(std::make_unique<KiteVaneHandler>());
  web_ui->AddMessageHandler(std::make_unique<KiteVpnHandler>());
  web_ui->AddMessageHandler(std::make_unique<KiteWorkspacesHandler>());
}

KiteUI::~KiteUI() = default;
