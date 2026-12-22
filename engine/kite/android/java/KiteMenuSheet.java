package org.chromium.chrome.browser.ui.appmenu;

import android.animation.ValueAnimator;
import android.app.Dialog;
import android.content.Context;
import android.content.res.ColorStateList;
import android.content.res.Configuration;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.os.Bundle;
import android.text.TextUtils;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup.LayoutParams;
import android.view.Window;
import android.view.WindowManager;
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
import org.chromium.ui.modelutil.ListObservable;
import org.chromium.ui.modelutil.ListObservable.ListObserver;
import org.chromium.ui.modelutil.MVCListAdapter.ListItem;
import org.chromium.ui.modelutil.MVCListAdapter.ModelList;
import org.chromium.ui.modelutil.PropertyModel;
import org.chromium.ui.modelutil.PropertyModel.ReadableBooleanPropertyKey;
import org.chromium.ui.modelutil.PropertyModel.ReadableObjectPropertyKey;

import java.util.ArrayList;
import java.util.List;
import java.util.function.Consumer;
import java.util.function.IntPredicate;
import java.util.function.Supplier;

@NullMarked
@SuppressWarnings("deprecation")
class KiteMenuSheet extends Dialog {
    private static final String OLED = "kite_oled";
    private static final int PHONE_WIDTH_DP = 600;
    private static final int WIDEST_DP = 480;
    private static final int TILES_PER_ROW = 2;
    private static final float TALLEST = 0.86f;
    private static final float FADED = 0.4f;

    private final ModelList mItems;
    private final IntPredicate mIsTile;
    private final Consumer<PropertyModel> mChoose;
    private final ListObserver<Void> mChanges;
    private final boolean mNight;
    private final int mText;
    private final int mQuietText;
    private final int mAccent;
    private final int mOnAccent;
    private final int mSurface;
    private final int mRaised;
    private final int mLine;

    private @Nullable LinearLayout mContent;
    private @Nullable ScrollView mScroll;
    private @Nullable PropertyModel mOpenedParent;

    static boolean fits(Context context) {
        return context.getResources().getConfiguration().smallestScreenWidthDp < PHONE_WIDTH_DP;
    }

    KiteMenuSheet(
            Context context,
            ModelList items,
            IntPredicate isTile,
            Consumer<PropertyModel> choose) {
        super(context, android.R.style.Theme_DeviceDefault_NoActionBar);
        mItems = items;
        mIsTile = isTile;
        mChoose = choose;
        int mode =
                context.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
        mNight = mode == Configuration.UI_MODE_NIGHT_YES;
        mText = mNight ? 0xFFF5F7FF : 0xFF0E1A33;
        mQuietText = mNight ? 0xFFB9C2E3 : 0xFF4A5876;
        mAccent = mNight ? 0xFF6FB1FF : 0xFF2156E8;
        mOnAccent = mNight ? 0xFF070B1C : 0xFFFFFFFF;
        boolean oled =
                mNight && ContextUtils.getAppSharedPreferences().getBoolean(OLED, false);
        mSurface = oled ? 0xFF070910 : mNight ? 0xFF101735 : 0xFFE6EEFB;
        mRaised = oled ? 0xFF11152A : mNight ? 0xFF18214A : 0xFFFBFDFF;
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

    @Override
    protected void onCreate(@Nullable Bundle state) {
        super.onCreate(state);
        LinearLayout content = new LinearLayout(getContext());
        content.setOrientation(LinearLayout.VERTICAL);
        content.setPadding(dp(14), 0, dp(14), dp(14));
        mContent = content;

        ScrollView scroll =
                new ScrollView(getContext()) {
                    @Override
                    protected void onMeasure(int width, int height) {
                        int screen = getResources().getDisplayMetrics().heightPixels;
                        super.onMeasure(
                                width,
                                MeasureSpec.makeMeasureSpec(
                                        Math.round(screen * TALLEST), MeasureSpec.AT_MOST));
                    }
                };
        scroll.setVerticalScrollBarEnabled(false);
        scroll.addView(content);
        mScroll = scroll;

        View grab = new View(getContext());
        grab.setBackground(shape(mNight ? 0x4DF5F7FF : 0x330E1A33, 3));
        LinearLayout.LayoutParams grabPlace = new LinearLayout.LayoutParams(dp(40), dp(4));
        grabPlace.gravity = Gravity.CENTER_HORIZONTAL;
        grabPlace.setMargins(0, dp(10), 0, dp(14));

        LinearLayout card = new LinearLayout(getContext());
        card.setOrientation(LinearLayout.VERTICAL);
        card.setBackground(outlined(mSurface, 30));
        card.setClipToOutline(true);
        card.setElevation(dp(12));
        card.setClickable(true);
        card.addView(grab, grabPlace);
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
        page.setOnClickListener(view -> dismiss());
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
        setCanceledOnTouchOutside(true);
        prepareWindow();
        refresh();
        mItems.addObserver(mChanges);
        flyIn(card);
    }

    private void prepareWindow() {
        Window window = getWindow();
        if (window == null) return;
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
        window.setDimAmount(mNight ? 0.55f : 0.32f);
    }

    private void flyIn(View card) {
        if (!ValueAnimator.areAnimatorsEnabled()) return;
        card.setTranslationY(dp(120));
        card.setAlpha(0f);
        card.animate()
                .translationY(0f)
                .alpha(1f)
                .setDuration(260)
                .setInterpolator(new DecelerateInterpolator(2f));
    }

    @Override
    public void dismiss() {
        mItems.removeObserver(mChanges);
        super.dismiss();
    }

    @Override
    @SuppressWarnings("MissingSuperCall")
    public void onBackPressed() {
        if (mOpenedParent == null) {
            dismiss();
            return;
        }
        mOpenedParent = null;
        refresh();
    }

    private void refresh() {
        if (mContent == null || mScroll == null) return;
        mContent.removeAllViews();
        mScroll.scrollTo(0, 0);
        if (mOpenedParent != null) {
            showSubmenu(mContent, mOpenedParent);
            return;
        }
        List<ListItem> items = new ArrayList<>();
        for (ListItem item : mItems) items.add(item);
        addQuickButtons(mContent, items);
        addTiles(mContent, items);
        addRows(mContent, items);
    }

    private void showSubmenu(LinearLayout content, PropertyModel parent) {
        Button back = new Button(getContext(), null, 0);
        back.setText("‹   " + textIn(parent, AppMenuItemProperties.TITLE));
        back.setAllCaps(false);
        back.setTextColor(mText);
        back.setTextSize(TypedValue.COMPLEX_UNIT_SP, 18);
        back.setTypeface(Typeface.create(back.getTypeface(), 600, false));
        back.setGravity(Gravity.START | Gravity.CENTER_VERTICAL);
        back.setPadding(dp(12), 0, dp(12), 0);
        back.setBackground(pressable(Color.TRANSPARENT, 18));
        back.setOnClickListener(view -> onBackPressed());
        content.addView(back, new LinearLayout.LayoutParams(LayoutParams.MATCH_PARENT, dp(52)));
        Supplier<List<ListItem>> provider =
                parent.get(AppMenuItemWithSubmenuProperties.SUBMENU_PROVIDER);
        if (provider != null) addRows(content, provider.get());
    }

    private void addQuickButtons(LinearLayout content, List<ListItem> items) {
        for (ListItem item : items) {
            if (item.type != AppMenuItemType.BUTTON_ROW) continue;
            ModelList icons = iconsOf(item.model);
            if (icons == null) continue;
            LinearLayout row = new LinearLayout(getContext());
            for (ListItem icon : icons) {
                LinearLayout.LayoutParams place =
                        new LinearLayout.LayoutParams(0, LayoutParams.MATCH_PARENT, 1f);
                place.setMarginStart(row.getChildCount() == 0 ? 0 : dp(8));
                row.addView(quickButton(icon.model), place);
            }
            content.addView(row, new LinearLayout.LayoutParams(LayoutParams.MATCH_PARENT, dp(60)));
        }
    }

    private View quickButton(PropertyModel model) {
        boolean chosen = isSet(model, AppMenuItemProperties.CHECKED);
        ImageView button = new ImageView(getContext());
        button.setScaleType(ImageView.ScaleType.CENTER);
        button.setBackground(pressable(mRaised, 20));
        button.setContentDescription(describe(model));
        showIcon(button, model, chosen ? mAccent : mText);
        makeClickable(button, model);
        return button;
    }

    private void addTiles(LinearLayout content, List<ListItem> items) {
        LinearLayout row = null;
        for (ListItem item : items) {
            if (!isTile(item)) continue;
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

    private boolean isTile(ListItem item) {
        return item.type != AppMenuItemType.DIVIDER
                && item.model.containsKey(AppMenuItemProperties.TITLE)
                && mIsTile.test(item.model.get(AppMenuItemProperties.MENU_ITEM_ID));
    }

    private View tile(PropertyModel model) {
        PropertyModel toggle = toggleOf(model);
        boolean on = toggle != null && isSet(toggle, AppMenuItemProperties.CHECKED);
        LinearLayout tile = new LinearLayout(getContext());
        tile.setOrientation(LinearLayout.VERTICAL);
        tile.setMinimumHeight(dp(88));
        tile.setPadding(dp(16), dp(14), dp(16), dp(14));
        tile.setBackground(pressable(on ? mAccent : mRaised, 24));

        ImageView icon = new ImageView(getContext());
        showIcon(icon, model, on ? mOnAccent : mText);
        tile.addView(icon, new LinearLayout.LayoutParams(dp(24), dp(24)));

        TextView title =
                words(textIn(model, AppMenuItemProperties.TITLE), 15, on ? mOnAccent : mText);
        title.setTypeface(Typeface.create(title.getTypeface(), 600, false));
        title.setPadding(0, dp(10), 0, 0);
        tile.addView(title);

        CharSequence note = toggle == null ? "" : textIn(model, AppMenuItemProperties.TITLE_CONDENSED);
        if (!TextUtils.isEmpty(note)) {
            tile.addView(words(note, 13, on ? mOnAccent : mQuietText));
        }
        makeClickable(tile, model);
        return tile;
    }

    private void addRows(LinearLayout content, List<ListItem> items) {
        LinearLayout group = null;
        for (ListItem item : items) {
            if (item.type == AppMenuItemType.DIVIDER) {
                group = null;
                continue;
            }
            if (item.type == AppMenuItemType.BUTTON_ROW
                    || !item.model.containsKey(AppMenuItemProperties.TITLE)
                    || (mOpenedParent == null && isTile(item))) {
                continue;
            }
            if (group == null) {
                group = new LinearLayout(getContext());
                group.setOrientation(LinearLayout.VERTICAL);
                group.setBackground(shape(mRaised, 24));
                group.setClipToOutline(true);
                LinearLayout.LayoutParams place =
                        new LinearLayout.LayoutParams(
                                LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT);
                place.topMargin = content.getChildCount() == 0 ? 0 : dp(8);
                content.addView(group, place);
            } else {
                View line = new View(getContext());
                line.setBackgroundColor(mLine);
                LinearLayout.LayoutParams place =
                        new LinearLayout.LayoutParams(LayoutParams.MATCH_PARENT, dp(1));
                place.setMarginStart(dp(54));
                group.addView(line, place);
            }
            group.addView(row(item));
        }
    }

    private View row(ListItem item) {
        PropertyModel model = item.model;
        LinearLayout row = new LinearLayout(getContext());
        row.setGravity(Gravity.CENTER_VERTICAL);
        row.setMinimumHeight(dp(52));
        row.setPadding(dp(16), dp(6), dp(12), dp(6));
        row.setBackground(pressable(Color.TRANSPARENT, 0));

        ImageView icon = new ImageView(getContext());
        showIcon(icon, model, mAccent);
        LinearLayout.LayoutParams iconPlace = new LinearLayout.LayoutParams(dp(22), dp(22));
        iconPlace.setMarginEnd(dp(16));
        row.addView(icon, iconPlace);

        TextView title = words(textIn(model, AppMenuItemProperties.TITLE), 16, mText);
        title.setMaxLines(2);
        title.setEllipsize(TextUtils.TruncateAt.END);
        row.addView(title, new LinearLayout.LayoutParams(0, LayoutParams.WRAP_CONTENT, 1f));

        if (model.containsKey(AppMenuItemWithSubmenuProperties.SUBMENU_PROVIDER)) {
            row.addView(words("›", 22, mQuietText));
            row.setOnClickListener(
                    view -> {
                        mOpenedParent = model;
                        refresh();
                    });
            return row;
        }
        addExtras(row, model);
        makeClickable(row, model);
        return row;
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
        return view;
    }

    private GradientDrawable shape(int color, int radius) {
        GradientDrawable drawable = new GradientDrawable();
        drawable.setColor(color);
        drawable.setCornerRadius(dp(radius));
        return drawable;
    }

    private GradientDrawable outlined(int color, int radius) {
        GradientDrawable drawable = shape(color, radius);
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
