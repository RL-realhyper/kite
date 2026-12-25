package org.chromium.chrome.browser.download.home.storage;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.Shader;
import android.text.SpannableStringBuilder;
import android.text.Spanned;
import android.text.style.ForegroundColorSpan;
import android.view.ViewGroup;
import android.widget.TextView;

import org.chromium.build.annotations.NullMarked;
import org.chromium.components.browser_ui.util.DownloadUtils;
import org.chromium.ui.util.KitePage;

@NullMarked
public class KiteStorageLine extends TextView {
    private static final String SPLIT = "\n";
    private static final int BAR_DP = 5;
    private static final int BAR_START = 0xFF2F6BFF;
    private static final int BAR_END = 0xFFF3A6C8;

    private final Paint mLetters = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint mFill = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final RectF mBar = new RectF();
    private String mFree = "";
    private float mDownloads;
    private float mInUse;

    public KiteStorageLine(Context context) {
        super(context);
        KitePage.writeLabel(this);
        setTextColor(KitePage.text(context));
        setSingleLine(true);
        int side = dp(KitePage.SIDE_DP + 4);
        setPadding(side, dp(8), side, dp(26));
        setLayoutParams(
                new ViewGroup.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        mLetters.setTypeface(getTypeface());
        mLetters.setTextSize(getTextSize());
        mLetters.setTextAlign(Paint.Align.RIGHT);
        mLetters.setColor(KitePage.quietText(context));
    }

    static String describe(Context context, long downloads, long free, long total) {
        double whole = Math.max(1, total);
        return String.join(
                SPLIT,
                DownloadUtils.getStringForBytes(context, downloads),
                DownloadUtils.getStringForBytes(context, free),
                Double.toString(Math.min(1, downloads / whole)),
                Double.toString(Math.min(1, (total - free) / whole)));
    }

    void show(String description) {
        String[] parts = description.split(SPLIT);
        if (parts.length != 4) return;
        SpannableStringBuilder text = new SpannableStringBuilder(parts[0]);
        int end = text.length();
        text.append(" used by downloads");
        text.setSpan(
                new ForegroundColorSpan(KitePage.quietText(getContext())),
                end,
                text.length(),
                Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        setText(text);
        mFree = parts[1] + " free";
        mDownloads = Float.parseFloat(parts[2]);
        mInUse = Float.parseFloat(parts[3]);
        setContentDescription(text + ", " + mFree);
        invalidate();
    }

    @Override
    protected void onDraw(Canvas canvas) {
        super.onDraw(canvas);
        float left = getPaddingLeft();
        float right = getWidth() - getPaddingRight();
        canvas.drawText(mFree, right, getBaseline(), mLetters);
        float top = getHeight() - dp(16);
        float height = dp(BAR_DP);
        float width = right - left;
        paintBar(canvas, left, top, width, height, KitePage.line(getContext()));
        paintBar(canvas, left, top, width * mInUse, height, KitePage.line(getContext()));
        float downloads = Math.max(height * 2, width * mDownloads);
        mFill.setShader(
                new LinearGradient(
                        left, 0, left + downloads, 0, BAR_START, BAR_END, Shader.TileMode.CLAMP));
        paintBar(canvas, left, top, downloads, height, BAR_START);
        mFill.setShader(null);
    }

    private void paintBar(
            Canvas canvas, float left, float top, float width, float height, int color) {
        mBar.set(left, top, left + width, top + height);
        mFill.setColor(color);
        canvas.drawRoundRect(mBar, height / 2, height / 2, mFill);
    }

    private int dp(int size) {
        return KitePage.dp(getContext(), size);
    }
}
