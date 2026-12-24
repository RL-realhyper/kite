package org.chromium.chrome.browser.hub;

import android.app.Activity;
import android.content.Context;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.text.TextUtils;
import android.view.Gravity;
import android.view.LayoutInflater;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.LinearLayout;

import org.chromium.base.Callback;
import org.chromium.base.supplier.NonNullObservableSupplier;
import org.chromium.base.supplier.ObservableSuppliers;
import org.chromium.chrome.browser.toolbar.top.KiteTabsLook;
import org.chromium.chrome.browser.ui.actions.button.DisplayButtonData;
import org.chromium.chrome.browser.ui.actions.button.FullButtonData;
import org.chromium.components.browser_ui.widget.MenuOrKeyboardActionController;

final class KiteTabsDock implements HubBottomToolbarDelegate {
    private static final int SIDE_DP = 20;
    private static final int ABOVE_DP = 8;
    private static final int BELOW_DP = 14;
    private static final int HEIGHT_DP = 58;
    private static final int PADDING_DP = 6;
    private static final int BUTTON_CORNER_DP = 23;
    private static final int ICON_DP = 20;
    private static final int TEXT_SP = 15;
    private static final int PRESSED = 0x26000000;

    private final Activity mActivity;
    private final NonNullObservableSupplier<Boolean> mVisible = ObservableSuppliers.alwaysTrue();
    private final Callback<Pane> mOnPaneChanged = this::showPane;

    private PaneManager mPanes;
    private Runnable mLeave;
    private LinearLayout mDock;
    private Button mCloseAll;
    private Button mNewTab;
    private Button mDone;
    private Pane mPane;

    KiteTabsDock(Activity activity) {
        mActivity = activity;
    }

    void whenDone(Runnable leave) {
        mLeave = leave;
    }

    @Override
    public HubBottomToolbarView initializeBottomToolbarView(
            Context context, ViewGroup container, PaneManager panes, HubColorMixer colours) {
        HubBottomToolbarView holder =
                (HubBottomToolbarView)
                        LayoutInflater.from(context)
                                .inflate(R.layout.hub_bottom_toolbar_layout, container, false);
        holder.setPadding(dp(SIDE_DP), dp(ABOVE_DP), dp(SIDE_DP), dp(BELOW_DP));

        mDock = new LinearLayout(context);
        mDock.setGravity(Gravity.CENTER_VERTICAL);
        mDock.setPadding(dp(PADDING_DP), dp(PADDING_DP), dp(PADDING_DP), dp(PADDING_DP));
        holder.addView(
                mDock,
                new LinearLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT, dp(HEIGHT_DP)));

        mCloseAll = addButton(context, 1f, view -> closeAll());
        mNewTab = addButton(context, 1.35f, this::openTab);
        mDone = addButton(context, 1f, view -> leave());
        mCloseAll.setText(R.string.kite_close_all);
        mDone.setText(R.string.kite_done);

        container.addView(
                holder,
                new LinearLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        mPanes = panes;
        panes.getFocusedPaneSupplier().addSyncObserverAndPostIfNonNull(mOnPaneChanged);
        return holder;
    }

    private Button addButton(Context context, float share, View.OnClickListener onClick) {
        Button button = new Button(context, null, 0, R.style.TextAppearance_TextMediumThick_Primary);
        button.setTextSize(TEXT_SP);
        button.setAllCaps(false);
        button.setGravity(Gravity.CENTER);
        button.setSingleLine(true);
        button.setEllipsize(TextUtils.TruncateAt.END);
        button.setClickable(true);
        button.setFocusable(true);
        button.setOnClickListener(onClick);
        mDock.addView(
                button,
                new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.MATCH_PARENT, share));
        return button;
    }

    private void showPane(Pane pane) {
        mPane = pane;
        if (pane == null) return;
        boolean isPrivate = pane.getColorScheme() == HubColorScheme.INCOGNITO;
        boolean hasTabs =
                pane.getPaneId() == PaneId.TAB_SWITCHER
                        || pane.getPaneId() == PaneId.INCOGNITO_TAB_SWITCHER;
        FullButtonData action = pane.getActionButtonDataSupplier().get();

        mDock.setBackground(KiteTabsLook.glass(mActivity, isPrivate, HEIGHT_DP / 2f));
        int text = KiteTabsLook.text(mActivity, isPrivate);
        mCloseAll.setTextColor(text);
        mDone.setTextColor(text);
        mCloseAll.setBackground(pill(Color.TRANSPARENT));
        mDone.setBackground(pill(Color.TRANSPARENT));
        DisplayButtonData side = pane.getReferenceButtonDataSupplier().get();
        boolean isEmpty = side != null && "0".equals(KiteTabsBar.count(side, mActivity));
        mCloseAll.setVisibility(hasTabs && !isEmpty ? View.VISIBLE : View.GONE);

        mNewTab.setVisibility(hasTabs || action != null ? View.VISIBLE : View.GONE);
        if (!hasTabs && action == null) return;
        int onAction = KiteTabsLook.onAction(mActivity, isPrivate);
        mNewTab.setBackground(pill(KiteTabsLook.action(mActivity, isPrivate)));
        mNewTab.setTextColor(onAction);
        mNewTab.setText(
                hasTabs
                        ? mActivity.getString(
                                isPrivate ? R.string.kite_private_tab : R.string.kite_new_tab)
                        : action.resolveText(mActivity));
        showPlus(action, onAction);
    }

    private void showPlus(FullButtonData action, int colour) {
        Drawable plus = action == null ? null : action.resolveIcon(mActivity);
        if (plus != null) {
            plus = plus.mutate();
            plus.setTint(colour);
            plus.setBounds(0, 0, dp(ICON_DP), dp(ICON_DP));
        }
        mNewTab.setCompoundDrawablesRelative(plus, null, null, null);
        mNewTab.setCompoundDrawablePadding(dp(PADDING_DP));
        mNewTab.setPaddingRelative(dp(plus == null ? PADDING_DP : ICON_DP), 0, dp(ICON_DP), 0);
    }

    private Drawable pill(int colour) {
        GradientDrawable shape = new GradientDrawable();
        shape.setCornerRadius(dp(BUTTON_CORNER_DP));
        shape.setColor(colour);
        GradientDrawable mask = new GradientDrawable();
        mask.setCornerRadius(dp(BUTTON_CORNER_DP));
        mask.setColor(Color.WHITE);
        return new RippleDrawable(ColorStateList.valueOf(PRESSED), shape, mask);
    }

    private void openTab(View button) {
        FullButtonData action = mPane == null ? null : mPane.getActionButtonDataSupplier().get();
        if (action != null) action.onPress(button);
    }

    private void closeAll() {
        if (mPane == null) return;
        boolean isPrivate = mPane.getPaneId() == PaneId.INCOGNITO_TAB_SWITCHER;
        if (mActivity instanceof MenuOrKeyboardActionController actions) {
            actions.onMenuOrKeyboardAction(
                    isPrivate
                            ? R.id.close_all_incognito_tabs_menu_id
                            : R.id.close_all_tabs_menu_id,
                    false);
        }
    }

    private void leave() {
        if (mLeave != null) mLeave.run();
    }

    private int dp(int size) {
        return Math.round(size * mActivity.getResources().getDisplayMetrics().density);
    }

    @Override
    public boolean isBottomToolbarEnabled() {
        return true;
    }

    @Override
    public NonNullObservableSupplier<Boolean> getBottomToolbarVisibilitySupplier() {
        return mVisible;
    }

    @Override
    public void attachBottomBarView(View view) {}

    @Override
    public void destroy() {
        if (mPanes != null) mPanes.getFocusedPaneSupplier().removeObserver(mOnPaneChanged);
    }
}
