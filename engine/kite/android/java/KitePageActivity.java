package org.chromium.chrome.browser.kite;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;

import androidx.activity.OnBackPressedCallback;

import org.chromium.base.ApplicationStatus;
import org.chromium.base.IntentUtils;
import org.chromium.base.version_info.VersionInfo;
import org.chromium.build.annotations.NullMarked;
import org.chromium.build.annotations.Nullable;
import org.chromium.chrome.browser.IntentHandler;
import org.chromium.chrome.browser.SnackbarActivity;
import org.chromium.chrome.browser.content.WebContentsFactory;
import org.chromium.chrome.browser.profiles.Profile;
import org.chromium.chrome.browser.profiles.ProfileIntentUtils;
import org.chromium.chrome.browser.profiles.ProfileManager;
import org.chromium.components.embedder_support.delegate.WebContentsDelegateAndroid;
import org.chromium.components.embedder_support.view.ContentView;
import org.chromium.components.thinwebview.ThinWebView;
import org.chromium.components.thinwebview.ThinWebViewAttachParams;
import org.chromium.components.thinwebview.ThinWebViewConstraints;
import org.chromium.components.thinwebview.ThinWebViewFactory;
import org.chromium.content_public.browser.LoadUrlParams;
import org.chromium.content_public.browser.NavigationHandle;
import org.chromium.content_public.browser.WebContents;
import org.chromium.content_public.browser.WebContentsObserver;
import org.chromium.content_public.common.ResourceRequestBody;
import org.chromium.ui.base.ViewAndroidDelegate;
import org.chromium.ui.util.KitePage;
import org.chromium.url.GURL;

@NullMarked
public class KitePageActivity extends SnackbarActivity {
    private static final String ADDRESS = "org.chromium.chrome.browser.kite.ADDRESS";
    private static final String HERE = "chrome://kite/";
    private static final String MARK = "?panel";

    private @Nullable WebContents mContents;
    private @Nullable ThinWebView mPage;
    private @Nullable String mSavedAddress;

    public static boolean open(String address) {
        Activity from = ApplicationStatus.getLastTrackedFocusedActivity();
        if (from == null || !address.startsWith(HERE)) return false;
        Intent page = new Intent(from, KitePageActivity.class);
        page.putExtra(ADDRESS, address);
        page.putExtra(IntentHandler.EXTRA_PARENT_COMPONENT, from.getComponentName());
        ProfileIntentUtils.addProfileToIntent(ProfileManager.getLastUsedRegularProfile(), page);
        from.startActivity(page);
        return true;
    }

    @Override
    protected void onCreateInternal(@Nullable Bundle savedInstanceState) {
        if (savedInstanceState != null) mSavedAddress = savedInstanceState.getString(ADDRESS);
        super.onCreateInternal(savedInstanceState);
    }

    @Override
    protected void onProfileAvailable(Profile profile) {
        super.onProfileAvailable(profile);
        String address = mSavedAddress;
        if (address == null) address = IntentUtils.safeGetStringExtra(getIntent(), ADDRESS);
        if (address == null || !address.startsWith(HERE)) {
            finish();
            return;
        }
        WebContents contents =
                WebContentsFactory.createWebContents(profile.getOriginalProfile(), false, false);
        ContentView view = ContentView.createContentView(this, contents);
        contents.setDelegates(
                VersionInfo.getProductVersion(),
                ViewAndroidDelegate.createBasicDelegate(view),
                view,
                getWindowAndroid(),
                WebContents.createDefaultInternalsHolder());
        ThinWebViewConstraints rules = new ThinWebViewConstraints();
        rules.supportsOpacity = true;
        rules.backgroundColor = KitePage.ground(this);
        ThinWebView page = ThinWebViewFactory.create(this, rules, getWindowAndroid());
        page.attachWebContents(
                contents,
                view,
                new ThinWebViewAttachParams.Builder()
                        .setWebContentsDelegate(new Links())
                        .setSupportTheming(true)
                        .build());
        mContents = contents;
        mPage = page;
        new WebContentsObserver(contents) {
            @Override
            public void didStartNavigationInPrimaryMainFrame(NavigationHandle navigation) {
                String target = navigation.getUrl().getSpec();
                if (target.startsWith("chrome://")) return;
                contents.stop();
                openInTab(target);
            }
        };
        contents.getNavigationController().loadUrl(new LoadUrlParams(marked(address)));
        setContentView(page.getView());
        getOnBackPressedDispatcher()
                .addCallback(
                        this,
                        new OnBackPressedCallback(true) {
                            @Override
                            public void handleOnBackPressed() {
                                goBack();
                            }
                        });
    }

    void openInTab(String address) {
        if (!address.matches("^(https?|chrome)://.+")) return;
        Intent page = new Intent(Intent.ACTION_VIEW, Uri.parse(address));
        page.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        IntentHandler.startChromeLauncherActivityForTrustedIntent(page);
        finish();
    }

    private void goBack() {
        if (mContents != null && mContents.getNavigationController().canGoBack()) {
            mContents.getNavigationController().goBack();
        } else {
            finish();
        }
    }

    private static String marked(String address) {
        if (address.contains("?")) return address;
        int place = address.indexOf('#');
        if (place < 0) return address + MARK;
        return address.substring(0, place) + MARK + address.substring(place);
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        if (mContents == null) return;
        String address = mContents.getLastCommittedUrl().getSpec();
        if (address.startsWith(HERE)) outState.putString(ADDRESS, address);
    }

    @Override
    protected void onDestroy() {
        if (mPage != null) mPage.destroy();
        if (mContents != null) mContents.destroy();
        mPage = null;
        mContents = null;
        super.onDestroy();
    }

    private class Links extends WebContentsDelegateAndroid {
        @Override
        public void openNewTab(
                GURL url,
                String extraHeaders,
                ResourceRequestBody postData,
                int disposition,
                boolean isRendererInitiated) {
            openInTab(url.getSpec());
        }

        @Override
        public void closeContents() {
            finish();
        }
    }
}
