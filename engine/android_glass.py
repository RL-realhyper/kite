JAVA = "java/src/org/chromium/chrome/browser"
TOOLBAR_TOP = f"chrome/browser/ui/android/toolbar/{JAVA}/toolbar/top"
STRIP = f"chrome/android/{JAVA}/tabbed_mode/TabbedNavigationBarColorController.java"
PAGE_COLOUR = f"chrome/browser/ui/android/theme/{JAVA}/theme/TopUiThemeColorProvider.java"

OLD_BAR = """    private void drawFloatingBar(Canvas canvas) {
        float visibility = 1f - mUrlExpansionFraction;
        if (isBarAtBottom()) {
"""

BAR = """    @Override
    protected void onAttachedToWindow() {
        super.onAttachedToWindow();
        if (getParent() instanceof ViewGroup frame) frame.setClipChildren(false);
        getViewTreeObserver().addOnPreDrawListener(mHomeColourKeeper);
    }

    @Override
    protected void onDetachedFromWindow() {
        getViewTreeObserver().removeOnPreDrawListener(mHomeColourKeeper);
        removeCallbacks(mHomeCheck);
        super.onDetachedFromWindow();
    }

    private boolean isColourChanging() {
        if (mBrandColorTransitionAnimation == null || !mBrandColorTransitionAnimation.isRunning()) {
            mBrandColorTransitionActive = false;
        }
        return mBrandColorTransitionActive;
    }

    private boolean keepHomeColour() {
        takeHomeColour();
        mHomeChecksLeft = KiteFloatingBar.HOME_CHECKS;
        removeCallbacks(mHomeCheck);
        postDelayed(mHomeCheck, KiteFloatingBar.HOME_CHECK_DELAY_MS);
        return true;
    }

    private void checkHomeColour() {
        if (mIsGone) return;
        takeHomeColour();
        if (--mHomeChecksLeft > 0) {
            postDelayed(mHomeCheck, KiteFloatingBar.HOME_CHECK_DELAY_MS);
        }
    }

    private void takeHomeColour() {
        boolean isChanging = isColourChanging();
        if (mToolbarBackground.getColor() != mToolbarBackgroundColorForNtp
                && (mVisualState == VisualState.NEW_TAB_SEARCH_ENGINE_NO_LOGO
                        || mVisualState == VisualState.NORMAL)
                && mTabSwitcherState == STATIC_TAB
                && !urlHasFocus()
                && !mUrlFocusChangeInProgress
                && !isChanging
                && isLocationBarShownInGeneralNtp()) {
            updateToolbarBackground(mToolbarBackgroundColorForNtp);
        }
    }

    private boolean isOverPage() {
        return !mIsGone
                && isBarAtBottom()
                && isFloatingBarShown()
                && KiteFloatingBar.isPage(getToolbarDataProvider().getTab());
    }

    private String shieldText() {
        View badge = findViewById(R.id.kite_shield_badge);
        return badge instanceof TextView text && text.getVisibility() == VISIBLE
                ? text.getText().toString()
                : "";
    }

    private boolean isGlassInPictureSame() {
        return mIsPictureGlass == isOverPage() && mShieldInPicture.equals(shieldText());
    }

    private boolean isPictureOld() {
        return mUrlExpansionFraction > 0f
                || urlHasFocus()
                || mUrlFocusChangeInProgress
                || SystemClock.uptimeMillis() - mPictureTime < KiteFloatingBar.PICTURE_DELAY_MS
                || !isGlassInPictureSame()
                || PhoneCaptureStateToken.getAnyDifference(
                                mPhoneCaptureStateToken, generateToolbarSnapshotState())
                        != ToolbarSnapshotDifference.NONE;
    }

    private void rememberPicture() {
        mPictureTime = SystemClock.uptimeMillis();
        mIsPictureGlass = isOverPage();
        mShieldInPicture = shieldText();
        if (mIsPictureGlass) postDelayed(this::invalidate, KiteFloatingBar.PICTURE_DELAY_MS + 10);
        mRedrawsLeft = KiteFloatingBar.REDRAWS;
        removeCallbacks(mRedrawLayer);
        postDelayed(mRedrawLayer, KiteFloatingBar.REDRAW_DELAY_MS);
    }

    private void redrawLayer() {
        if (mIsGone || mLayoutUpdater == null) return;
        mLayoutUpdater.run();
        if (--mRedrawsLeft > 0) postDelayed(mRedrawLayer, KiteFloatingBar.REDRAW_DELAY_MS);
    }

    private float coverOverGlass() {
        long now = SystemClock.uptimeMillis();
        if (mTabSwitcherState != STATIC_TAB || isPictureOld()) {
            mClearSince = 0;
            return 1f;
        }
        if (mClearSince == 0) mClearSince = now;
        float cover = 1f - (now - mClearSince) / (float) KiteFloatingBar.COVER_FADE_MS;
        if (cover > 0f) postInvalidateOnAnimation();
        return Math.max(0f, cover);
    }

    private void drawOverPage(Canvas canvas) {
        int bar = mToolbarBackground.getColor();
        if (mTextureCaptureMode) {
            mFloatingBar.drawOnGlass(canvas, getWidth(), getHeight(), bar);
            mFloatingBar.drawAddress(canvas, mLocationBarBackgroundBounds, bar, 1f);
            return;
        }
        float typing = mUrlExpansionFraction;
        mIsGlassClear = false;
        float cover = Math.min(1f, 4f * (1f - typing)) * coverOverGlass();
        mIsGlassClear = cover == 0f && typing == 0f;
        mFloatingBar.drawStrip(canvas, getWidth(), getHeight(), bar, typing);
        mFloatingBar.drawCover(canvas, getWidth(), getHeight(), bar, cover);
        if (typing == 0f) {
            mFloatingBar.drawAddress(canvas, mLocationBarBackgroundBounds, bar, cover);
        }
    }

    @Override
    public void onDescendantInvalidated(View child, View target) {
        super.onDescendantInvalidated(child, target);
        if (!mIsGlassClear || mIsPictureCheckWaiting) return;
        mIsPictureCheckWaiting = true;
        postOnAnimation(this::checkPicture);
    }

    private void checkPicture() {
        mIsPictureCheckWaiting = false;
        if (mIsGlassClear && isOverPage() && isPictureOld()) invalidate();
    }

    private void stopGlass() {
        mIsGone = true;
        mIsGlassClear = false;
    }

    private void drawFloatingBar(Canvas canvas) {
        if (isOverPage()) {
            drawOverPage(canvas);
            return;
        }
        float visibility = 1f - mUrlExpansionFraction;
        if (isBarAtBottom()) {
"""

OLD_PICTURE = """            drawFloatingBar(canvas);
            if (!ChromeFeatureList.sToolbarPhoneAnimationRefactor.isEnabled()) {
"""
PICTURE = """            drawFloatingBar(canvas);
            if (!isOverPage() && !ChromeFeatureList.sToolbarPhoneAnimationRefactor.isEnabled()) {
"""

FIRST_CHECK = """        super.onDescendantInvalidated(child, target);
        if (mIsGlassClear && isPictureOld()) invalidate();
    }
"""
CHECK_ONCE = BAR[BAR.index("        super.onDescendantInvalidated") : BAR.index("    private void drawFloatingBar(Canvas canvas) {")]
FIRST_OVER_PAGE = "    private boolean isOverPage() {\n        return isBarAtBottom()\n"
OVER_PAGE = "    private boolean isOverPage() {\n        return !mIsGone\n                && isBarAtBottom()\n"
GLASS_FIELDS = """    private boolean mIsGlassClear;
    private boolean mIsPictureGlass;
"""
MORE_GLASS_FIELDS = """    private boolean mIsGone;
    private boolean mIsGlassClear;
    private boolean mIsPictureCheckWaiting;
    private boolean mIsPictureGlass;
"""
NO_BLUR = "    toolbar_background_layer_->SetBackdropFilters({});\n  }\n\n"
ADDRESS_LAYER = "  bool url_bar_visible = resource->location_bar_content_rect().width() != 0;\n"
NO_ADDRESS_UNDER_GLASS = """  bool url_bar_visible =
      !is_glass && resource->location_bar_content_rect().width() != 0;
"""

OLD_TIMES = "    private long mPictureTime;\n    private long mClearSince;\n"
KEPT_TIMES = """    private long mPictureTime;
    private int mRedrawsLeft;
    private final Runnable mRedrawLayer = this::redrawLayer;
    private int mHomeChecksLeft;
    private final Runnable mHomeCheck = this::checkHomeColour;
    private long mClearSince;
"""
KEEPER = "        getViewTreeObserver().addOnPreDrawListener(mHomeColourKeeper);\n"
ATTACHED = "        super.onAttachedToWindow();\n"
UNKEEPER = "        getViewTreeObserver().removeOnPreDrawListener(mHomeColourKeeper);\n"
DETACHED = "        super.onDetachedFromWindow();\n"
STOP_CHECK = "        removeCallbacks(mHomeCheck);\n"
FREE_FRAME = "        if (getParent() instanceof ViewGroup frame) frame.setClipChildren(false);\n"
COLOUR_KEEPER = BAR[BAR.index("    private boolean isColourChanging() {") : BAR.index("    private boolean isOverPage() {")]
OLD_COLOUR_KEEPER = """    private boolean keepHomeColour() {
        if (mToolbarBackground.getColor() != mToolbarBackgroundColorForNtp
                && mVisualState == VisualState.NEW_TAB_SEARCH_ENGINE_NO_LOGO
                && mTabSwitcherState == STATIC_TAB
                && !urlHasFocus()
                && !mUrlFocusChangeInProgress
                && !mBrandColorTransitionActive
                && isLocationBarShownInGeneralNtp()) {
            updateToolbarBackground(mToolbarBackgroundColorForNtp);
        }
        return true;
    }

"""
PICTURE_TAKEN = BAR[BAR.index("        if (mIsPictureGlass) postDelayed(") : BAR.index("        mRedrawsLeft = ")]
REDRAW_LAYER = BAR[BAR.index("        mRedrawsLeft = ") : BAR.index("    private float coverOverGlass() {")]
WHOLE_BAR = "            mFloatingBar.drawAroundEverything(\n"
LINE_ABOVE = """            if (getToolbarHairline() != null) {
                mFloatingBar.drawLineAbove(
                        canvas,
                        getWidth(),
                        getToolbarHairline().getHeight(),
                        mToolbarBackground.getColor());
            }
"""

UPGRADES = {
    f"{TOOLBAR_TOP}/ToolbarPhone.java": [
        (OLD_TIMES, KEPT_TIMES),
        (
            "                && !isInTabSwitcherMode()\n                && !isLocationBarShownInNtp()\n",
            "                && mTabSwitcherState != TAB_SWITCHER\n                && !isLocationBarShownInNtp()\n",
        ),
        (
            "        long now = SystemClock.uptimeMillis();\n        if (isPictureOld()) {\n",
            "        long now = SystemClock.uptimeMillis();\n        if (mTabSwitcherState != STATIC_TAB || isPictureOld()) {\n",
        ),
        (OLD_COLOUR_KEEPER, COLOUR_KEEPER),
        (ATTACHED + KEEPER, ATTACHED + FREE_FRAME + KEEPER),
        (UNKEEPER + DETACHED, UNKEEPER + STOP_CHECK + DETACHED),
        (PICTURE_TAKEN + "    }\n\n", PICTURE_TAKEN + REDRAW_LAYER),
        ("        if (isBarAtBottom()) {\n" + WHOLE_BAR, "        if (isBarAtBottom()) {\n" + LINE_ABOVE + WHOLE_BAR),
        (OLD_BAR, BAR),
        (OLD_PICTURE, PICTURE),
        (FIRST_CHECK + "\n", CHECK_ONCE),
        (FIRST_OVER_PAGE, OVER_PAGE),
        ("    protected boolean mForceDrawLocationBarBackground;\n" + GLASS_FIELDS, "    protected boolean mForceDrawLocationBarBackground;\n" + MORE_GLASS_FIELDS),
    ],
    "chrome/browser/android/compositor/layer/toolbar_layer.cc": [
        (NO_BLUR + ADDRESS_LAYER, NO_BLUR + NO_ADDRESS_UNDER_GLASS),
    ],
}

TOOLBAR = "chrome/browser/ui/android/toolbar"
DRAWINGS = ("kite_side_private.xml", "kite_side_tabs.xml", "kite_sidebar.xml", "kite_split.xml")
TOOLBAR_PICTURES = [
    "drawable-xxhdpi/kite_dots.png",
    "drawable-xxxhdpi/kite_dots.png",
    *(f"drawable/{name}" for name in DRAWINGS),
]
OMNIBOX = "chrome/browser/ui/android/omnibox/java"
HOME = f"chrome/android/{JAVA}"

SITE_NAME = """    private static String siteName(GURL address, String shown) {
        if (!UrlUtilities.isHttpOrHttps(address)) return shown;
        String site = shown.replaceFirst("^https?://", "").replaceFirst("^www\\\\.", "");
        int end = 0;
        while (end < site.length() && "/?#".indexOf(site.charAt(end)) < 0) end++;
        return end == 0 ? shown : site.substring(0, end);
    }

"""

PAGE_UNDER_BAR = """  gfx::Vector2dF bounds_delta(0.f, delta_from_top_controls);
  float height_under_bottom_controls = 0.f;
#if BUILDFLAG(IS_ANDROID)
  if (min_page_scale_factor() > 0.f) {
    height_under_bottom_controls =
        bottom_content_offset / min_page_scale_factor();
  }
#endif
  if (property_trees->inner_viewport_container_bounds_delta() == bounds_delta) {
    auto* page_clip = OuterViewportClipNode();
    const float page_height =
        outer_viewport_scroll_node->container_bounds.height() +
        property_trees->outer_viewport_container_bounds_delta().y() +
        height_under_bottom_controls;
    if (height_under_bottom_controls > 0.f && page_clip &&
        page_clip->clip.height() != page_height) {
      page_clip->clip.set_height(page_height);
      ClipTree& clip_tree = property_trees->clip_tree_mutable();
      ClipNode* node = page_clip;
      while (clip_tree.HasParent(*node)) {
        ClipNode& parent = clip_tree.MutableParent(*node);
        if (parent.id == kRootPropertyNodeId) {
          break;
        }
        parent.clip.Union(page_clip->clip);
        node = &parent;
      }
      clip_tree.set_needs_update(true);
      property_trees->set_full_tree_damaged(true);
      set_needs_update_draw_properties();
    }
    return;
  }
"""

GLASS_LAYER = """  const bool is_glass = SkColorGetA(toolbar_background_color) < SK_AlphaOPAQUE;
  if (is_glass) {
    const gfx::Rect bar = resource->toolbar_rect();
    const float unit = bar.height() / kGlassBarHeight;
    const int side = base::ClampRound(unit * kGlassSide);
    const int edge = base::ClampRound(unit * kGlassEdge);
    const gfx::Size size(bar.width() - 2 * side, bar.height() - 2 * edge);
    toolbar_background_layer_->SetPosition(
        gfx::PointF(bar.x() + side, bar.y() + edge));
    toolbar_background_layer_->SetBounds(size);
    toolbar_background_layer_->SetRoundedCorner(
        gfx::RoundedCornersF(size.height() / 2.f));
    toolbar_background_layer_->SetBackdropFilters(
        {cc::slim::Filter::CreateBlur(unit * kGlassBlur, SkTileMode::kMirror),
         cc::slim::Filter::CreateSaturation(kGlassSaturation)});
  } else {
    toolbar_background_layer_->SetRoundedCorner(gfx::RoundedCornersF());
    toolbar_background_layer_->SetBackdropFilters({});
  }

"""

EDITS = {
    "cc/trees/layer_tree_host_impl.cc": [
        (
            "  browser_controls_offset_manager_->UpdateBrowserControlsState(\n"
            "      constraints, current, animate, offset_tag_modifications);\n}\n",
            "  browser_controls_offset_manager_->UpdateBrowserControlsState(\n"
            "      constraints, current, animate, offset_tag_modifications);\n"
            "#if BUILDFLAG(IS_ANDROID)\n"
            "  if (offset_tag_modifications.has_value()) {\n"
            "    SetFullViewportDamage();\n"
            "    SetNeedsRedraw(/*animation_only=*/false, /*skip_if_inside_draw=*/false);\n"
            "  }\n"
            "#endif\n}\n",
        ),
    ],
    "cc/trees/layer_tree_impl.cc": [
        (
            "  gfx::Vector2dF bounds_delta(0.f, delta_from_top_controls);\n"
            "  if (property_trees->inner_viewport_container_bounds_delta() == bounds_delta) {\n"
            "    return;\n  }\n",
            PAGE_UNDER_BAR,
        ),
        (
            "        OuterViewportScrollNode()->container_bounds.height() +\n"
            "        scaled_bounds_delta.y();\n",
            "        OuterViewportScrollNode()->container_bounds.height() +\n"
            "        scaled_bounds_delta.y() + height_under_bottom_controls;\n",
        ),
    ],
    "cc/slim/layer.h": [
        (
            "  void SetFilters(std::vector<Filter> filters);\n",
            "  void SetFilters(std::vector<Filter> filters);\n"
            "  void SetBackdropFilters(std::vector<Filter> filters);\n",
        ),
        (
            "  cc::FilterOperations GetFilters() const;\n",
            "  cc::FilterOperations GetFilters() const;\n"
            "  bool HasBackdropFilters() const { return !backdrop_filters_.empty(); }\n"
            "  cc::FilterOperations GetBackdropFilters() const;\n",
        ),
        (
            "  std::vector<Filter> filters_;\n",
            "  std::vector<Filter> filters_;\n  std::vector<Filter> backdrop_filters_;\n",
        ),
    ],
    "cc/slim/layer.cc": [
        (
            "bool Layer::HasDrawableContent() const {\n",
            "void Layer::SetBackdropFilters(std::vector<Filter> filters) {\n"
            "  if (backdrop_filters_ == filters) {\n    return;\n  }\n"
            "  backdrop_filters_ = std::move(filters);\n"
            "  NotifySubtreeChanged();\n}\n\n"
            "bool Layer::HasDrawableContent() const {\n",
        ),
        (
            "  return !filters_.empty();\n",
            "  return !filters_.empty() || !backdrop_filters_.empty();\n",
        ),
        (
            "int Layer::GetNumDrawingLayersInSubtree() const {\n",
            "cc::FilterOperations Layer::GetBackdropFilters() const {\n"
            "  return ToCcFilters(backdrop_filters_);\n}\n\n"
            "int Layer::GetNumDrawingLayersInSubtree() const {\n",
        ),
    ],
    "cc/slim/layer_tree_impl.cc": [
        (
            "               /*pass_backdrop_filters=*/cc::FilterOperations(),\n",
            "               /*pass_backdrop_filters=*/layer.GetBackdropFilters(),\n",
        ),
        (
            "               /*pass_backdrop_filter_bounds=*/std::nullopt);\n",
            "               /*pass_backdrop_filter_bounds=*/backdrop_filter_bounds);\n",
        ),
        (
            "  auto* quad =\n"
            "      parent_pass.CreateAndAppendDrawQuad<viz::CompositorRenderPassDrawQuad>();\n",
            "  std::optional<SkPath> backdrop_filter_bounds;\n"
            "  if (layer.HasBackdropFilters() && !layer.corner_radii().IsEmpty()) {\n"
            "    const float radius = layer.corner_radii().upper_left();\n"
            "    backdrop_filter_bounds = SkPath::RRect(\n"
            "        SkRect::MakeWH(layer.bounds().width(), layer.bounds().height()),\n"
            "        radius, radius);\n  }\n\n"
            "  auto* quad =\n"
            "      parent_pass.CreateAndAppendDrawQuad<viz::CompositorRenderPassDrawQuad>();\n",
        ),
        (
            '#include "third_party/skia/include/core/SkColor.h"\n',
            '#include "third_party/skia/include/core/SkColor.h"\n'
            '#include "third_party/skia/include/core/SkPath.h"\n',
        ),
    ],
    "chrome/browser/android/compositor/layer/toolbar_layer.cc": [
        (
            '#include "base/feature_list.h"\n',
            '#include "base/feature_list.h"\n#include "base/numerics/safe_conversions.h"\n',
        ),
        (
            '#include "cc/slim/layer.h"\n',
            '#include "cc/slim/filter.h"\n#include "cc/slim/layer.h"\n',
        ),
        (
            '#include "third_party/skia/include/core/SkColor.h"\n',
            '#include "third_party/skia/include/core/SkColor.h"\n'
            '#include "third_party/skia/include/core/SkTileMode.h"\n',
        ),
        (
            "const float kInvalidContentOffset = -10001.f;\n",
            "const float kInvalidContentOffset = -10001.f;\n"
            "constexpr float kGlassBarHeight = 68.f;\n"
            "constexpr float kGlassSide = 10.f;\n"
            "constexpr float kGlassEdge = 3.f;\n"
            "constexpr float kGlassBlur = 22.f;\n"
            "constexpr float kGlassSaturation = 1.6f;\n",
        ),
        (ADDRESS_LAYER, GLASS_LAYER + NO_ADDRESS_UNDER_GLASS),
    ],
    f"{TOOLBAR_TOP}/TopToolbarOverlayMediator.java": [
        (
            "                        if (shouldUpdateOffsets) {\n"
            "                            applyContentOffsetToModel(\n",
            "                        if (shouldUpdateOffsets\n"
            "                                && getControlsPosition() == ControlsPosition.BOTTOM) {\n"
            "                            updateContentOffset();\n"
            "                        } else if (shouldUpdateOffsets) {\n"
            "                            applyContentOffsetToModel(\n",
        ),
        (
            "    private void updateVisibility() {\n",
            "    private boolean isBarOverHomePage(@Nullable Tab tab) {\n"
            "        return tab != null\n"
            "                && tab.isNativePage()\n"
            "                && !mIsVisibilityManuallyControlled\n"
            "                && !isTablet()\n"
            "                && getControlsPosition() == ControlsPosition.BOTTOM;\n    }\n\n"
            "    private void updateVisibility() {\n",
        ),
        (
            "        if (mSuppressToolbarSceneLayerSupplier.get()\n",
            "        if (mSuppressToolbarSceneLayerSupplier.get()\n"
            "                || isBarOverHomePage(tab)\n",
        ),
        (
            "        return mToolbarThemeColorProvider.getToolbarBackgroundColor(tab);\n",
            "        @ColorInt int bar = mToolbarThemeColorProvider.getToolbarBackgroundColor(tab);\n"
            "        return isGlassOver(tab) ? KiteFloatingBar.glassOverPage(bar) : bar;\n",
        ),
        (
            "    private @ColorInt int getUrlBarBackgroundColor(Tab tab, @ColorInt int backgroundColor) {\n",
            "    private @ColorInt int getUrlBarBackgroundColor(Tab tab, @ColorInt int backgroundColor) {\n"
            "        if (isGlassOver(tab)) return android.graphics.Color.TRANSPARENT;\n",
        ),
        (
            "    /** Update the state of the composited progress bar. */\n",
            "    private boolean isGlassOver(Tab tab) {\n"
            "        return !isTablet()\n"
            "                && getControlsPosition() == ControlsPosition.BOTTOM\n"
            "                && KiteFloatingBar.isPage(tab);\n    }\n\n"
            "    /** Update the state of the composited progress bar. */\n",
        ),
    ],
    PAGE_COLOUR: [
        (
            "        return isThemingAllowed(tab)\n                && themeColor != TabState.UNSPECIFIED_THEME_COLOR\n",
            "        return isThemingAllowed(tab)\n"
            "                && mActivityThemeColorSupplier.get() != TabState.UNSPECIFIED_THEME_COLOR\n"
            "                && themeColor != TabState.UNSPECIFIED_THEME_COLOR\n",
        ),
    ],
    f"{TOOLBAR_TOP}/ToolbarPhone.java": [
        (
            "import android.widget.ImageView;\n",
            "import android.widget.ImageView;\nimport android.widget.TextView;\n",
        ),
        (
            "    protected boolean mForceDrawLocationBarBackground;\n",
            "    protected boolean mForceDrawLocationBarBackground;\n"
            + MORE_GLASS_FIELDS
            + "    private final android.view.ViewTreeObserver.OnPreDrawListener mHomeColourKeeper =\n"
            "            this::keepHomeColour;\n"
            "    private String mShieldInPicture = \"\";\n"
            + KEPT_TIMES,
        ),
        (
            "            if (!ChromeFeatureList.sToolbarPhoneAnimationRefactor.isEnabled()) {\n"
            "                mToolbarBackground.draw(canvas);\n",
            "            if (!ChromeFeatureList.sToolbarPhoneAnimationRefactor.isEnabled()\n"
            "                    && !isOverPage()) {\n"
            "                mToolbarBackground.draw(canvas);\n",
        ),
        (
            "            if (shouldDrawLocationBarBackground()) {\n",
            "            if (shouldDrawLocationBarBackground()\n"
            "                    && (mUrlExpansionFraction > 0f || !isOverPage())) {\n",
        ),
        (
            "                            mPhoneCaptureStateToken, newSnapshotState);\n"
            "            if (snapshotDifference == ToolbarSnapshotDifference.NONE) {\n",
            "                            mPhoneCaptureStateToken, newSnapshotState);\n"
            "            if (snapshotDifference == ToolbarSnapshotDifference.NONE\n"
            "                    && !isGlassInPictureSame()) {\n"
            "                snapshotDifference = ToolbarSnapshotDifference.URL_TEXT;\n"
            "            }\n"
            "            if (snapshotDifference == ToolbarSnapshotDifference.NONE) {\n",
        ),
        (
            "        getToolbarDataProvider().removeToolbarDataProviderObserver(this);\n",
            "        stopGlass();\n"
            "        getToolbarDataProvider().removeToolbarDataProviderObserver(this);\n",
        ),
        (
            "            mPhoneCaptureStateToken = generateToolbarSnapshotState();\n        }\n",
            "            mPhoneCaptureStateToken = generateToolbarSnapshotState();\n"
            "            rememberPicture();\n        }\n",
        ),
        (
            "            if (!hideHairlineForIncognitoNtp()\n",
            "            if (!isBarAtBottom()\n                    && !hideHairlineForIncognitoNtp()\n",
        ),
    ],
    f"{TOOLBAR}/BUILD.gn": [
        (
            '    "java/res/drawable-xxhdpi/modern_location_bar.9.png",\n',
            '    "java/res/drawable-xxhdpi/kite_dots.png",\n'
            '    "java/res/drawable-xxhdpi/modern_location_bar.9.png",\n',
        ),
        (
            '    "java/res/drawable-xxxhdpi/incognito_small.png",\n',
            '    "java/res/drawable-xxxhdpi/incognito_small.png",\n'
            '    "java/res/drawable-xxxhdpi/kite_dots.png",\n',
        ),
        (
            '    "java/res/drawable/ic_widgets.xml",\n',
            '    "java/res/drawable/ic_widgets.xml",\n' + "".join(f'    "java/res/drawable/{name}",\n' for name in DRAWINGS),
        ),
    ],
    f"{TOOLBAR}/java/res/layout/menu_button.xml": [
        ("@drawable/ic_more_vert_24dp", "@drawable/kite_dots"),
    ],
    f"{TOOLBAR}/java/res/values/styles.xml": [
        (
            '        <item name="android:layout_width">@dimen/toolbar_button_width</item>\n'
            '        <item name="android:layout_height">56dp</item>\n',
            '        <item name="android:layout_width">@dimen/toolbar_button_width</item>\n'
            '        <item name="android:layout_height">68dp</item>\n',
        ),
    ],
    f"{TOOLBAR}/{JAVA}/toolbar/adaptive/AdaptiveToolbarPrefs.java": [
        (
            "readBoolean(ADAPTIVE_TOOLBAR_CUSTOMIZATION_ENABLED, true)",
            "readBoolean(ADAPTIVE_TOOLBAR_CUSTOMIZATION_ENABLED, false)",
        ),
    ],
    f"{TOOLBAR}/{JAVA}/toolbar/LocationBarModel.java": [
        (
            "        return SecurityStatusIcon.getSecurityIconContentDescriptionResourceId(getSecurityLevel());\n",
            "        Tab page = getTab();\n"
            "        if (page != null && UrlConstants.CHROME_SCHEME.equals(page.getUrl().getScheme())) {\n"
            "            return SecurityStatusIcon.getSecurityIconContentDescriptionResourceId(\n"
            "                    ConnectionSecurityLevel.SECURE);\n        }\n"
            "        return SecurityStatusIcon.getSecurityIconContentDescriptionResourceId(getSecurityLevel());\n",
        ),
        (
            "            if (mTab.isFrozen()) return buildUrlBarData(gurl, isOfflinePage, formattedUrl);\n",
            "            if (mTab.isFrozen()) {\n"
            "                return buildUrlBarData(\n"
            "                        gurl, isOfflinePage, siteName(gurl, formattedUrl), formattedUrl);\n"
            "            }\n",
        ),
        (
            "            String urlForDisplay = getUrlForDisplay();\n",
            "            String urlForDisplay = siteName(gurl, getUrlForDisplay());\n",
        ),
        (
            "    private UrlBarData buildUrlBarData(GURL url, boolean isOfflinePage) {\n",
            SITE_NAME + "    private UrlBarData buildUrlBarData(GURL url, boolean isOfflinePage) {\n",
        ),
    ],
    "components/omnibox/browser/android/java/src/org/chromium/components/omnibox/SecurityStatusIcon.java": [
        (
            "                return useLockIconForSecureState\n"
            "                        ? R.drawable.omnibox_https_valid_lock\n"
            "                        : R.drawable.omnibox_https_valid_page_info;\n",
            "                return R.drawable.omnibox_https_valid_lock;\n",
        ),
    ],
    f"{OMNIBOX}/src/org/chromium/chrome/browser/omnibox/HintTextUpdater.java": [
        (
            "    private String getOmniboxHintText() {\n",
            "    private String getOmniboxHintText() {\n"
            '        if ("en".equals(java.util.Locale.getDefault().getLanguage())) {\n'
            '            return "Search or type a site";\n        }\n',
        ),
    ],
    f"{OMNIBOX}/res/values/dimens.xml": [
        ('<dimen name="location_bar_height">56dp<', '<dimen name="location_bar_height">68dp<'),
        ('<dimen name="location_bar_url_centering_edge_space">48dp<', '<dimen name="location_bar_url_centering_edge_space">4dp<'),
        ('<dimen name="toolbar_button_height">56dp<', '<dimen name="toolbar_button_height">68dp<'),
        ('<dimen name="location_bar_vertical_margin">8dp<', '<dimen name="location_bar_vertical_margin">10dp<'),
        (
            '<dimen name="toolbar_height_no_shadow">\n        @dimen/default_action_bar_height\n',
            '<dimen name="toolbar_height_no_shadow">\n        68dp\n',
        ),
    ],
    "chrome/android/java/res/values/dimens.xml": [
        ('"control_container_height">@dimen/default_action_bar_height<', '"control_container_height">68dp<'),
        ('"custom_tabs_control_container_height">@dimen/default_action_bar_height<', '"custom_tabs_control_container_height">68dp<'),
    ],
    "components/browser_ui/widget/android/java/res/values/dimens.xml": [
        ('<dimen name="modern_toolbar_background_size">40dp<', '<dimen name="modern_toolbar_background_size">48dp<'),
    ],
    f"{HOME}/ChromeBaseAppCompatActivity.java": [
        (
            "        if (Build.VERSION.SDK_INT >= VERSION_CODES.TIRAMISU) {\n"
            "            applySingleThemeOverlay(R.style.ThemeOverlay_BrowserUI_DefaultFontFamilyThemeOverlay);\n"
            "        }\n\n",
            "",
        ),
    ],
    f"{HOME}/suggestions/tile/TileRenderer.java": [
        (
            "        String title = res.getString(R.string.most_visited_add_new);\n",
            "        boolean isEnglish = \"en\".equals(java.util.Locale.getDefault().getLanguage());\n"
            "        String title = isEnglish ? \"Add\" : res.getString(R.string.most_visited_add_new);\n",
        ),
    ],
    STRIP: [
        (
            "import org.chromium.components.browser_ui.styles.SemanticColorUtils;\n",
            "import org.chromium.components.browser_ui.styles.ChromeColors;\n"
            "import org.chromium.components.browser_ui.styles.SemanticColorUtils;\n",
        ),
        (
            "                applyCurrentScrimToColor(getNavigationBarColor(mForceDarkNavigationBarColor));\n",
            "                clearOverPage(getNavigationBarColor(mForceDarkNavigationBarColor));\n",
        ),
        (
            "                applyCurrentScrimToColor(\n                        getNavigationBarDividerColor(\n",
            "                clearOverPage(\n                        getNavigationBarDividerColor(\n",
        ),
        (
            "                && !disableAnimation\n                && (!jankImprovement ||",
            "                && !disableAnimation\n"
            "                && newNavigationBarColor >>> 24 == 0xFF\n"
            "                && currentNavigationBarColor >>> 24 == 0xFF\n"
            "                && (!jankImprovement ||",
        ),
        (
            "    private @ColorInt int applyCurrentScrimToColor(@ColorInt int color) {\n",
            """    private boolean isGlassBarOverPage() {
        EdgeToEdgeController edgeToEdge = mEdgeToEdgeControllerSupplier.get();
        return !mOverviewMode
                && isBottomChinEnabled()
                && edgeToEdge != null
                && edgeToEdge.isDrawingToEdge()
                && mActiveTab != null
                && !mActiveTab.isNativePage()
                && useBottomAttachedUiColor()
                && mBottomAttachedUiColor
                        == ChromeColors.getDefaultThemeColor(mContext, mActiveTab.isIncognito());
    }

    private @ColorInt int clearOverPage(@ColorInt int color) {
        if (!isGlassBarOverPage()) return applyCurrentScrimToColor(color);
        return mCurrentScrimColor >>> 24 == 0 ? color & 0x00FFFFFF : mCurrentScrimColor;
    }

    private @ColorInt int applyCurrentScrimToColor(@ColorInt int color) {
""",
        ),
    ],
}
