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

SAVED_BUFFER = """    const std::vector<sessions::SerializedNavigationEntry>& navigations,
    int current_entry) {
  base::Pickle pickle = WriteSerializedNavigationsAsPickle(
      is_off_the_record, navigations, current_entry);
"""
SAVED_BUFFER_IN_CONTAINER = """    const std::vector<sessions::SerializedNavigationEntry>& navigations,
    int current_entry,
    const std::string& container = std::string()) {
  base::Pickle pickle = WriteSerializedNavigationsAsPickle(
      is_off_the_record, navigations, current_entry);
  WriteContainer(container, pickle);
"""
SAVED_BUFFER_START = """ScopedJavaLocalRef<jobject> WriteSerializedNavigationsAsByteBuffer(
    JNIEnv* env,
"""
SAVED_CONTAINER = """void WriteContainer(const std::string& container, base::Pickle& pickle) {
  if (!container.empty()) {
    pickle.WriteString(container);
  }
}

std::string ReadContainer(base::span<const uint8_t> buffer) {
  base::PickleIterator iter = base::PickleIterator::WithData(buffer);
  StateHeader header;
  if (!ReadStateHeaderFromPickle(&iter, &header)) {
    return std::string();
  }
  for (int i = 0; i < header.entry_count; ++i) {
    if (!iter.ReadData()) {
      return std::string();
    }
  }
  std::string container;
  return iter.ReadString(&container) && kite::IsContainerId(container)
             ? container
             : std::string();
}

"""
SAVED_PAGES = """  return WriteSerializedNavigationsAsPickle(
      web_contents->GetBrowserContext()->IsOffTheRecord(), serialized,
      controller.GetLastCommittedEntryIndex());
"""
SAVED_PAGES_IN_CONTAINER = """  base::Pickle pickle = WriteSerializedNavigationsAsPickle(
      web_contents->GetBrowserContext()->IsOffTheRecord(), serialized,
      controller.GetLastCommittedEntryIndex());
  WriteContainer(kite::ContainerOf(web_contents), pickle);
  return pickle;
"""
SHORTENED = "      env, is_off_the_record, navigations, current_entry_index);\n"
LENGTHENED = "      env, is_off_the_record, navigations, new_entry_index);\n"
RESTORED_STATE = "  WebContents::CreateParams params(browser_context);\n"
RESTORED_STATE_IN_CONTAINER = """  Profile* profile = Profile::FromBrowserContext(browser_context);
  const std::string container =
      profile->IsOffTheRecord() ? std::string() : ReadContainer(buffer);
  WebContents::CreateParams params(
      browser_context,
      container.empty()
          ? nullptr
          : kite::ContainerSiteInstance(profile, container, GURL()));
"""
CLOSED_ANDROID_TAB = "    glic::PopulateGlicExtraData(tab_android, &extra_data);\n"
RESTORED_ANDROID_TAB = "  auto params = content::WebContents::CreateParams(profile);\n"
RESTORED_ANDROID_TAB_IN_CONTAINER = """  auto params = content::WebContents::CreateParams(
      profile, kite::SiteInstanceForRestoredTab(profile, tab.extra_data));
"""
CLOSED_AT = """AndroidLiveTabContextCloseWrapper::GetExtraDataForTab(
    int relative_index) const {
"""
CLOSED_AT_CONTENTS = """  content::WebContents* closed =
      scoped_web_contents_ ? scoped_web_contents_->web_contents()
                           : GetTabAt(relative_index)->web_contents();
"""
CLOSED_AT_OLD = "    return AndroidLiveTabContext::GetExtraDataForTab(relative_index);\n"
CLOSED_AT_OLD_IN_CONTAINER = """    std::map<std::string, std::string> found =
        AndroidLiveTabContext::GetExtraDataForTab(relative_index);
    kite::RememberContainer(closed, found);
    return found;
"""
CLOSED_AT_NEW = "  glic::PopulateGlicExtraData(tab_android, &extra_data);\n"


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
    apply_shared(src)


def apply_shared(src):
    remover = src / "chrome/browser/browsing_data/chrome_browsing_data_remover_delegate.cc"
    features.add_include(remover, "chrome/browser/browsing_data/chrome_browsing_data_remover_delegate.h", HEADER)
    features.replace_once(remover, CLEARING, CLEARING + CLEAR_CONTAINERS)
    windows = src / "content/browser/web_contents/web_contents_impl.cc"
    features.replace_once(windows, SEPARATE_WINDOW, SEPARATE_WINDOW_IN_CONTAINER + SEPARATE_WINDOW)


def apply_android(src):
    apply_shared(src)
    saved = src / "chrome/browser/tab/web_contents_state.cc"
    features.add_include(saved, "base/pickle.h", HEADER)
    features.replace_once(saved, SAVED_BUFFER, SAVED_BUFFER_IN_CONTAINER)
    features.replace_once(saved, SAVED_BUFFER_START, SAVED_CONTAINER + SAVED_BUFFER_START)
    features.replace_once(saved, SAVED_PAGES, SAVED_PAGES_IN_CONTAINER)
    for ending in (SHORTENED, LENGTHENED):
        features.replace_once(saved, ending, ending.replace(");\n", ",\n      ReadContainer(buffer));\n"))
    features.replace_once(saved, RESTORED_STATE, RESTORED_STATE_IN_CONTAINER)
    tabs = src / "chrome/browser/ui/android/tab_model"
    closed = tabs / "android_live_tab_context.cc"
    features.add_include(closed, "chrome/browser/glic/glic_tab_restore_helper.h", HEADER)
    features.replace_once(
        closed, CLOSED_ANDROID_TAB, CLOSED_ANDROID_TAB + "    kite::RememberContainer(tab_android->web_contents(), extra_data);\n"
    )
    features.replace_once(closed, RESTORED_ANDROID_TAB, RESTORED_ANDROID_TAB_IN_CONTAINER)
    wrapper = tabs / "android_live_tab_context_wrapper.cc"
    features.add_include(wrapper, "chrome/browser/glic/glic_tab_restore_helper.h", HEADER)
    features.replace_once(wrapper, CLOSED_AT, CLOSED_AT + CLOSED_AT_CONTENTS)
    features.replace_once(wrapper, CLOSED_AT_OLD, CLOSED_AT_OLD_IN_CONTAINER)
    features.replace_once(wrapper, CLOSED_AT_NEW, CLOSED_AT_NEW + "  kite::RememberContainer(closed, extra_data);\n")
