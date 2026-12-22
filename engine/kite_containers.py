import kite_features as features

NEW_TAB_INSTANCE = """  scoped_refptr<content::SiteInstance> initial_site_instance_for_new_contents =
      params.opener ? params.opener->GetSiteInstance()
                    : tab_util::GetSiteInstanceForNewTab(
                          params.browser->GetProfile(), url);
"""
CONTAINER_INSTANCE = """  if (!params.opener) {
    if (auto container = kite::SiteInstanceForLink(params, url)) {
      initial_site_instance_for_new_contents = std::move(container);
    }
  }
"""
NAVIGATE = """base::WeakPtr<content::NavigationHandle> Navigate(NavigateParams* params) {
"""
RESTORED = """  std::unique_ptr<WebContents> web_contents =
      WebContents::CreateWithSessionStorage(create_params,
                                            session_storage_namespace_map);
"""
RESTORED_IN_CONTAINER = """  std::unique_ptr<WebContents> web_contents;
  if (auto container =
          kite::SiteInstanceForRestoredTab(browser->GetProfile(), extra_data)) {
    WebContents::CreateParams in_container(browser->GetProfile(),
                                           std::move(container));
    in_container.initially_hidden = initially_hidden;
    in_container.last_active_time_ticks = last_active_time_ticks;
    in_container.last_active_time = last_active_time;
    web_contents = WebContents::Create(in_container);
  } else {
    web_contents = WebContents::CreateWithSessionStorage(
        create_params, session_storage_namespace_map);
  }
"""
CLOSED_TAB = """  glic::PopulateGlicExtraData(tab, &extra_data);
"""
REMEMBER_CLOSED = """  if (const std::string container = kite::ContainerOf(tab->GetContents());
      !container.empty()) {
    extra_data[kite::kContainerKey] = container;
  }
"""
SAVED_TAB = "  // Record the association between the sessionStorage namespace and the tab.\n"
REMEMBER_SAVED = """  if (const std::string container = kite::ContainerOf(tab);
      !container.empty()) {
    command_storage_manager()->AppendRebuildCommand(
        sessions::CreateAddTabExtraDataCommand(
            session_id, kite::kContainerKey, container));
  }

"""
CLEARING = """               "ChromeBrowsingDataRemoverDelegate::RemoveEmbedderData");
"""
CLEAR_CONTAINERS = """  if (filter_builder->MatchesAllOriginsAndDomains()) {
    kite::ClearContainers(profile_, remove_mask, delete_begin, delete_end);
  }
"""
SEPARATE_WINDOW = """    } else {
      site_instance = SiteInstance::Create(GetBrowserContext());
    }
  } else {
    site_instance = source_site_instance;
"""
SEPARATE_WINDOW_IN_CONTAINER = """    } else if (base::StartsWith(partition_config.partition_domain(),
                                "kite-container-")) {
      site_instance = SiteInstance::CreateForFixedStoragePartition(
          GetBrowserContext(), params.target_url, partition_config);
"""
HEADER = "chrome/browser/kite/containers.h"


def apply(src):
    browser = src / "chrome/browser"
    navigator = browser / "ui/navigator/browser_navigator.cc"
    features.add_include(navigator, "chrome/browser/ui/navigator/browser_navigator.h", HEADER)
    features.replace_once(navigator, NEW_TAB_INSTANCE, NEW_TAB_INSTANCE + CONTAINER_INSTANCE)
    features.replace_once(navigator, NAVIGATE, NAVIGATE + "  kite::LeaveContainerForBrowserPages(*params);\n")
    restore = browser / "ui/browser_tabrestore.cc"
    features.add_include(restore, "chrome/browser/ui/browser_tabrestore.h", HEADER)
    features.replace_once(restore, RESTORED, RESTORED_IN_CONTAINER)
    closed = browser / "ui/browser_live_tab_context.cc"
    features.add_include(closed, "chrome/browser/ui/browser_live_tab_context.h", HEADER)
    features.replace_once(closed, CLOSED_TAB, CLOSED_TAB + REMEMBER_CLOSED)
    session = browser / "sessions/session_service_base.cc"
    features.add_include(session, "chrome/browser/sessions/session_service_base.h", HEADER)
    features.replace_once(session, SAVED_TAB, REMEMBER_SAVED + SAVED_TAB)
    remover = browser / "browsing_data/chrome_browsing_data_remover_delegate.cc"
    features.add_include(remover, "chrome/browser/browsing_data/chrome_browsing_data_remover_delegate.h", HEADER)
    features.replace_once(remover, CLEARING, CLEARING + CLEAR_CONTAINERS)
    windows = src / "content/browser/web_contents/web_contents_impl.cc"
    features.replace_once(windows, SEPARATE_WINDOW, SEPARATE_WINDOW_IN_CONTAINER + SEPARATE_WINDOW)
