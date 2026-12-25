CHROME = "chrome/android/java/src/org/chromium/chrome/browser"
RES = "chrome/android/java/res"
UI = "ui/android"
BOOKMARKS = "chrome/browser/bookmarks/android/java/src/org/chromium/chrome/browser/bookmarks"
DATES = "components/browser_ui/util/android/java/src/org/chromium/components/browser_ui/util/date/StringUtils.java"
DOWNLOADS = "chrome/browser/download/internal/android"
DOWNLOADS_HOME = f"{DOWNLOADS}/java/src/org/chromium/chrome/browser/download/home"
LIST = "java/src/org/chromium/chrome/browser/download/home/list"
STORAGE = "java/src/org/chromium/chrome/browser/download/home/storage"

JAVA = {
    "KitePanelWindow.java": f"{CHROME}/kite",
    "KitePageActivity.java": f"{CHROME}/kite",
    "KiteSlide.java": f"{DOWNLOADS_HOME}/list",
    "KiteStorageLine.java": f"{DOWNLOADS_HOME}/storage",
}

SIGNS = ("open", "keep", "remove", "delete", "pause", "resume")

FILES = {
    "panel/anim/kite_panel_in.xml": f"{RES}/anim/kite_panel_in.xml",
    "panel/anim/kite_panel_out.xml": f"{RES}/anim/kite_panel_out.xml",
} | {f"pages/drawable/kite_sign_{name}.xml": f"{UI}/java/res/drawable/kite_sign_{name}.xml" for name in SIGNS}

KEPT_TEXT = """        String keptText =
                itemsSelected.size() == 1
                        ? "%1$s is off the list. The file stays."
                        : "%1$s files are off the list. They stay on your device.";
        snackbar.setTemplateText(
                isKept ? keptText : UndoUiUtils.getTemplateTextFor(itemsSelected));
"""

UPGRADES = {
    "chrome/android/chrome_java_sources.gni": [
        (
            '  "java/src/org/chromium/chrome/browser/kite/KiteNearby.java",\n'
            '  "java/src/org/chromium/chrome/browser/kite/KitePageActivity.java",\n'
            '  "java/src/org/chromium/chrome/browser/kite/KitePages.java",\n'
            '  "java/src/org/chromium/chrome/browser/kite/KitePanelWindow.java",\n',
            '  "java/src/org/chromium/chrome/browser/kite/KiteNearby.java",\n'
            '  "java/src/org/chromium/chrome/browser/kite/KitePages.java",\n',
        ),
    ],
    f"{DOWNLOADS_HOME}/list/DateOrderedListView.java": [
        (
            "        mView.addItemDecoration(\n"
            "                new KiteRows(ListUtils.ViewType.GENERIC, ListUtils.ViewType.IN_PROGRESS));\n",
            "        KiteSlide.addTo(\n"
            "                mView, mModel, ListUtils.ViewType.GENERIC, ListUtils.ViewType.IN_PROGRESS);\n",
        ),
        ("import org.chromium.components.browser_ui.widget.KiteRows;\n", ""),
    ],
    f"{DOWNLOADS_HOME}/snackbars/DeleteUndoCoordinator.java": [
        (
            "        snackbar.setTemplateText(\n"
            "                isKept\n"
            '                        ? "%1$s is off the list. The file stays."\n'
            "                        : UndoUiUtils.getTemplateTextFor(itemsSelected));\n",
            KEPT_TEXT,
        ),
    ],
}

PANEL_IMPORT = "import org.chromium.chrome.browser.kite.KitePanelWindow;\n"
PROFILE_IMPORT = "import org.chromium.chrome.browser.profiles.Profile;\n"

NARROW = """    @Override
    protected boolean applyOverrides(Context baseContext, Configuration overrideConfig) {
        boolean result = super.applyOverrides(baseContext, overrideConfig);
        return KitePanelWindow.narrow(baseContext, overrideConfig) || result;
    }

"""

PAGE_WINDOW = """        <activity android:name="org.chromium.chrome.browser.kite.KitePageActivity"
            android:theme="@style/Theme.Chromium.Activity.Fullscreen"
            android:windowSoftInputMode="stateAlwaysHidden|adjustResize"
            android:exported="false"
            android:configChanges="orientation|keyboardHidden|keyboard|screenSize|mcc|mnc|screenLayout|smallestScreenSize|uiMode">
        </activity>

"""

CLEAR = """    private void addClear(HistoryManager manager) {
        if (!manager.isDisplayedInSeparateActivity()) return;
        Context context = getContext();
        TextView clear = new TextView(context);
        clear.setText("Clear");
        KitePage.writeLabel(clear);
        clear.setTextColor(KitePage.link(context));
        clear.setGravity(Gravity.CENTER);
        clear.setMinHeight(KitePage.dp(context, 48));
        clear.setPadding(KitePage.dp(context, 12), 0, KitePage.dp(context, 14), 0);
        clear.setContentDescription(context.getString(R.string.clear_browsing_data_title));
        clear.setOnClickListener(view -> manager.onClearBrowsingDataClicked());
        MenuItem item = getMenu().add(R.id.normal_menu_group, Menu.NONE, Menu.NONE, "Clear");
        item.setActionView(clear);
        item.setShowAsAction(MenuItem.SHOW_AS_ACTION_ALWAYS);
    }

"""

CLEAR_DOWNLOADS = """    private void addClear(Context context) {
        mToolbar.removeMenuItem(R.id.settings_menu_id);
        TextView clear = new TextView(context);
        clear.setText("Clear");
        KitePage.writeLabel(clear);
        clear.setTextColor(KitePage.link(context));
        clear.setGravity(Gravity.CENTER);
        clear.setMinHeight(KitePage.dp(context, 48));
        clear.setPadding(KitePage.dp(context, 12), 0, KitePage.dp(context, 14), 0);
        clear.setOnClickListener(view -> mListActionDelegate.clearList());
        MenuItem item =
                mToolbar.getMenu().add(R.id.normal_menu_group, Menu.NONE, Menu.NONE, "Clear");
        item.setActionView(clear);
        item.setShowAsAction(MenuItem.SHOW_AS_ACTION_ALWAYS);
    }

"""

CLEAR_LIST = """    public void clearList() {
        List<OfflineItem> hidden = new ArrayList<>();
        List<OfflineItem> kept = new ArrayList<>();
        for (OfflineItem item : mDeleteUndoFilter.getItems()) {
            ContentId id = item.id;
            if (id == null || item.state != OfflineItemState.COMPLETE) continue;
            OfflineItem copy = item.clone();
            copy.id = new ContentId(id.namespace, id.id + "#keep");
            hidden.add(item);
            kept.add(copy);
        }
        if (hidden.isEmpty()) return;
        mDeleteUndoFilter.addPendingDeletions(hidden);
        mDeleteController.canDelete(
                kept,
                forget -> {
                    if (!forget) {
                        mDeleteUndoFilter.removePendingDeletions(hidden);
                        return;
                    }
                    for (OfflineItem copy : kept) {
                        mProvider.removeItem(assumeNonNull(copy.id));
                    }
                });
    }

"""

FORGET = """    private void onForgetItem(OfflineItem item) {
        List<OfflineItem> hidden = Collections.singletonList(item);
        OfflineItem kept = item.clone();
        ContentId id = assumeNonNull(item.id);
        ContentId keptId = new ContentId(id.namespace, id.id + "#keep");
        kept.id = keptId;
        mDeleteUndoFilter.addPendingDeletions(hidden);
        mDeleteController.canDelete(
                Collections.singletonList(kept),
                forget -> {
                    if (forget) {
                        mProvider.removeItem(keptId);
                    } else {
                        mDeleteUndoFilter.removePendingDeletions(hidden);
                    }
                });
    }

"""

EDITS = {
    "chrome/android/chrome_java_sources.gni": [
        (
            '  "java/src/org/chromium/chrome/browser/ntp/IncognitoDescriptionView.java",\n',
            '  "java/src/org/chromium/chrome/browser/kite/KitePageActivity.java",\n'
            '  "java/src/org/chromium/chrome/browser/kite/KitePanelWindow.java",\n'
            '  "java/src/org/chromium/chrome/browser/ntp/IncognitoDescriptionView.java",\n',
        ),
    ],
    "chrome/android/chrome_java_resources.gni": [
        (
            '  "java/res/anim/fast_fade_out.xml",\n',
            '  "java/res/anim/fast_fade_out.xml",\n'
            '  "java/res/anim/kite_panel_in.xml",\n'
            '  "java/res/anim/kite_panel_out.xml",\n',
        ),
    ],
    "chrome/android/java/AndroidManifest.xml": [
        (
            "        <!-- Activities for history. -->\n",
            PAGE_WINDOW + "        <!-- Activities for history. -->\n",
        ),
    ],
    f"{CHROME}/SnackbarActivity.java": [
        (
            "        UiUtils.setStatusBarColor(getWindow(), KitePage.skyTop(this));\n",
            "        UiUtils.setStatusBarColor(getWindow(), KitePage.skyTop(this));\n"
            "        KitePanelWindow.fit(this);\n",
        ),
        (
            "    @Override\n    protected void initializeSystemBarColors(",
            NARROW + "    @Override\n    protected void initializeSystemBarColors(",
        ),
        (
            "import android.os.Bundle;\nimport android.view.View;\n",
            "import android.content.Context;\nimport android.content.res.Configuration;\n"
            "import android.os.Bundle;\nimport android.view.View;\n",
        ),
        (PROFILE_IMPORT, PANEL_IMPORT + PROFILE_IMPORT),
    ],
    f"{CHROME}/settings/SettingsActivity.java": [
        (
            "        setContentView(R.layout.settings_activity);\n",
            "        KitePanelWindow.fit(this);\n        setContentView(R.layout.settings_activity);\n",
        ),
        (
            "        boolean result = super.applyOverrides(baseContext, overrideConfig);\n",
            "        boolean result = super.applyOverrides(baseContext, overrideConfig);\n"
            "        if (KitePanelWindow.narrow(baseContext, overrideConfig)) return true;\n",
        ),
        (PROFILE_IMPORT, PANEL_IMPORT + PROFILE_IMPORT),
    ],
    f"{CHROME}/history/HistoryManagerUtils.java": [
        (
            "        if (DeviceFormFactor.isNonMultiDisplayContextOnTablet(activity) || isDesktopWebUiHistory) {\n",
            "        boolean isTabPage =\n"
            "                DeviceFormFactor.isNonMultiDisplayContextOnTablet(activity)\n"
            "                        && !KitePanelWindow.isPanel(activity);\n"
            "        if (isTabPage || isDesktopWebUiHistory) {\n",
        ),
        (PROFILE_IMPORT, PANEL_IMPORT + PROFILE_IMPORT),
    ],
    f"{CHROME}/history/HistoryManagerToolbar.java": [
        (
            "        mManager = manager;\n",
            "        mManager = manager;\n        addClear(manager);\n",
        ),
        (
            "    @Override\n    protected void showNormalView() {\n",
            CLEAR + "    @Override\n    protected void showNormalView() {\n",
        ),
        (
            "import android.util.AttributeSet;\n",
            "import android.util.AttributeSet;\nimport android.view.Gravity;\n",
        ),
        (
            "import android.view.View;\n",
            "import android.view.View;\nimport android.widget.TextView;\n",
        ),
        (
            "import org.chromium.components.browser_ui.widget.selectable_list.SelectableListToolbar;\n",
            "import org.chromium.components.browser_ui.widget.selectable_list.SelectableListToolbar;\n"
            "import org.chromium.ui.util.KitePage;\n",
        ),
    ],
    f"{CHROME}/history/HistoryManager.java": [
        (
            "        return !firstAdapterItemScrolledOff\n",
            "        return !isDisplayedInSeparateActivity()\n                && !firstAdapterItemScrolledOff\n",
        ),
    ],
    f"{CHROME}/history/HistoryContentManager.java": [
        (
            "        return mShouldShowClearDataIfAvailable\n",
            "        return !mIsSeparateActivity\n                && mShouldShowClearDataIfAvailable\n",
        ),
        (
            "        return mShouldShowPrivacyDisclaimers;\n",
            "        return !mIsSeparateActivity && mShouldShowPrivacyDisclaimers;\n",
        ),
    ],
    f"{CHROME}/download/DownloadUtils.java": [
        (
            "        if (isTablet) {\n            LoadUrlParams params = new LoadUrlParams(UrlConstants.DOWNLOADS_URL);\n",
            "        if (isTablet && !KitePanelWindow.isPanel(activity)) {\n"
            "            LoadUrlParams params = new LoadUrlParams(UrlConstants.DOWNLOADS_URL);\n",
        ),
        (
            "import org.chromium.chrome.browser.media.MediaViewerUtils;\n",
            PANEL_IMPORT + "import org.chromium.chrome.browser.media.MediaViewerUtils;\n",
        ),
    ],
    f"{CHROME}/bookmarks/BookmarkManagerOpenerImpl.java": [
        (
            "        if (DeviceFormFactor.isNonMultiDisplayContextOnTablet(activity)) {\n"
            "            showBookmarkManagerOnTablet(tab, url, profile);\n",
            "        if (DeviceFormFactor.isNonMultiDisplayContextOnTablet(activity)\n"
            "                && !KitePanelWindow.isPanel(activity)) {\n"
            "            showBookmarkManagerOnTablet(tab, url, profile);\n",
        ),
        (
            "import org.chromium.chrome.browser.preferences.ChromePreferenceKeys;\n",
            PANEL_IMPORT + "import org.chromium.chrome.browser.preferences.ChromePreferenceKeys;\n",
        ),
    ],
    f"{UI}/BUILD.gn": [
        (
            '    "java/res/drawable/kite_page_back.xml",\n',
            '    "java/res/drawable/kite_page_back.xml",\n'
            + "".join(f'    "java/res/drawable/kite_sign_{name}.xml",\n' for name in SIGNS),
        ),
    ],
    f"{DOWNLOADS}/BUILD.gn": [
        (
            f'    "{LIST}/DateOrderedListView.java",\n',
            f'    "{LIST}/DateOrderedListView.java",\n    "{LIST}/KiteSlide.java",\n',
        ),
        (
            f'    "{STORAGE}/StorageCoordinator.java",\n',
            f'    "{STORAGE}/KiteStorageLine.java",\n    "{STORAGE}/StorageCoordinator.java",\n',
        ),
    ],
    f"{DOWNLOADS_HOME}/list/ListProperties.java": [
        (
            "    WritableObjectPropertyKey<Callback<OfflineItem>> CALLBACK_REMOVE =\n"
            "            new WritableObjectPropertyKey<>();\n",
            "    WritableObjectPropertyKey<Callback<OfflineItem>> CALLBACK_REMOVE =\n"
            "            new WritableObjectPropertyKey<>();\n\n"
            "    WritableObjectPropertyKey<Callback<OfflineItem>> CALLBACK_FORGET =\n"
            "            new WritableObjectPropertyKey<>();\n",
        ),
        (
            "                CALLBACK_REMOVE,\n",
            "                CALLBACK_REMOVE,\n                CALLBACK_FORGET,\n",
        ),
    ],
    f"{DOWNLOADS_HOME}/list/DateOrderedListMediator.java": [
        (
            "        mModel.getProperties().set(ListProperties.CALLBACK_REMOVE, this::onDeleteItem);\n",
            "        mModel.getProperties().set(ListProperties.CALLBACK_REMOVE, this::onDeleteItem);\n"
            "        mModel.getProperties().set(ListProperties.CALLBACK_FORGET, this::onForgetItem);\n",
        ),
        (
            "    private void onDeleteItem(OfflineItem item) {\n",
            FORGET + "    private void onDeleteItem(OfflineItem item) {\n",
        ),
        (
            "    private void onForgetItem(OfflineItem item) {\n",
            CLEAR_LIST + "    private void onForgetItem(OfflineItem item) {\n",
        ),
        (
            "import org.chromium.components.offline_items_collection.OfflineItem;\n",
            "import org.chromium.components.offline_items_collection.ContentId;\n"
            "import org.chromium.components.offline_items_collection.OfflineItem;\n",
        ),
        (
            "import org.chromium.components.offline_items_collection.OfflineItem;\n",
            "import org.chromium.components.offline_items_collection.OfflineItem;\n"
            "import org.chromium.components.offline_items_collection.OfflineItemState;\n",
        ),
    ],
    f"{DOWNLOADS_HOME}/snackbars/DeleteUndoCoordinator.java": [
        (
            "        snackbar.setTemplateText(UndoUiUtils.getTemplateTextFor(itemsSelected));\n",
            "        OfflineItem first = itemsSelected.iterator().next();\n"
            '        boolean isKept = first.id != null && first.id.id.endsWith("#keep");\n'
            + KEPT_TEXT,
        ),
    ],
    f"{DOWNLOADS_HOME}/list/DateOrderedListCoordinator.java": [
        (
            "    @Override\n    public int shareSelectedItems() {\n",
            "    @Override\n    public void clearList() {\n        mMediator.clearList();\n    }\n\n"
            "    @Override\n    public int shareSelectedItems() {\n",
        ),
    ],
    "chrome/browser/download/android/java/src/org/chromium/chrome/browser/download/home/DownloadManagerUiConfig.java": [
        (
            "        useGenericViewTypes = builder.mUseGenericViewTypes;\n",
            "        useGenericViewTypes = true;\n",
        ),
    ],
    f"{DOWNLOADS_HOME}/list/holder/GenericViewHolder.java": [
        (
            "            drawable.setCircular(true);\n",
            "            drawable.setCornerRadius(drawable.getIntrinsicWidth() * 0.32f);\n",
        ),
        (
            "            Drawable background =\n"
            "                    AppCompatResources.getDrawable(\n"
            "                            itemView.getContext(), R.drawable.list_item_icon_modern_bg);\n",
            "            Drawable background = KitePage.tile(itemView.getContext());\n",
        ),
        (
            "import org.chromium.ui.modelutil.PropertyModel;\n",
            "import org.chromium.ui.modelutil.PropertyModel;\nimport org.chromium.ui.util.KitePage;\n",
        ),
    ],
    f"{DOWNLOADS_HOME}/storage/StorageCoordinator.java": [
        (
            "        mView =\n                (TextView)\n                        LayoutInflater.from(context)\n"
            "                                .inflate(R.layout.download_storage_summary, null);\n",
            "        mView = new KiteStorageLine(context);\n",
        ),
        ("    private final TextView mView;\n", "    private final KiteStorageLine mView;\n"),
        (
            "    private void bind(PropertyModel model, TextView view, PropertyKey propertyKey) {\n",
            "    private void bind(PropertyModel model, KiteStorageLine view, PropertyKey propertyKey) {\n",
        ),
        (
            "            view.setText(model.get(StorageProperties.STORAGE_INFO_TEXT));\n",
            "            view.show(model.get(StorageProperties.STORAGE_INFO_TEXT));\n",
        ),
    ],
    f"{DOWNLOADS_HOME}/storage/StorageSummaryProvider.java": [
        (
            "                mContext.getString(\n"
            "                        R.string.download_manager_ui_space_using,\n"
            "                        DownloadUtils.getStringForBytes(mContext, mTotalDownloadSize),\n"
            "                        DownloadUtils.getStringForBytes(mContext, mDirectoryOption.totalSpace));\n",
            "                KiteStorageLine.describe(\n"
            "                        mContext,\n"
            "                        mTotalDownloadSize,\n"
            "                        mDirectoryOption.availableSpace,\n"
            "                        mDirectoryOption.totalSpace);\n",
        ),
    ],
    f"{DOWNLOADS_HOME}/toolbar/ToolbarCoordinator.java": [
        (
            "        int shareSelectedItems();\n",
            "        int shareSelectedItems();\n\n        void clearList();\n",
        ),
        (
            "        mBackPressStateSupplier.set(mToolbar.isSearching());\n",
            "        if (config.isSeparateActivity) addClear(context);\n"
            "        mBackPressStateSupplier.set(mToolbar.isSearching());\n",
        ),
        (
            "    /** Called when the activity/native page is destroyed. */\n",
            CLEAR_DOWNLOADS + "    /** Called when the activity/native page is destroyed. */\n",
        ),
        (
            "import android.view.LayoutInflater;\nimport android.view.MenuItem;\n",
            "import android.view.Gravity;\nimport android.view.LayoutInflater;\n"
            "import android.view.Menu;\nimport android.view.MenuItem;\n",
        ),
        (
            "import android.view.ViewGroup;\n",
            "import android.view.ViewGroup;\nimport android.widget.TextView;\n",
        ),
        (
            "import org.chromium.components.feature_engagement.Tracker;\n",
            "import org.chromium.components.feature_engagement.Tracker;\n"
            "import org.chromium.ui.util.KitePage;\n",
        ),
    ],
    DATES: [
        (
            '            builder.append(context.getString(R.string.today)).append(" - ");\n',
            "            return context.getString(R.string.today);\n",
        ),
        (
            '                builder.append(context.getString(R.string.yesterday)).append(" - ");\n',
            "                return context.getString(R.string.yesterday);\n",
        ),
    ],
    f"{CHROME}/history/HistoryItemView.java": [
        (
            "        mRemoveButton = mEndButtonView;\n        mRemoveButton.setImageResource(R.drawable.btn_delete_24dp);\n",
            "        mRemoveButton = mEndButtonView;\n        mRemoveButton.setImageResource(R.drawable.btn_close);\n"
            "        mRemoveButton.setImageAlpha(0x8C);\n",
        ),
        (
            "        } else {\n            mRemoveButton.setImageResource(R.drawable.btn_delete_24dp);\n",
            "        } else {\n            mRemoveButton.setImageResource(R.drawable.btn_close);\n",
        ),
    ],
    f"{CHROME}/app/bookmarks/BookmarkActivity.java": [
        (
            "        @ColorInt int baseColor = SemanticColorUtils.getDefaultBgColor(this);\n",
            "        @ColorInt int baseColor = KitePage.skyTop(this);\n",
        ),
        (
            "import org.chromium.ui.edge_to_edge.EdgeToEdgeSystemBarColorHelper;\n",
            "import org.chromium.ui.edge_to_edge.EdgeToEdgeSystemBarColorHelper;\n"
            "import org.chromium.ui.util.KitePage;\n",
        ),
    ],
    f"{BOOKMARKS}/ImprovedBookmarkRowCoordinator.java": [
        ('                            "%s (%s)",\n', '                            "%s \\u00b7 %s",\n'),
        (
            "                    BookmarkViewUtils.getIconBackground(mContext, mBookmarkModel, item));\n"
            "            propertyModel.set(\n"
            "                    ImprovedBookmarkRowProperties.START_ICON_TINT,\n"
            "                    BookmarkViewUtils.getIconTint(mContext, mBookmarkModel, item));\n",
            "                    Color.TRANSPARENT);\n"
            "            propertyModel.set(\n"
            "                    ImprovedBookmarkRowProperties.START_ICON_TINT,\n"
            "                    ColorStateList.valueOf(KitePage.link(mContext)));\n",
        ),
        (
            "                    SemanticColorUtils.getColorSurfaceContainerLow(mContext));\n",
            "                    Color.TRANSPARENT);\n",
        ),
        (
            "import android.content.Context;\n",
            "import android.content.Context;\nimport android.content.res.ColorStateList;\nimport android.graphics.Color;\n",
        ),
        (
            "import org.chromium.ui.modelutil.PropertyModel;\n",
            "import org.chromium.ui.modelutil.PropertyModel;\nimport org.chromium.ui.util.KitePage;\n",
        ),
    ],
    f"{BOOKMARKS}/BookmarkViewUtils.java": [
        (
            "        boolean useOutline =\n                displayPref == BookmarkRowDisplayPref.VISUAL\n",
            "        boolean useOutline =\n                displayPref == BookmarkRowDisplayPref.COMPACT\n"
            "                        || displayPref == BookmarkRowDisplayPref.VISUAL\n",
        ),
    ],
    f"{BOOKMARKS}/BookmarkManagerMediator.java": [
        (
            "                bookmarkItem.isEditable() ? ImageVisibility.MENU : ImageVisibility.NONE);\n",
            "                bookmarkItem.isEditable()\n"
            "                        ? ImageVisibility.MENU\n"
            "                        : bookmarkItem.isFolder()\n"
            "                                ? ImageVisibility.DRAWABLE\n"
            "                                : ImageVisibility.NONE);\n"
            "        propertyModel.set(\n"
            "                ImprovedBookmarkRowProperties.END_IMAGE_RES,\n"
            "                R.drawable.outline_chevron_right_24dp);\n",
        ),
    ],
    "chrome/browser/download/download_offline_content_provider.cc": [
        (
            "  DownloadItem* item = GetDownload(id.id);\n"
            "  if (item) {\n"
            "    item->DeleteFile(base::DoNothing());\n"
            "    item->Remove();\n",
            "  constexpr std::string_view kKeepsFile = \"#keep\";\n"
            "  std::string_view guid = id.id;\n"
            "  const bool keeps_file = guid.ends_with(kKeepsFile);\n"
            "  if (keeps_file) {\n"
            "    guid.remove_suffix(kKeepsFile.size());\n"
            "  }\n"
            "  DownloadItem* item = GetDownload(std::string(guid));\n"
            "  if (item) {\n"
            "    if (!keeps_file) {\n"
            "      item->DeleteFile(base::DoNothing());\n"
            "    }\n"
            "    item->Remove();\n",
        ),
        (
            '#include "chrome/browser/download/download_offline_content_provider.h"\n',
            '#include "chrome/browser/download/download_offline_content_provider.h"\n\n#include <string>\n#include <string_view>\n',
        ),
    ],
}
