package org.chromium.chrome.browser.kite;

import android.app.Activity;
import android.content.Context;
import android.content.res.Configuration;
import android.graphics.Rect;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.view.Gravity;
import android.view.Window;
import android.view.WindowManager;

import org.chromium.build.annotations.NullMarked;
import org.chromium.build.annotations.Nullable;
import org.chromium.chrome.R;
import org.chromium.ui.util.KitePage;

import java.lang.ref.WeakReference;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Set;
import java.util.WeakHashMap;

@NullMarked
public class KitePanelWindow {
    private static final int WIDTH_DP = 400;
    private static final int CORNER_DP = 22;
    private static final int LIFT_DP = 22;
    private static final int GAP_DP = 12;
    private static final int TOP_DP = 90;

    private static final Set<Activity> sOpen = Collections.newSetFromMap(new WeakHashMap<>());
    private static @Nullable WeakReference<KitePageFrame> sFrame;

    private KitePanelWindow() {}

    public static boolean isPanel(@Nullable Context context) {
        if (context == null || Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return false;
        return KitePageFrame.fits(
                context instanceof Activity activity ? activity.getBaseContext() : context);
    }

    public static boolean narrow(Context context, Configuration own) {
        if (!isPanel(context)) return false;
        own.screenWidthDp = WIDTH_DP;
        own.smallestScreenWidthDp = WIDTH_DP;
        return true;
    }

    public static void fit(Activity activity) {
        slide(activity);
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R || !isPanel(activity)) return;
        activity.setTranslucent(true);
        activity.setFinishOnTouchOutside(true);
        GradientDrawable card = new GradientDrawable();
        card.setColor(KitePage.ground(activity));
        card.setCornerRadius(KitePage.dp(activity, CORNER_DP));
        Window window = activity.getWindow();
        window.setBackgroundDrawable(card);
        window.setClipToOutline(true);
        window.setElevation(KitePage.dp(activity, LIFT_DP));
        window.clearFlags(WindowManager.LayoutParams.FLAG_DIM_BEHIND);
        sOpen.add(activity);
        place(activity);
    }

    private static void slide(Activity activity) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            activity.overrideActivityTransition(
                    Activity.OVERRIDE_TRANSITION_OPEN, R.anim.kite_panel_in, 0);
            activity.overrideActivityTransition(
                    Activity.OVERRIDE_TRANSITION_CLOSE, 0, R.anim.kite_panel_out);
        } else {
            activity.overridePendingTransition(R.anim.kite_panel_in, 0);
        }
    }

    static void follow(KitePageFrame frame) {
        sFrame = new WeakReference<>(frame);
        for (Activity activity : new ArrayList<>(sOpen)) {
            if (!activity.isFinishing() && !activity.isDestroyed()) place(activity);
        }
    }

    private static void place(Activity activity) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return;
        Rect screen = activity.getWindowManager().getCurrentWindowMetrics().getBounds();
        int gap = KitePage.dp(activity, GAP_DP);
        Rect page = pageIn(screen);
        if (page == null) {
            page =
                    new Rect(
                            gap,
                            KitePage.dp(activity, TOP_DP),
                            screen.width() - gap,
                            screen.height() - gap);
        }
        Window window = activity.getWindow();
        WindowManager.LayoutParams place = window.getAttributes();
        place.gravity = Gravity.TOP | Gravity.RIGHT;
        place.x = Math.max(0, screen.width() - page.right);
        place.y = page.top;
        place.width = Math.min(KitePage.dp(activity, WIDTH_DP), page.width());
        place.height = page.height();
        place.setFitInsetsTypes(0);
        place.layoutInDisplayCutoutMode =
                WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS;
        window.setAttributes(place);
    }

    private static @Nullable Rect pageIn(Rect screen) {
        KitePageFrame frame = sFrame == null ? null : sFrame.get();
        Rect page = frame == null ? null : frame.pageInWindow();
        if (page == null || page.isEmpty()) return null;
        return page.right <= screen.width() && page.bottom <= screen.height() ? page : null;
    }
}
