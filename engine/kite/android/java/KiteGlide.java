package org.chromium.chrome.browser.hub;

import android.graphics.RenderEffect;
import android.graphics.Shader;
import android.os.Build;
import android.view.View;

import org.chromium.build.annotations.NullMarked;

@NullMarked
final class KiteGlide {
    private static final float ARRIVES_SMALLER = 0.07f;
    private static final float LEAVES_BIGGER = 0.05f;
    private static final float BLUR_DP = 16f;
    private static final float LEAST_BLUR = 1f;

    private KiteGlide() {}

    static void show(View view, float progress, boolean isArriving) {
        float away = isArriving ? 1f - progress : progress;
        float scale = isArriving ? 1f - ARRIVES_SMALLER * away : 1f + LEAVES_BIGGER * away;
        view.setScaleX(scale);
        view.setScaleY(scale);
        blur(view, BLUR_DP * view.getResources().getDisplayMetrics().density * away);
    }

    static void rest(View view) {
        view.setScaleX(1f);
        view.setScaleY(1f);
        blur(view, 0f);
    }

    private static void blur(View view, float radius) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return;
        view.setRenderEffect(
                radius < LEAST_BLUR
                        ? null
                        : RenderEffect.createBlurEffect(radius, radius, Shader.TileMode.CLAMP));
    }
}
