package org.chromium.chrome.browser.download.home.list;

import android.animation.Animator;
import android.animation.AnimatorListenerAdapter;
import android.animation.ValueAnimator;
import android.content.Context;
import android.graphics.Canvas;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.drawable.Drawable;
import android.view.HapticFeedbackConstants;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewConfiguration;
import android.view.animation.PathInterpolator;

import androidx.recyclerview.widget.RecyclerView;

import org.chromium.base.Callback;
import org.chromium.build.annotations.NullMarked;
import org.chromium.build.annotations.Nullable;
import org.chromium.chrome.browser.download.home.list.ListItem.OfflineItemListItem;
import org.chromium.components.browser_ui.util.DownloadUtils;
import org.chromium.components.browser_ui.widget.KiteRows;
import org.chromium.components.offline_items_collection.OfflineItem;
import org.chromium.components.offline_items_collection.OfflineItemState;
import org.chromium.ui.modelutil.PropertyModel.WritableObjectPropertyKey;
import org.chromium.ui.util.KitePage;

@NullMarked
class KiteSlide extends KiteRows
        implements RecyclerView.OnItemTouchListener,
                RecyclerView.OnChildAttachStateChangeListener {
    private static final int BUTTON_DP = 78;
    private static final int STAY_OPEN_DP = 60;
    private static final int ICON_DP = 20;
    private static final float GO_AT = 0.32f;
    private static final float DELETE_AT = 0.55f;
    private static final int SETTLE_MS = 320;
    private static final int OPEN_START = 0xFF2F6BFF;
    private static final int OPEN_END = 0xFF6FB1FF;
    private static final int KEEP_START = 0xFF0F7A5A;
    private static final int KEEP_END = 0xFF38B58D;
    private static final int REMOVE = 0xFF46507A;
    private static final int DELETE = 0xFFC2334D;

    private final RecyclerView mList;
    private final DecoratedListItemModel mModel;
    private final Paint mFill = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint mLetters = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Path mShape = new Path();
    private final RectF mBox = new RectF();
    private final int mSlop;
    private @Nullable View mTouched;
    private @Nullable View mRow;
    private @Nullable OfflineItem mItem;
    private @Nullable ValueAnimator mSettling;
    private float mStartX;
    private float mStartY;
    private float mFrom;
    private boolean mIsSliding;
    private boolean mIsPressing;
    private boolean mIsPastEdge;

    private KiteSlide(RecyclerView list, DecoratedListItemModel model, int... rowTypes) {
        super(rowTypes);
        mList = list;
        mModel = model;
        mSlop = ViewConfiguration.get(list.getContext()).getScaledTouchSlop();
        mLetters.setTypeface(KitePage.letters(list.getContext()));
        mLetters.setColor(0xFFFFFFFF);
    }

    static void addTo(RecyclerView list, DecoratedListItemModel model, int... rowTypes) {
        KiteSlide slide = new KiteSlide(list, model, rowTypes);
        list.addItemDecoration(slide);
        list.addOnItemTouchListener(slide);
        list.addOnChildAttachStateChangeListener(slide);
    }

    @Override
    public boolean onInterceptTouchEvent(RecyclerView list, MotionEvent event) {
        int action = event.getActionMasked();
        if (action == MotionEvent.ACTION_DOWN) return startTouch(event.getX(), event.getY());
        if (action != MotionEvent.ACTION_MOVE || mTouched == null) return false;
        float across = event.getX() - mStartX;
        float along = event.getY() - mStartY;
        if (Math.abs(along) > mSlop && Math.abs(along) >= Math.abs(across)) {
            mTouched = null;
            return false;
        }
        if (Math.abs(across) < mSlop) return false;
        startSliding(mTouched, event.getX());
        return mIsSliding;
    }

    @Override
    public void onTouchEvent(RecyclerView list, MotionEvent event) {
        int action = event.getActionMasked();
        if (action == MotionEvent.ACTION_MOVE && mIsSliding) {
            slideTo(mFrom + event.getX() - mStartX);
        } else if (action == MotionEvent.ACTION_UP) {
            if (mIsPressing) {
                press(event.getX());
            } else if (mIsSliding) {
                letGo();
            }
            mIsSliding = false;
            mIsPressing = false;
        } else if (action == MotionEvent.ACTION_CANCEL) {
            if (mIsSliding) settle(0, null);
            mIsSliding = false;
            mIsPressing = false;
        }
    }

    @Override
    public void onRequestDisallowInterceptTouchEvent(boolean disallow) {}

    @Override
    public void onChildViewAttachedToWindow(View row) {}

    @Override
    public void onChildViewDetachedFromWindow(View row) {
        if (row == mTouched) mTouched = null;
        if (row != mRow) return;
        forget();
    }

    @Override
    public void onDraw(Canvas canvas, RecyclerView list, RecyclerView.State state) {
        if (mRow != null && mItem != null && mRow.getTranslationX() != 0) {
            paintBehind(canvas, mRow, mItem);
        }
        super.onDraw(canvas, list, state);
    }

    private boolean startTouch(float x, float y) {
        mStartX = x;
        mStartY = y;
        mIsSliding = false;
        mIsPressing = false;
        mTouched = null;
        View open = mRow;
        if (open != null && open.getTranslationX() < 0) {
            boolean isInRow = y >= open.getTop() && y <= open.getBottom();
            if (isInRow && x > open.getRight() + open.getTranslationX()) {
                mIsPressing = true;
                return true;
            }
        }
        View row = mList.findChildViewUnder(x, y);
        if (open != null && open != row) settle(0, null);
        if (row != null && itemAt(row) != null) mTouched = row;
        return false;
    }

    private void startSliding(View row, float x) {
        OfflineItem item = itemAt(row);
        if (item == null) return;
        stopSettling();
        if (mRow != null && mRow != row) forget();
        mRow = row;
        mItem = item;
        mFrom = row.getTranslationX();
        mStartX = x;
        mIsSliding = true;
        mIsPastEdge = false;
        mList.requestDisallowInterceptTouchEvent(true);
    }

    private void slideTo(float place) {
        View row = mRow;
        if (row == null) return;
        row.setTranslationX(place);
        boolean isPastEdge = place > row.getWidth() * GO_AT || place < -row.getWidth() * DELETE_AT;
        if (isPastEdge != mIsPastEdge) row.performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK);
        mIsPastEdge = isPastEdge;
        mList.invalidate();
    }

    private void letGo() {
        View row = mRow;
        OfflineItem item = mItem;
        if (row == null || item == null) return;
        float place = row.getTranslationX();
        int width = row.getWidth();
        if (place > width * GO_AT) {
            settle(
                    width,
                    () -> {
                        run(goAction(item), item);
                        settle(0, null);
                    });
        } else if (place < -width * DELETE_AT) {
            settle(-width, () -> erase(item));
        } else if (place < -dp(STAY_OPEN_DP)) {
            settle(-buttonsWidth(item), null);
        } else {
            settle(0, null);
        }
    }

    private void press(float x) {
        View row = mRow;
        OfflineItem item = mItem;
        if (row == null || item == null) return;
        if (isRunning(item) || x > row.getRight() - dp(BUTTON_DP)) {
            settle(-row.getWidth(), () -> erase(item));
        } else {
            settle(-row.getWidth(), () -> run(ListProperties.CALLBACK_FORGET, item));
        }
    }

    private void erase(OfflineItem item) {
        run(isRunning(item) ? ListProperties.CALLBACK_CANCEL : ListProperties.CALLBACK_REMOVE, item);
    }

    private void run(WritableObjectPropertyKey<Callback<OfflineItem>> action, OfflineItem item) {
        Callback<OfflineItem> callback = mModel.getProperties().get(action);
        if (callback != null) callback.onResult(item);
    }

    private static WritableObjectPropertyKey<Callback<OfflineItem>> goAction(OfflineItem item) {
        if (!isRunning(item)) return ListProperties.CALLBACK_OPEN;
        return isResting(item) ? ListProperties.CALLBACK_RESUME : ListProperties.CALLBACK_PAUSE;
    }

    private static boolean isRunning(OfflineItem item) {
        return item.state != OfflineItemState.COMPLETE;
    }

    private static boolean isResting(OfflineItem item) {
        return item.state == OfflineItemState.PAUSED
                || item.state == OfflineItemState.INTERRUPTED
                || item.state == OfflineItemState.FAILED;
    }

    private static boolean isHarmful(OfflineItem item) {
        return DownloadUtils.shouldDisplayDownloadAsDangerous(item.dangerType, item.state);
    }

    private void settle(float place, @Nullable Runnable then) {
        View row = mRow;
        if (row == null) return;
        stopSettling();
        ValueAnimator settling = ValueAnimator.ofFloat(row.getTranslationX(), place);
        settling.setDuration(SETTLE_MS);
        settling.setInterpolator(new PathInterpolator(0.2f, 0.9f, 0.1f, 1f));
        settling.addUpdateListener(
                animator -> {
                    row.setTranslationX((float) animator.getAnimatedValue());
                    mList.invalidate();
                });
        settling.addListener(
                new AnimatorListenerAdapter() {
                    private boolean mIsStopped;

                    @Override
                    public void onAnimationCancel(Animator animation) {
                        mIsStopped = true;
                    }

                    @Override
                    public void onAnimationEnd(Animator animation) {
                        if (mIsStopped) return;
                        if (then != null) then.run();
                        if (place == 0 && mRow == row) forget();
                    }
                });
        mSettling = settling;
        settling.start();
    }

    private void stopSettling() {
        ValueAnimator settling = mSettling;
        mSettling = null;
        if (settling != null) settling.cancel();
    }

    private void forget() {
        stopSettling();
        if (mRow != null) mRow.setTranslationX(0);
        mRow = null;
        mItem = null;
        mList.invalidate();
    }

    private @Nullable OfflineItem itemAt(View row) {
        int place = mList.getChildAdapterPosition(row);
        if (!isRow(mList, place)) return null;
        if (mModel.getProperties().get(ListProperties.SELECTION_MODE_ACTIVE)) return null;
        return mModel.get(place) instanceof OfflineItemListItem listed ? listed.item : null;
    }

    private void paintBehind(Canvas canvas, View row, OfflineItem item) {
        float place = row.getTranslationX();
        mBox.set(row.getLeft(), row.getTop(), row.getRight(), row.getBottom());
        int position = mList.getChildAdapterPosition(row);
        float top = isRow(mList, position - 1) ? 0 : dp(KitePage.CORNER_DP);
        float bottom = isRow(mList, position + 1) ? 0 : dp(KitePage.CORNER_DP);
        mShape.reset();
        mShape.addRoundRect(
                mBox,
                new float[] {top, top, top, top, bottom, bottom, bottom, bottom},
                Path.Direction.CW);
        canvas.save();
        canvas.clipPath(mShape);
        if (place > 0) {
            paintGo(canvas, item);
        } else {
            paintButtons(canvas, item, -place > row.getWidth() * DELETE_AT);
        }
        canvas.restore();
    }

    private void paintGo(Canvas canvas, OfflineItem item) {
        boolean isHarmful = isHarmful(item);
        mFill.setShader(
                new LinearGradient(
                        mBox.left,
                        0,
                        mBox.right,
                        0,
                        isHarmful ? KEEP_START : OPEN_START,
                        isHarmful ? KEEP_END : OPEN_END,
                        Shader.TileMode.CLAMP));
        canvas.drawRect(mBox, mFill);
        mFill.setShader(null);
        float left = mBox.left + dp(22);
        paintIcon(canvas, goIcon(item, isHarmful), left, mBox.centerY() - dp(ICON_DP) / 2f);
        mLetters.setTextSize(dp(14));
        mLetters.setTextAlign(Paint.Align.LEFT);
        canvas.drawText(
                goName(item, isHarmful),
                left + dp(ICON_DP + 10),
                mBox.centerY() + dp(5),
                mLetters);
    }

    private void paintButtons(Canvas canvas, OfflineItem item, boolean isDeleting) {
        mFill.setColor(DELETE);
        canvas.drawRect(mBox, mFill);
        float edge = mBox.right - dp(BUTTON_DP);
        paintButton(canvas, edge, KitePage.DELETE, isRunning(item) ? "Stop" : "Delete");
        if (isDeleting || isRunning(item)) return;
        mFill.setColor(REMOVE);
        canvas.drawRect(edge - dp(BUTTON_DP), mBox.top, edge, mBox.bottom, mFill);
        paintButton(canvas, edge - dp(BUTTON_DP), KitePage.REMOVE, "Remove");
    }

    private void paintButton(Canvas canvas, float left, int icon, String name) {
        float middle = left + dp(BUTTON_DP) / 2f;
        paintIcon(canvas, icon, middle - dp(ICON_DP) / 2f, mBox.centerY() - dp(19));
        mLetters.setTextSize(dp(12));
        mLetters.setTextAlign(Paint.Align.CENTER);
        canvas.drawText(name, middle, mBox.centerY() + dp(17), mLetters);
    }

    private void paintIcon(Canvas canvas, int icon, float left, float top) {
        Drawable drawing = KitePage.sign(mList.getContext(), icon);
        int size = dp(ICON_DP);
        int x = Math.round(left);
        int y = Math.round(top);
        drawing.setBounds(x, y, x + size, y + size);
        drawing.draw(canvas);
    }

    private static int goIcon(OfflineItem item, boolean isHarmful) {
        if (isHarmful) return KitePage.KEEP;
        if (!isRunning(item)) return KitePage.OPEN;
        return isResting(item) ? KitePage.RESUME : KitePage.PAUSE;
    }

    private static String goName(OfflineItem item, boolean isHarmful) {
        if (isHarmful) return "Keep";
        if (!isRunning(item)) return "Open";
        return isResting(item) ? "Resume" : "Pause";
    }

    private int buttonsWidth(OfflineItem item) {
        return dp(isRunning(item) ? BUTTON_DP : BUTTON_DP * 2);
    }

    private int dp(int size) {
        Context context = mList.getContext();
        return KitePage.dp(context, size);
    }
}
