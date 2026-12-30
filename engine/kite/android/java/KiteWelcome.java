package org.chromium.chrome.browser.ntp;

import android.app.Activity;
import android.app.Dialog;
import android.content.res.ColorStateList;
import android.content.res.Configuration;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.os.Bundle;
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
import android.widget.RadioButton;
import android.widget.RadioGroup;
import android.widget.ScrollView;
import android.widget.Switch;
import android.widget.TextView;

import org.chromium.base.ContextUtils;
import org.chromium.chrome.R;
import org.chromium.chrome.browser.preferences.Pref;
import org.chromium.chrome.browser.profiles.ProfileManager;
import org.chromium.chrome.browser.search_engines.TemplateUrlServiceFactory;
import org.chromium.components.prefs.PrefService;
import org.chromium.components.search_engines.TemplateUrl;
import org.chromium.components.search_engines.TemplateUrlService;
import org.chromium.components.user_prefs.UserPrefs;
import org.chromium.ui.util.KitePage;

import java.util.List;

public class KiteWelcome extends Dialog {
    private static final String DONE = "kite_welcome_done";
    private static final int STEPS = 3;
    private static final int MOST_ENGINES = 6;
    private static final int CARD_WIDTH_DP = 520;

    private LinearLayout mCard;
    private int mStep;

    public static KiteWelcome showIfNew(Activity activity) {
        if (activity == null || activity.isFinishing() || activity.isDestroyed()) return null;
        if (ContextUtils.getAppSharedPreferences().getBoolean(DONE, false)) return null;
        KiteWelcome welcome = new KiteWelcome(activity);
        welcome.show();
        return welcome;
    }

    private KiteWelcome(Activity activity) {
        super(activity, android.R.style.Theme_DeviceDefault_NoActionBar);
        setOnCancelListener(dialog -> remember());
    }

    private static void remember() {
        ContextUtils.getAppSharedPreferences().edit().putBoolean(DONE, true).apply();
    }

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        mCard = new LinearLayout(getContext());
        mCard.setOrientation(LinearLayout.VERTICAL);
        mCard.setPadding(dp(26), dp(28), dp(26), dp(22));
        mCard.setBackground(rounded(color(R.color.kite_welcome_card), 30));
        mCard.setElevation(dp(10));

        int screen = getContext().getResources().getConfiguration().screenWidthDp;
        FrameLayout.LayoutParams place =
                new FrameLayout.LayoutParams(
                        dp(Math.min(CARD_WIDTH_DP, screen - 32)),
                        LayoutParams.WRAP_CONTENT,
                        Gravity.CENTER);
        place.topMargin = dp(48);
        place.bottomMargin = dp(48);
        FrameLayout middle = new FrameLayout(getContext());
        middle.setClipChildren(false);
        middle.addView(mCard, place);

        ScrollView page = new ScrollView(getContext());
        page.setFillViewport(true);
        page.setBackground(new KiteSky(getContext()));
        page.addView(middle);
        page.setClipToPadding(false);
        keepClearOfSystemBars(page);
        setContentView(page);

        Window window = getWindow();
        if (window != null) {
            window.setLayout(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT);
            window.clearFlags(WindowManager.LayoutParams.FLAG_DIM_BEHIND);
            drawBehindSystemBars(window);
        }
        show(0);
    }

    private static void keepClearOfSystemBars(View page) {
        page.setOnApplyWindowInsetsListener(
                (view, insets) -> {
                    view.setPadding(
                            insets.getSystemWindowInsetLeft(),
                            insets.getSystemWindowInsetTop(),
                            insets.getSystemWindowInsetRight(),
                            insets.getSystemWindowInsetBottom());
                    return insets.consumeSystemWindowInsets();
                });
    }

    private void drawBehindSystemBars(Window window) {
        int night =
                getContext().getResources().getConfiguration().uiMode
                        & Configuration.UI_MODE_NIGHT_MASK;
        int layout =
                View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                        | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN;
        int darkIcons =
                night == Configuration.UI_MODE_NIGHT_YES
                        ? 0
                        : View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR
                                | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
        window.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);
        window.getDecorView().setSystemUiVisibility(layout | darkIcons);
        window.setStatusBarColor(Color.TRANSPARENT);
        window.setNavigationBarColor(Color.TRANSPARENT);
        window.setNavigationBarContrastEnforced(false);
    }

    private void show(int step) {
        mStep = step;
        mCard.removeAllViews();
        if (step == 0) {
            addKite();
            addTitle("Welcome to Kite");
            addText("A calm browser that keeps what you do to yourself.");
            addPoint("Nothing is sent about you", "No usage stats, no crash reports, no account.");
            addPoint("Shield is on", "Ads and trackers are blocked, and tracking is cleaned out of links.");
            addPoint("Harder to recognise", "Sites get slightly different details, so they can’t easily follow you.");
        } else if (step == 1) {
            addTitle("Getting around");
            addText("The address bar sits at the bottom, close to your thumb.");
            addPoint("Swipe it sideways", "Moves to the tab next door.");
            addPoint("Pull it up", "Shows all your tabs.");
            addPoint("On a tablet", "Your tabs sit in a sidebar. The button next to Back hides it and brings it back.");
        } else {
            addTitle("Pick a search engine");
            addText("You can change this at any time in Settings.");
            addEngines();
            addSuggestions();
        }
        addButtons();
        if (mCard.isAttachedToWindow()) {
            mCard.setAlpha(0f);
            mCard.setTranslationX(dp(24));
            mCard.animate()
                    .alpha(1f)
                    .translationX(0f)
                    .setDuration(280)
                    .setInterpolator(new DecelerateInterpolator(2f));
        }
    }

    private void next() {
        if (mStep + 1 < STEPS) {
            show(mStep + 1);
            return;
        }
        remember();
        dismiss();
    }

    private void addKite() {
        ImageView kite = new ImageView(getContext());
        kite.setImageResource(R.drawable.kite_flying);
        kite.setRotation(8f);
        kite.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        LinearLayout.LayoutParams size = new LinearLayout.LayoutParams(dp(50), dp(80));
        size.bottomMargin = dp(16);
        mCard.addView(kite, size);
    }

    private void addTitle(String words) {
        TextView title = text(words, 36, R.color.kite_home_text);
        title.setTypeface(getContext().getResources().getFont(R.font.kite_display));
        title.setAccessibilityHeading(true);
        mCard.addView(title);
    }

    private void addText(String words) {
        TextView line = text(words, 16, R.color.kite_home_date);
        line.setPadding(0, dp(8), 0, dp(10));
        mCard.addView(line);
    }

    private void addPoint(String name, String words) {
        LinearLayout point = new LinearLayout(getContext());
        point.setOrientation(LinearLayout.VERTICAL);
        point.setPadding(dp(16), dp(12), dp(16), dp(12));
        point.setBackground(rounded(color(R.color.kite_welcome_row), 18));
        TextView title = text(name, 16, R.color.kite_home_text);
        title.setTypeface(letters(600));
        point.addView(title);
        point.addView(text(words, 14, R.color.kite_home_date));
        LinearLayout.LayoutParams place =
                new LinearLayout.LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT);
        place.topMargin = dp(8);
        mCard.addView(point, place);
    }

    private void addEngines() {
        RadioGroup group = new RadioGroup(getContext());
        mCard.addView(
                group,
                new LinearLayout.LayoutParams(
                        LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT));
        TemplateUrlService service =
                TemplateUrlServiceFactory.getForProfile(
                        ProfileManager.getLastUsedRegularProfile());
        service.runWhenLoaded(() -> fillEngines(group, service));
    }

    private void fillEngines(RadioGroup group, TemplateUrlService service) {
        TemplateUrl current = service.getDefaultSearchEngineTemplateUrl();
        List<TemplateUrl> engines = service.getTemplateUrls();
        for (TemplateUrl engine : engines) {
            boolean chosen =
                    current != null && current.getKeyword().equals(engine.getKeyword());
            if (!chosen && (!engine.getIsPrepopulated() || group.getChildCount() >= MOST_ENGINES)) {
                continue;
            }
            RadioButton choice = new RadioButton(getContext());
            choice.setId(View.generateViewId());
            choice.setText(engine.getShortName());
            choice.setTypeface(letters(400));
            choice.setTextSize(TypedValue.COMPLEX_UNIT_SP, 16);
            choice.setTextColor(color(R.color.kite_home_text));
            choice.setButtonTintList(ColorStateList.valueOf(color(R.color.kite_welcome_accent)));
            choice.setMinHeight(dp(52));
            choice.setPadding(dp(10), 0, dp(16), 0);
            choice.setChecked(chosen);
            String keyword = engine.getKeyword();
            choice.setOnClickListener(view -> service.setSearchEngine(keyword));
            group.addView(
                    choice,
                    new RadioGroup.LayoutParams(
                            LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT));
        }
    }

    private void addSuggestions() {
        Switch choice = new Switch(getContext());
        choice.setText(R.string.kite_suggestions);
        choice.setTypeface(letters(400));
        choice.setTextSize(TypedValue.COMPLEX_UNIT_SP, 16);
        choice.setTextColor(color(R.color.kite_home_text));
        choice.setMinHeight(dp(52));
        choice.setPadding(dp(10), 0, 0, 0);
        choice.setThumbTintList(ColorStateList.valueOf(color(R.color.kite_welcome_accent)));
        PrefService settings = UserPrefs.get(ProfileManager.getLastUsedRegularProfile());
        choice.setChecked(settings.getBoolean(Pref.SEARCH_SUGGEST_ENABLED));
        choice.setOnCheckedChangeListener(
                (view, wanted) -> settings.setBoolean(Pref.SEARCH_SUGGEST_ENABLED, wanted));
        LinearLayout.LayoutParams place =
                new LinearLayout.LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT);
        place.topMargin = dp(8);
        mCard.addView(choice, place);
        String words = getContext().getString(R.string.kite_suggestions_note);
        TextView note = text(words, 14, R.color.kite_home_date);
        note.setPadding(dp(10), 0, dp(10), 0);
        mCard.addView(note);
    }

    private void addButtons() {
        LinearLayout row = new LinearLayout(getContext());
        row.setGravity(Gravity.CENTER_VERTICAL);
        TextView progress = text((mStep + 1) + " of " + STEPS, 14, R.color.kite_home_date);
        row.addView(progress, new LinearLayout.LayoutParams(0, LayoutParams.WRAP_CONTENT, 1f));
        if (mStep > 0) row.addView(button("Back", false, () -> show(mStep - 1)));
        row.addView(button(mStep + 1 < STEPS ? "Next" : "Start browsing", true, this::next));
        LinearLayout.LayoutParams place =
                new LinearLayout.LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT);
        place.topMargin = dp(20);
        mCard.addView(row, place);
    }

    private Button button(String words, boolean strong, Runnable action) {
        Button button = new Button(getContext());
        int fill = strong ? color(R.color.kite_welcome_accent) : Color.TRANSPARENT;
        int ink = color(strong ? R.color.kite_welcome_on_accent : R.color.kite_home_text);
        button.setText(words);
        button.setTypeface(letters(600));
        button.setAllCaps(false);
        button.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15);
        button.setTextColor(ink);
        button.setStateListAnimator(null);
        button.setBackground(
                new RippleDrawable(
                        ColorStateList.valueOf((ink & 0x00FFFFFF) | 0x33000000),
                        rounded(fill, 24),
                        rounded(Color.WHITE, 24)));
        button.setMinHeight(dp(48));
        button.setPadding(dp(22), 0, dp(22), 0);
        button.setOnClickListener(view -> action.run());
        return button;
    }

    private TextView text(String words, int size, int colour) {
        TextView view = new TextView(getContext());
        view.setText(words);
        view.setTypeface(letters(400));
        view.setTextSize(TypedValue.COMPLEX_UNIT_SP, size);
        view.setTextColor(color(colour));
        return view;
    }

    private Typeface letters(int weight) {
        return Typeface.create(
                KitePage.letters(getContext()), weight, false);
    }

    private GradientDrawable rounded(int fill, int radius) {
        GradientDrawable shape = new GradientDrawable();
        shape.setColor(fill);
        shape.setCornerRadius(dp(radius));
        return shape;
    }

    private int color(int id) {
        return getContext().getColor(id);
    }

    private int dp(int value) {
        return Math.round(value * getContext().getResources().getDisplayMetrics().density);
    }
}
