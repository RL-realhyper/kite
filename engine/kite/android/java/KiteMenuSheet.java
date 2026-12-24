package org.chromium.chrome.browser.ui.appmenu;

import android.animation.ValueAnimator;
import android.app.Dialog;
import android.content.Context;
import android.content.res.ColorStateList;
import android.content.res.Configuration;
import android.graphics.Color;
import android.graphics.Insets;
import android.graphics.Typeface;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.os.Build;
import android.os.Bundle;
import android.text.TextUtils;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup.LayoutParams;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.view.WindowMetrics;
import android.view.animation.AccelerateInterpolator;
import android.view.animation.DecelerateInterpolator;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.Switch;
import android.widget.TextView;

import org.chromium.base.ContextUtils;
import org.chromium.base.supplier.LazyOneshotSupplier;
import org.chromium.build.annotations.NullMarked;
import org.chromium.build.annotations.Nullable;
import org.chromium.chrome.browser.ui.appmenu.AppMenuHandler.AppMenuItemType;
import org.chromium.chrome.browser.ui.appmenu.internal.R;
import org.chromium.ui.modelutil.ListObservable;
import org.chromium.ui.modelutil.ListObservable.ListObserver;
import org.chromium.ui.modelutil.MVCListAdapter.ListItem;
import org.chromium.ui.modelutil.MVCListAdapter.ModelList;
import org.chromium.ui.modelutil.PropertyModel;
import org.chromium.ui.modelutil.PropertyModel.ReadableBooleanPropertyKey;
import org.chromium.ui.modelutil.PropertyModel.ReadableObjectPropertyKey;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Consumer;
import java.util.function.Supplier;

@NullMarked
@SuppressWarnings("deprecation")
class KiteMenuSheet extends Dialog {
    private static final String OLED = "kite_oled";
    private static final int PHONE_WIDTH_DP = 600;
    private static final int WIDEST_DP = 480;
    private static final int TILES_PER_ROW = 2;
    private static final int MOST_ROWS = 6;
    private static final int MOST_TILES = 4;
    private static final int FEWEST_QUICK_BUTTONS = 3;
    private static final int FEW_ENOUGH_TO_SHOW = 5;
    private static final int BLUR_DP = 26;
    private static final int CLOSE_AFTER_DP = 90;
    private static final float TALLEST = 0.86f;
    private static final float FADED = 0.4f;
    private static final int CORNER_DP = 36;
    private static final int POPUP_WIDTH_DP = 330;
    private static final int POPUP_CORNER_DP = 30;
    private static final int POPUP_END_DP = 14;
    private static final int POPUP_TOP_DP = 66;
    private static final int POPUP_ROOM_DP = 84;
    private static final int POPUP_SHORTEST_DP = 200;
    private static final int POPUP_OPENS_MS = 320;
    private static final int POPUP_CLOSES_MS = 200;
    private static final float POPUP_SMALLEST = 0.93f;

    private final ModelList mItems;
    private final AppMenuPropertiesDelegate.@Nullable KiteMenuLook mLook;
    private final @Nullable Typeface mFont;
    private final boolean mBlurred;
    private final boolean mIsPopup;
    private final Consumer<PropertyModel> mChoose;
    private final ListObserver<Void> mChanges;
    private final boolean mNight;
    private final int mText;
    private final int mQuietText;
    private final int mAccent;
    private final int mOnAccent;
    private final int[] mSurface;
    private final int mRaised;
    private final int mLine;

    private final Map<Integer, ListItem> mById = new LinkedHashMap<>();

    private @Nullable View mCard;
    private @Nullable LinearLayout mContent;
    private @Nullable ScrollView mScroll;
    private @Nullable PropertyModel mOpenedParent;
    private boolean mShowsMore;
    private boolean mClosing;
    private float mPulledFrom;

    static boolean fits(Context context, AppMenuPropertiesDelegate.@Nullable KiteMenuLook look) {
        return look != null || !isTablet(context);
    }

    private static boolean isTablet(Context context) {
        return context.getResources().getConfiguration().smallestScreenWidthDp >= PHONE_WIDTH_DP;
    }

    KiteMenuSheet(
            Context context,
            ModelList items,
            AppMenuPropertiesDelegate.@Nullable KiteMenuLook look,
            Consumer<PropertyModel> choose) {
        super(
                context,
                isTablet(context)
                        ? R.style.KiteMenuWindow
                        : android.R.style.Theme_DeviceDefault_NoActionBar);
        mIsPopup = isTablet(context);
        mItems = items;
        mLook = look;
        mFont = look == null ? null : context.getResources().getFont(look.font());
        mBlurred = canBlur(context);
        mChoose = choose;
        int mode =
                context.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
        boolean isDark = mode == Configuration.UI_MODE_NIGHT_YES;
        mNight = isDark || (look != null && look.isPrivate());
        mText = mNight ? 0xFFF5F7FF : 0xFF0E1A33;
        mQuietText = mNight ? 0xFFB9C2E3 : 0xFF4A5876;
        mAccent = mNight ? 0xFF6FB1FF : 0xFF2156E8;
        mOnAccent = mNight ? 0xFF070B1C : 0xFFFFFFFF;
        boolean oled =
                isDark && ContextUtils.getAppSharedPreferences().getBoolean(OLED, false);
        mSurface = surface(oled);
        mRaised =
                oled
                        ? 0x14FFFFFF
                        : mNight ? 0x1AFFFFFF : mIsPopup ? 0xC7FFFFFF : 0x8FFFFFFF;
        mLine = mNight ? 0x1FF5F7FF : 0x140E1A33;
        mChanges =
                new ListObserver<Void>() {
                    @Override
                    public void onItemRangeInserted(ListObservable source, int index, int count) {
                        refresh();
                    }

                    @Override
                    public void onItemRangeRemoved(ListObservable source, int index, int count) {
                        refresh();
                    }
                };
    }

    private int[] surface(boolean oled) {
        int[] day =
                mIsPopup
                        ? new int[] {0xFFE9F2FF, 0xFFF1F6FF, 0xFFF3F2FF}
                        : new int[] {0xFFD3E4FB, 0xFFE4E8F7, 0xFFF3E8EF};
        int[] colours =
                oled
                        ? new int[] {0xFF0A0D18, 0xFF070910}
                        : mNight ? new int[] {0xFF1B2550, 0xFF141B3D, 0xFF2A2450} : day;
        if (!mBlurred) return colours;
        int density = oled ? 0xEB000000 : mIsPopup && !mNight ? 0xE6000000 : 0xC7000000;
        for (int i = 0; i < colours.length; i++) {
            colours[i] = (colours[i] & 0x00FFFFFF) | density;
        }
        return colours;
    }

    private static boolean canBlur(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return false;
        WindowManager windows = context.getSystemService(WindowManager.class);
        return windows != null && windows.isCrossWindowBlurEnabled();
    }

    @Override
    protected void onCreate(@Nullable Bundle state) {
        super.onCreate(state);
        LinearLayout content = new LinearLayout(getContext());
        content.setOrientation(LinearLayout.VERTICAL);
        content.setPadding(dp(14), mIsPopup ? dp(14) : 0, dp(14), dp(14));
        mContent = content;

        ScrollView scroll =
                new ScrollView(getContext()) {
                    @Override
                    protected void onMeasure(int width, int height) {
                        super.onMeasure(
                                width, MeasureSpec.makeMeasureSpec(tallest(), MeasureSpec.AT_MOST));
                    }
                };
        scroll.setVerticalScrollBarEnabled(false);
        scroll.addView(content);
        mScroll = scroll;

        if (mIsPopup) {
            showInCorner(scroll);
        } else {
            showAtBottom(scroll);
        }
        refresh();
        mItems.addObserver(mChanges);
        if (mIsPopup) {
            popOut();
        } else if (mCard != null) {
            flyIn(mCard);
        }
    }

    private int tallest() {
        int screen = getContext().getResources().getDisplayMetrics().heightPixels;
        if (!mIsPopup) return Math.round(screen * TALLEST);
        WindowManager windows = getContext().getSystemService(WindowManager.class);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R && windows != null) {
            WindowMetrics window = windows.getCurrentWindowMetrics();
            Insets bars =
                    window.getWindowInsets()
                            .getInsetsIgnoringVisibility(WindowInsets.Type.systemBars());
            screen = window.getBounds().height() - bars.top - bars.bottom;
        }
        return Math.max(dp(POPUP_SHORTEST_DP), screen - dp(POPUP_ROOM_DP));
    }

    private void showInCorner(ScrollView scroll) {
        scroll.setBackground(shape(Color.TRANSPARENT, POPUP_CORNER_DP));
        scroll.setClipToOutline(true);
        setContentView(
                scroll, new LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT));
        setCanceledOnTouchOutside(true);
        Window window = getWindow();
        if (window == null) return;
        window.addFlags(WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED);
        window.setBackgroundDrawable(outlined(mSurface, POPUP_CORNER_DP));
        WindowManager.LayoutParams place = window.getAttributes();
        place.gravity = Gravity.TOP | Gravity.END;
        place.width = dp(POPUP_WIDTH_DP);
        place.height = LayoutParams.WRAP_CONTENT;
        place.x = dp(POPUP_END_DP);
        place.y = dp(POPUP_TOP_DP);
        window.setAttributes(place);
    }

    private void popOut() {
        Window window = getWindow();
        if (window == null) return;
        if (!ValueAnimator.areAnimatorsEnabled()) {
            frost(1f);
            return;
        }
        View popup = window.getDecorView();
        boolean isMirrored =
                getContext().getResources().getConfiguration().getLayoutDirection()
                        == View.LAYOUT_DIRECTION_RTL;
        popup.setPivotX(isMirrored ? 0f : dp(POPUP_WIDTH_DP));
        popup.setPivotY(0f);
        popup.setAlpha(0f);
        popup.setScaleX(POPUP_SMALLEST);
        popup.setScaleY(POPUP_SMALLEST);
        popup.animate()
                .alpha(1f)
                .scaleX(1f)
                .scaleY(1f)
                .setDuration(POPUP_OPENS_MS)
                .setInterpolator(new DecelerateInterpolator(2.4f))
                .setUpdateListener(animator -> frost(animator.getAnimatedFraction()));
    }

    private void frost(float shown) {
        Window window = getWindow();
        if (window == null || !mBlurred) return;
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return;
        window.setBackgroundBlurRadius(Math.round(dp(BLUR_DP) * shown));
    }

    private void showAtBottom(ScrollView scroll) {
        View grab = new View(getContext());
        grab.setBackground(shape(mNight ? 0x4DF5F7FF : 0x330E1A33, 3));
        FrameLayout grabArea = new FrameLayout(getContext());
        grabArea.addView(grab, new FrameLayout.LayoutParams(dp(40), dp(4), Gravity.CENTER));
        grabArea.setOnTouchListener((view, touch) -> pull(touch));

        LinearLayout card = new LinearLayout(getContext());
        card.setOrientation(LinearLayout.VERTICAL);
        card.setBackground(outlined(mSurface, CORNER_DP));
        card.setClipToOutline(true);
        card.setElevation(dp(12));
        card.setClickable(true);
        card.addView(grabArea, new LinearLayout.LayoutParams(LayoutParams.MATCH_PARENT, dp(28)));
        card.addView(scroll);

        int screen = getContext().getResources().getConfiguration().screenWidthDp;
        FrameLayout.LayoutParams place =
                new FrameLayout.LayoutParams(
                        dp(Math.min(WIDEST_DP, screen - 16)),
                        LayoutParams.WRAP_CONTENT,
                        Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL);
        place.bottomMargin = dp(8);
        FrameLayout page = new FrameLayout(getContext());
        page.setClipChildren(false);
        page.setOnClickListener(view -> close());
        page.setOnApplyWindowInsetsListener(
                (view, insets) -> {
                    view.setPadding(
                            insets.getSystemWindowInsetLeft(),
                            insets.getSystemWindowInsetTop(),
                            insets.getSystemWindowInsetRight(),
                            insets.getSystemWindowInsetBottom());
                    return insets.consumeSystemWindowInsets();
                });
        page.addView(card, place);
        setContentView(page);
        mCard = card;
        prepareWindow();
    }

    private void prepareWindow() {
        Window window = getWindow();
        if (window == null) return;
        window.addFlags(WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED);
        window.setLayout(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT);
        window.setBackgroundDrawableResource(android.R.color.transparent);
        window.getDecorView()
                .setSystemUiVisibility(
                        View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                                | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN);
        window.setNavigationBarColor(Color.TRANSPARENT);
        window.setStatusBarColor(Color.TRANSPARENT);
        window.addFlags(WindowManager.LayoutParams.FLAG_DIM_BEHIND);
        window.setDimAmount(mNight ? 0.5f : 0.26f);
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S || !mBlurred) return;
        window.addFlags(WindowManager.LayoutParams.FLAG_BLUR_BEHIND);
        WindowManager.LayoutParams attributes = window.getAttributes();
        attributes.setBlurBehindRadius(dp(BLUR_DP));
        window.setAttributes(attributes);
    }

    private boolean pull(MotionEvent touch) {
        View card = mCard;
        if (card == null || mClosing) return false;
        int action = touch.getActionMasked();
        if (action == MotionEvent.ACTION_DOWN) {
            card.animate().cancel();
            mPulledFrom = touch.getRawY() - card.getTranslationY();
        } else if (action == MotionEvent.ACTION_MOVE) {
            card.setTranslationY(Math.max(0f, touch.getRawY() - mPulledFrom));
        } else if (card.getTranslationY() > dp(CLOSE_AFTER_DP)) {
            close();
        } else {
            card.animate().translationY(0f).alpha(1f).setDuration(180);
        }
        return true;
    }

    @Override
    public void cancel() {
        close();
    }

    private void fadeAway() {
        Window window = getWindow();
        if (window == null) {
            dismiss();
            return;
        }
        window.getDecorView()
                .animate()
                .alpha(0f)
                .setDuration(POPUP_CLOSES_MS)
                .setInterpolator(new DecelerateInterpolator())
                .setUpdateListener(animator -> frost(1f - animator.getAnimatedFraction()))
                .withEndAction(this::dismiss);
    }

    private void close() {
        if (mClosing) return;
        View card = mCard;
        if (!ValueAnimator.areAnimatorsEnabled() || (card == null && !mIsPopup)) {
            dismiss();
            return;
        }
        mClosing = true;
        if (card == null) {
            fadeAway();
            return;
        }
        card.animate()
                .translationY(card.getHeight())
                .setDuration(190)
                .setInterpolator(new AccelerateInterpolator(1.4f))
                .withEndAction(this::dismiss);
    }

    private void flyIn(View card) {
        if (!ValueAnimator.areAnimatorsEnabled()) return;
        card.setTranslationY(dp(220));
        card.setAlpha(0f);
        card.animate()
                .translationY(0f)
                .alpha(1f)
                .setDuration(320)
                .setInterpolator(new DecelerateInterpolator(2.4f));
    }

    @Override
    public void dismiss() {
        mItems.removeObserver(mChanges);
        super.dismiss();
    }

    @Override
    @SuppressWarnings("MissingSuperCall")
    public void onBackPressed() {
        if (mOpenedParent != null) {
            mOpenedParent = null;
        } else if (mShowsMore) {
            mShowsMore = false;
        } else {
            close();
            return;
        }
        refresh();
        slideIn(-24);
    }

    private void slideIn(int fromDp) {
        if (mContent == null || !ValueAnimator.areAnimatorsEnabled()) return;
        mContent.setAlpha(0f);
        mContent.setTranslationX(dp(fromDp));
        mContent.animate()
                .alpha(1f)
                .translationX(0f)
                .setDuration(200)
                .setInterpolator(new DecelerateInterpolator(2f));
    }

    private void refresh() {
        if (mContent == null || mScroll == null) return;
        mContent.removeAllViews();
        mScroll.scrollTo(0, 0);
        if (mOpenedParent != null) {
            showSubmenu(mContent, mOpenedParent);
            return;
        }
        List<ListItem> items = allItems();
        List<ListItem> quick = pick(mLook == null ? new int[0] : mLook.quickButtons());
        if (quick.size() < FEWEST_QUICK_BUTTONS) quick.clear();
        List<ListItem> tiles = pick(mLook == null ? new int[0] : mLook.tiles());
        if (tiles.size() > MOST_TILES) tiles.subList(MOST_TILES, tiles.size()).clear();
        List<ListItem> rows = pick(mLook == null ? new int[0] : mLook.rows());
        if (rows.size() > MOST_ROWS) rows.remove(rows.size() - 2);
        items.removeAll(quick);
        items.removeAll(tiles);
        items.removeAll(rows);
        if (mShowsMore && mLook != null) {
            addBackButton(mContent, mLook.more());
            addRows(mContent, items);
            return;
        }
        boolean hidesRest = !rows.isEmpty() && countWithText(items) > FEW_ENOUGH_TO_SHOW;
        addQuickButtons(mContent, quick);
        addTiles(mContent, tiles);
        LinearLayout group = addRows(mContent, rows);
        if (!hidesRest) {
            addRows(mContent, items);
        } else if (group != null && mLook != null) {
            addLine(group);
            group.addView(moreRow(mLook));
        }
    }

    private List<ListItem> allItems() {
        List<ListItem> items = new ArrayList<>();
        mById.clear();
        for (ListItem item : mItems) {
            if (item.type != AppMenuItemType.BUTTON_ROW) remember(item);
        }
        for (ListItem item : mItems) {
            ModelList icons = item.type == AppMenuItemType.BUTTON_ROW ? iconsOf(item.model) : null;
            if (icons == null) {
                items.add(item);
                continue;
            }
            for (ListItem icon : icons) {
                if (remember(icon)) items.add(icon);
            }
            items.add(new ListItem(AppMenuItemType.DIVIDER, item.model));
        }
        return items;
    }

    private boolean remember(ListItem item) {
        if (item.type == AppMenuItemType.DIVIDER
                || !item.model.containsKey(AppMenuItemProperties.MENU_ITEM_ID)) {
            return false;
        }
        return mById.putIfAbsent(item.model.get(AppMenuItemProperties.MENU_ITEM_ID), item) == null;
    }

    private List<ListItem> pick(int[] ids) {
        List<ListItem> picked = new ArrayList<>();
        for (int id : ids) {
            ListItem item = mById.get(id);
            if (item != null) picked.add(item);
        }
        return picked;
    }

    private static boolean hasText(ListItem item) {
        return item.type != AppMenuItemType.DIVIDER && !TextUtils.isEmpty(describe(item.model));
    }

    private static int countWithText(List<ListItem> items) {
        int count = 0;
        for (ListItem item : items) {
            if (hasText(item)) count++;
        }
        return count;
    }

    private View moreRow(AppMenuPropertiesDelegate.KiteMenuLook look) {
        ImageView icon = new ImageView(getContext());
        icon.setImageTintList(ColorStateList.valueOf(mAccent));
        icon.setImageDrawable(getContext().getDrawable(look.moreIcon()));
        LinearLayout row = emptyRow(icon, look.more());
        row.addView(chevron());
        row.setOnClickListener(
                view -> {
                    mShowsMore = true;
                    refresh();
                    slideIn(24);
                });
        return row;
    }

    private void showSubmenu(LinearLayout content, PropertyModel parent) {
        addBackButton(content, titleOf(parent));
        Supplier<List<ListItem>> provider =
                parent.get(AppMenuItemWithSubmenuProperties.SUBMENU_PROVIDER);
        if (provider != null) addRows(content, provider.get());
    }

    private void addBackButton(LinearLayout content, CharSequence title) {
        Button back = new Button(getContext(), null, 0);
        back.setText("‹   " + title);
        back.setAllCaps(false);
        back.setTextColor(mText);
        back.setTextSize(TypedValue.COMPLEX_UNIT_SP, 18);
        back.setTypeface(weight(600));
        back.setGravity(Gravity.START | Gravity.CENTER_VERTICAL);
        back.setPadding(dp(12), 0, dp(12), 0);
        back.setBackground(pressable(Color.TRANSPARENT, 18));
        back.setOnClickListener(view -> onBackPressed());
        content.addView(back, new LinearLayout.LayoutParams(LayoutParams.MATCH_PARENT, dp(52)));
    }

    private void addQuickButtons(LinearLayout content, List<ListItem> items) {
        if (items.isEmpty()) return;
        LinearLayout row = new LinearLayout(getContext());
        for (ListItem item : items) {
            LinearLayout.LayoutParams place =
                    new LinearLayout.LayoutParams(0, LayoutParams.MATCH_PARENT, 1f);
            place.setMarginStart(row.getChildCount() == 0 ? 0 : dp(8));
            row.addView(quickButton(item.model), place);
        }
        LinearLayout.LayoutParams rowPlace =
                new LinearLayout.LayoutParams(
                        LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT);
        content.addView(row, rowPlace);
    }

    private View quickButton(PropertyModel model) {
        int colour = isSet(model, AppMenuItemProperties.CHECKED) ? mAccent : mText;
        LinearLayout button = new LinearLayout(getContext());
        button.setOrientation(LinearLayout.VERTICAL);
        button.setGravity(Gravity.CENTER);
        button.setMinimumHeight(dp(73));
        button.setPadding(dp(4), dp(10), dp(4), dp(10));
        button.setBackground(pressable(mRaised, 20));
        ImageView icon = new ImageView(getContext());
        showIcon(icon, model, colour);
        button.addView(icon, new LinearLayout.LayoutParams(dp(22), dp(22)));
        TextView title = words(titleOf(model), 12, colour);
        title.setTypeface(weight(500));
        title.setGravity(Gravity.CENTER);
        title.setMaxLines(1);
        title.setEllipsize(TextUtils.TruncateAt.END);
        title.setPadding(0, dp(7), 0, 0);
        button.addView(title);
        makeClickable(button, model);
        return button;
    }

    private void addTiles(LinearLayout content, List<ListItem> items) {
        LinearLayout row = null;
        for (ListItem item : items) {
            if (row == null || row.getChildCount() == TILES_PER_ROW) {
                row = new LinearLayout(getContext());
                LinearLayout.LayoutParams rowPlace =
                        new LinearLayout.LayoutParams(
                                LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT);
                rowPlace.topMargin = content.getChildCount() == 0 ? 0 : dp(8);
                content.addView(row, rowPlace);
            }
            LinearLayout.LayoutParams place =
                    new LinearLayout.LayoutParams(0, LayoutParams.MATCH_PARENT, 1f);
            place.setMarginStart(row.getChildCount() == 0 ? 0 : dp(8));
            row.addView(tile(item.model), place);
        }
    }

    private View tile(PropertyModel model) {
        PropertyModel toggle = toggleOf(model);
        int id = model.get(AppMenuItemProperties.MENU_ITEM_ID);
        boolean on =
                toggle == null
                        ? mLook != null && mLook.isOn(id)
                        : isSet(toggle, AppMenuItemProperties.CHECKED);
        LinearLayout tile = new LinearLayout(getContext());
        tile.setOrientation(LinearLayout.VERTICAL);
        tile.setMinimumHeight(dp(101));
        tile.setPadding(dp(14), dp(14), dp(14), dp(14));
        tile.setBackground(pressable(on ? mAccent : mRaised, 22));

        ImageView icon = new ImageView(getContext());
        showIcon(icon, model, on ? mOnAccent : mText);
        tile.addView(icon, new LinearLayout.LayoutParams(dp(24), dp(24)));

        TextView title =
                words(titleOf(model), 15, on ? mOnAccent : mText);
        title.setTypeface(weight(700));
        title.setPadding(0, dp(12), 0, 0);
        tile.addView(title);

        CharSequence note =
                toggle == null ? noteOf(id) : textIn(model, AppMenuItemProperties.TITLE_CONDENSED);
        if (!TextUtils.isEmpty(note)) {
            tile.addView(words(note, 13, on ? mOnAccent : mQuietText));
        }
        makeClickable(tile, model);
        return tile;
    }

    private @Nullable LinearLayout addRows(LinearLayout content, List<ListItem> items) {
        LinearLayout group = null;
        for (ListItem item : items) {
            if (item.type == AppMenuItemType.DIVIDER) {
                group = null;
                continue;
            }
            if (!hasText(item)) continue;
            if (group == null) {
                group = new LinearLayout(getContext());
                group.setOrientation(LinearLayout.VERTICAL);
                group.setBackground(shape(mRaised, 22));
                group.setClipToOutline(true);
                LinearLayout.LayoutParams place =
                        new LinearLayout.LayoutParams(
                                LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT);
                place.topMargin = content.getChildCount() == 0 ? 0 : dp(10);
                content.addView(group, place);
            } else {
                addLine(group);
            }
            group.addView(row(item));
        }
        return group;
    }

    private void addLine(LinearLayout group) {
        View line = new View(getContext());
        line.setBackgroundColor(mLine);
        group.addView(line, new LinearLayout.LayoutParams(LayoutParams.MATCH_PARENT, dp(1)));
    }

    private LinearLayout emptyRow(ImageView icon, CharSequence text) {
        LinearLayout row = new LinearLayout(getContext());
        row.setGravity(Gravity.CENTER_VERTICAL);
        row.setMinimumHeight(dp(54));
        row.setPadding(dp(16), dp(6), dp(14), dp(6));
        row.setBackground(pressable(Color.TRANSPARENT, 0));
        LinearLayout.LayoutParams iconPlace = new LinearLayout.LayoutParams(dp(22), dp(22));
        iconPlace.setMarginEnd(dp(14));
        row.addView(icon, iconPlace);
        TextView title = words(text, 15, mText);
        title.setMaxLines(2);
        title.setEllipsize(TextUtils.TruncateAt.END);
        row.addView(title, new LinearLayout.LayoutParams(0, LayoutParams.WRAP_CONTENT, 1f));
        return row;
    }

    private TextView chevron() {
        TextView arrow = words("›", 22, mQuietText);
        arrow.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        arrow.setPadding(dp(8), 0, 0, dp(3));
        return arrow;
    }

    private View row(ListItem item) {
        PropertyModel model = item.model;
        ImageView icon = new ImageView(getContext());
        showIcon(icon, model, mAccent);
        LinearLayout row = emptyRow(icon, titleOf(model));

        if (model.containsKey(AppMenuItemWithSubmenuProperties.SUBMENU_PROVIDER)) {
            row.addView(chevron());
            row.setOnClickListener(
                    view -> {
                        mOpenedParent = model;
                        refresh();
                        slideIn(24);
                    });
            return row;
        }
        if (isMainRow(model)) {
            CharSequence note = noteOf(model.get(AppMenuItemProperties.MENU_ITEM_ID));
            if (!TextUtils.isEmpty(note)) row.addView(words(note, 13, mAccent));
            row.addView(chevron());
        } else {
            addExtras(row, model);
        }
        makeClickable(row, model);
        return row;
    }

    private boolean isMainRow(PropertyModel model) {
        if (mLook == null || !model.containsKey(AppMenuItemProperties.MENU_ITEM_ID)) return false;
        int id = model.get(AppMenuItemProperties.MENU_ITEM_ID);
        for (int row : mLook.rows()) {
            if (row == id) return true;
        }
        return false;
    }

    private void addExtras(LinearLayout row, PropertyModel model) {
        ModelList icons = iconsOf(model);
        if (icons == null) return;
        for (ListItem extra : icons) {
            if (isSet(extra.model, AppMenuItemProperties.CHECKABLE)) {
                Switch mark = new Switch(getContext());
                mark.setChecked(isSet(extra.model, AppMenuItemProperties.CHECKED));
                mark.setThumbTintList(ColorStateList.valueOf(mark.isChecked() ? mAccent : mQuietText));
                mark.setTrackTintList(ColorStateList.valueOf(mark.isChecked() ? mAccent : mQuietText));
                mark.setClickable(false);
                mark.setFocusable(false);
                row.addView(mark);
                continue;
            }
            ImageView button = new ImageView(getContext());
            button.setScaleType(ImageView.ScaleType.CENTER);
            button.setBackground(pressable(Color.TRANSPARENT, 22));
            button.setContentDescription(describe(extra.model));
            showIcon(button, extra.model, mQuietText);
            makeClickable(button, extra.model);
            row.addView(button, new LinearLayout.LayoutParams(dp(44), dp(44)));
        }
    }

    private void makeClickable(View view, PropertyModel model) {
        boolean enabled = isSet(model, AppMenuItemProperties.ENABLED);
        view.setEnabled(enabled);
        view.setAlpha(enabled ? 1f : FADED);
        view.setFocusable(true);
        if (enabled) view.setOnClickListener(clicked -> mChoose.accept(model));
    }

    private void showIcon(ImageView image, PropertyModel model, int color) {
        image.setImportantForAccessibility(
                image.getContentDescription() == null
                        ? View.IMPORTANT_FOR_ACCESSIBILITY_NO
                        : View.IMPORTANT_FOR_ACCESSIBILITY_YES);
        if (!isSet(model, AppMenuItemProperties.ICON_NO_TINT)) {
            image.setImageTintList(ColorStateList.valueOf(color));
        }
        int own = mLook == null ? 0 : mLook.icon(model.get(AppMenuItemProperties.MENU_ITEM_ID));
        if (own != 0) {
            image.setImageDrawable(getContext().getDrawable(own));
            return;
        }
        Drawable drawable = valueIn(model, AppMenuItemProperties.ICON);
        if (drawable != null) {
            image.setImageDrawable(drawable);
            return;
        }
        LazyOneshotSupplier<Drawable> later = valueIn(model, AppMenuItemProperties.ICON_SUPPLIER);
        if (later == null) return;
        later.onAvailable(image::setImageDrawable);
        later.get();
    }

    private static @Nullable ModelList iconsOf(PropertyModel model) {
        return valueIn(model, AppMenuItemProperties.ADDITIONAL_ICONS);
    }

    private static @Nullable PropertyModel toggleOf(PropertyModel model) {
        ModelList icons = iconsOf(model);
        if (icons == null) return null;
        for (ListItem icon : icons) {
            if (isSet(icon.model, AppMenuItemProperties.CHECKABLE)) return icon.model;
        }
        return null;
    }

    private CharSequence titleOf(PropertyModel model) {
        String own =
                mLook == null
                        ? null
                        : mLook.title(
                                model.get(AppMenuItemProperties.MENU_ITEM_ID),
                                isSet(model, AppMenuItemProperties.CHECKED));
        if (own != null) return own;
        CharSequence title = textIn(model, AppMenuItemProperties.TITLE);
        return TextUtils.isEmpty(title) ? describe(model) : title;
    }

    private CharSequence noteOf(int id) {
        String note = mLook == null ? null : mLook.note(id);
        return note == null ? "" : note;
    }

    private Typeface weight(int weight) {
        return Typeface.create(mFont == null ? Typeface.DEFAULT : mFont, weight, false);
    }

    private static CharSequence describe(PropertyModel model) {
        CharSequence brief = textIn(model, AppMenuItemProperties.TITLE_CONDENSED);
        return TextUtils.isEmpty(brief) ? textIn(model, AppMenuItemProperties.TITLE) : brief;
    }

    private static boolean isSet(PropertyModel model, ReadableBooleanPropertyKey key) {
        return model.containsKey(key) && model.get(key);
    }

    private static <T> @Nullable T valueIn(PropertyModel model, ReadableObjectPropertyKey<T> key) {
        return model.containsKey(key) ? model.get(key) : null;
    }

    private static CharSequence textIn(
            PropertyModel model, ReadableObjectPropertyKey<CharSequence> key) {
        CharSequence text = valueIn(model, key);
        return text == null ? "" : text;
    }

    private TextView words(CharSequence text, int size, int color) {
        TextView view = new TextView(getContext());
        view.setText(text);
        view.setTextSize(TypedValue.COMPLEX_UNIT_SP, size);
        view.setTextColor(color);
        view.setTypeface(weight(400));
        return view;
    }

    private GradientDrawable shape(int color, int radius) {
        GradientDrawable drawable = new GradientDrawable();
        drawable.setColor(color);
        drawable.setCornerRadius(dp(radius));
        return drawable;
    }

    private GradientDrawable outlined(int[] colours, int radius) {
        GradientDrawable drawable =
                new GradientDrawable(GradientDrawable.Orientation.TOP_BOTTOM, colours);
        drawable.setCornerRadius(dp(radius));
        drawable.setStroke(dp(1), mNight ? 0x24F5F7FF : 0xB3FFFFFF);
        return drawable;
    }

    private RippleDrawable pressable(int color, int radius) {
        return new RippleDrawable(
                ColorStateList.valueOf(mNight ? 0x29F5F7FF : 0x1F2F6BFF),
                shape(color, radius),
                shape(Color.WHITE, radius));
    }

    private int dp(int value) {
        return Math.round(value * getContext().getResources().getDisplayMetrics().density);
    }
}
