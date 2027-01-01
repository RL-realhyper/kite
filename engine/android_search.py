OMNIBOX = "chrome/browser/ui/android/omnibox/java/src/org/chromium/chrome/browser/omnibox"
RECENT = "components/omnibox/browser/most_visited_sites_provider"
HUB = "chrome/browser/hub/internal/android/java/src/org/chromium/chrome/browser/hub"
TAB_UI = "chrome/android/features/tab_ui/java/src/org/chromium/chrome/browser/tasks/tab_management"

JAVA = {"KiteGlide.java": HUB}

FILES = {}

UPGRADES = {}

RECENT_PAGES = """void MostVisitedSitesProvider::RequestRecentPages(
    const AutocompleteInput& input) {
  history::HistoryService* const history = client_->GetHistoryService();
  if (!history || !input.IsZeroSuggest() || client_->IsOffTheRecord() ||
      input.omit_asynchronous_matches()) {
    return;
  }
  done_ = false;
  history::QueryOptions options;
  options.max_count = kRecentPagesToRead;
  options.duplicate_policy = history::QueryOptions::REMOVE_ALL_DUPLICATES;
  history->QueryHistory(
      std::u16string(), options,
      base::BindOnce(&MostVisitedSitesProvider::OnRecentPages,
                     request_weak_ptr_factory_.GetWeakPtr(), input),
      &cancelable_task_tracker_);
}

void MostVisitedSitesProvider::OnRecentPages(AutocompleteInput input,
                                             history::QueryResults pages) {
  done_ = true;
  TemplateURLService* const engines = client_->GetTemplateURLService();
  absl::flat_hash_set<std::u16string> titles;
  int relevance = omnibox::kMostVisitedTilesZeroSuggestHighRelevance;
  for (size_t i = 0;
       i < pages.size() && matches_.size() < kRecentPagesToShow; ++i) {
    const history::URLResult& page = pages[i];
    if (!page.url().SchemeIsHTTPOrHTTPS() || page.title().empty() ||
        page.url() == input.current_url() ||
        (engines && engines->IsSearchResultsPageFromDefaultSearchProvider(
                        page.url())) ||
        !titles.insert(page.title()).second) {
      continue;
    }
    AutocompleteMatch match =
        BuildMatch(this, client_, page.title(), page.url(), relevance--,
                   omnibox::AutocompleteMatchType::kHistoryUrl);
    match.suggestion_group_id = omnibox::GROUP_PERSONALIZED_ZERO_SUGGEST;
    matches_.push_back(std::move(match));
  }
  NotifyListeners(!matches_.empty());
}

"""

ASKS = "  Stop(AutocompleteStopReason::kClobbered);\n  if (!AllowMostVisitedSitesSuggestions(client_, input)) {\n"
ASKS_FOR_RECENT = """  Stop(AutocompleteStopReason::kClobbered);
  if (BUILDFLAG(IS_ANDROID)) {
    RequestRecentPages(input);
    return;
  }
  if (!AllowMostVisitedSitesSuggestions(client_, input)) {
"""
STOPS = "void MostVisitedSitesProvider::Stop(AutocompleteStopReason stop_reason) {\n"
BLOCKS = "  } else {\n    BlockURL(match.destination_url);\n  }\n"
FORGETS = """  } else if (BUILDFLAG(IS_ANDROID) && client_->GetHistoryService()) {
    client_->GetHistoryService()->DeleteURLs({match.destination_url});
  } else {
    BlockURL(match.destination_url);
  }
"""

ROW_END = "        setRemoveOrRefineAction(model, input, suggestion, position);\n    }\n"
KITE_ROW_END = """        if (input.getPageClassification() == PageClassification.ANDROID_TAB_SEARCH_OVERLAY) {
            setRemoveOrRefineAction(model, input, suggestion, position);
            return;
        }
        boolean isRecent = suggestion.getType() == OmniboxSuggestionType.HISTORY_URL;
        model.set(
                BaseSuggestionViewProperties.END_ICON, isRecent ? quietClock() : null);
    }

    private OmniboxDrawableState quietClock() {
        Drawable clock =
                mUiContext.resourceProvider.getDrawable(R.drawable.ic_history_24dp).mutate();
        clock.setTint(mUiContext.resourceProvider.getSuggestionUrlTextColor());
        return new OmniboxDrawableState(
                clock, /* useRoundedCorners= */ false, IconSize.SMALL, /* allowTint= */ false);
    }

    private String nameOfSearch() {
        Tab tab = mUiContext.activityTabSupplier.get();
        if (tab == null) return "";
        TemplateUrl engine =
                TemplateUrlServiceFactory.getForProfile(tab.getProfile())
                        .getDefaultSearchEngineTemplateUrl();
        if (engine == null) return "";
        boolean isEnglish = "en".equals(Locale.getDefault().getLanguage());
        return isEnglish ? engine.getShortName() + " search" : engine.getShortName();
    }
"""
DESCRIBED = "            textLine2 = getSuggestionDescription(suggestion);\n"
NAMES_ENGINE = """            textLine2 = getSuggestionDescription(suggestion);
            if (TextUtils.isEmpty(textLine2)
                    && position == 0
                    && suggestion.getType() == OmniboxSuggestionType.SEARCH_WHAT_YOU_TYPED) {
                String search = nameOfSearch();
                textLine2 = search.isEmpty() ? null : new SuggestionSpannable(search);
            }
"""

LAID_OUT = """                scrollToPositionWithOffset(0, 0);
            }
            super.onLayoutChildren(recycler, state);
        }
"""
LAID_OUT_NEAR_BAR = """                scrollToPositionWithOffset(0, 0);
            }
            super.onLayoutChildren(recycler, state);
            if (mIsNearBar && !state.isPreLayout()) sinkToBar();
        }

        private void sinkToBar() {
            int shown = getChildCount();
            if (shown == 0 || shown < getItemCount()) return;
            int end = getDecoratedBottom(assumeNonNull(getChildAt(shown - 1)));
            int free = getHeight() - getPaddingBottom() - end;
            if (free > 0) offsetChildrenVertical(free);
        }
"""

SIDE_ICONS = "    public ColorStateList getSecondaryIconTintList() {\n"
LINK_TEXT = "                : SemanticColorUtils.getDefaultTextColorLink(mContext);\n    }\n\n    /** Get status separator color. */\n"

ENDS_WITH_X = "    private void updateDeleteButtonVisibility() {\n        boolean showDeleteButton =\n"
X_CLICKED = "        if (mCurrentInput == null) return; // session not started yet.\n\n        if (OmniboxCapabilities.hasDesktopExperience(mContext)) {\n"
MIC = "    boolean shouldShowMicButton() {\n"

FADE = "        animator.setInterpolator(interpolator);\n        animator.addUpdateListener(\n                animation -> {\n"
GLIDE = """        animator.setInterpolator(interpolator);
        boolean isArriving = finalAlpha > initialAlpha;
        animator.addUpdateListener(
                animation -> KiteGlide.show(hubContainerView, animation.getAnimatedFraction(), isArriving));
        animator.addUpdateListener(
                animation -> {
"""
RESET = "                        hubContainerView.setAlpha(1f);\n"

EDITS = {
    f"{RECENT}.cc": [
        (ASKS, ASKS_FOR_RECENT),
        (STOPS, RECENT_PAGES + STOPS),
        (BLOCKS, FORGETS),
        (
            "constexpr const int kMaxRecordedTileIndex = 15;\n",
            "constexpr const int kMaxRecordedTileIndex = 15;\n"
            "constexpr int kRecentPagesToRead = 40;\nconstexpr size_t kRecentPagesToShow = 5;\n",
        ),
        (
            '#include "components/history/core/browser/history_service.h"\n',
            '#include "components/history/core/browser/history_service.h"\n'
            '#include "components/history/core/browser/history_types.h"\n',
        ),
    ],
    f"{RECENT}.h": [
        (
            "  void BlockURL(const GURL& site_url);\n",
            "  void BlockURL(const GURL& site_url);\n\n"
            "  void RequestRecentPages(const AutocompleteInput& input);\n"
            "  void OnRecentPages(AutocompleteInput input, history::QueryResults pages);\n",
        ),
    ],
    f"{OMNIBOX}/suggestions/basic/BasicSuggestionProcessor.java": [
        (ROW_END, KITE_ROW_END),
        (DESCRIBED, NAMES_ENGINE),
        (
            "import org.chromium.chrome.browser.omnibox.suggestions.base.BaseSuggestionViewProcessor;\n",
            "import org.chromium.chrome.browser.omnibox.suggestions.base.BaseSuggestionViewProcessor;\n"
            "import org.chromium.chrome.browser.omnibox.suggestions.base.BaseSuggestionViewProperties;\n"
            "import org.chromium.chrome.browser.search_engines.TemplateUrlServiceFactory;\n"
            "import org.chromium.chrome.browser.tab.Tab;\n",
        ),
        (
            "import org.chromium.components.search_engines.StarterPackId;\n",
            "import org.chromium.components.search_engines.StarterPackId;\n"
            "import org.chromium.components.search_engines.TemplateUrl;\n",
        ),
        ("import java.util.List;\n", "import java.util.List;\nimport java.util.Locale;\n"),
    ],
    f"{OMNIBOX}/styles/OmniboxResourceProvider.java": [
        (
            SIDE_ICONS,
            SIDE_ICONS + "        if (!isIncognito()) return ColorStateList.valueOf(KitePage.link(mContext));\n",
        ),
        (LINK_TEXT, LINK_TEXT.replace("SemanticColorUtils.getDefaultTextColorLink(mContext)", "KitePage.quietText(mContext)")),
    ],
    f"{OMNIBOX}/suggestions/OmniboxSuggestionsDropdown.java": [
        (LAID_OUT, LAID_OUT_NEAR_BAR),
        (
            "        private boolean mIsScrolledToTop;\n",
            "        private boolean mIsScrolledToTop;\n        private boolean mIsNearBar;\n",
        ),
        (
            "    /** Resets the tracked keyboard shown state to properly respond to scroll events. */\n",
            "    void setNearBar(boolean isNearBar) {\n"
            "        mLayoutScrollListener.mIsNearBar = isNearBar;\n    }\n\n"
            "    /** Resets the tracked keyboard shown state to properly respond to scroll events. */\n",
        ),
    ],
    f"{OMNIBOX}/suggestions/OmniboxSuggestionsContainer.java": [
        (
            "            maybeUpdateLayoutParams(mOmniboxAlignment.top);\n",
            "            maybeUpdateLayoutParams(mOmniboxAlignment.top);\n"
            "            mDropdown.setNearBar(!shouldWrapDropdownHeight && mOmniboxAlignment.top == 0);\n",
        ),
    ],
    f"{OMNIBOX}/suggestions/SuggestionListViewBinder.java": [
        (
            "            holder.container.setBackgroundColor(Color.TRANSPARENT);\n        } else {\n",
            "            holder.container.setBackgroundColor(Color.TRANSPARENT);\n"
            "        } else if (!model.get(SuggestionListProperties.IS_LARGE_SCREEN)\n"
            "                && backgroundColor == KitePage.ground(holder.container.getContext())) {\n"
            "            holder.dropdown.setBackgroundColor(Color.TRANSPARENT);\n"
            "            holder.container.setBackground(KitePage.sky(holder.container.getContext()));\n"
            "        } else {\n",
        ),
        (
            "import org.chromium.ui.modelutil.PropertyModel;\n",
            "import org.chromium.ui.modelutil.PropertyModel;\nimport org.chromium.ui.util.KitePage;\n",
        ),
    ],
    "chrome/android/java/src/org/chromium/chrome/browser/ui/system/StatusBarColorController.java": [
        (
            "                ContextCompat.getColor(activity, R.color.omnibox_suggestion_dropdown_bg);\n",
            "                KitePage.skyTop(activity);\n",
        ),
        (
            "                ContextCompat.getColor(activity, R.color.toolbar_text_box_bg_color);\n",
            "                KitePage.skyTop(activity);\n",
        ),
        (
            "import org.chromium.ui.util.ColorUtils;\n",
            "import org.chromium.ui.util.ColorUtils;\nimport org.chromium.ui.util.KitePage;\n",
        ),
    ],
    f"{OMNIBOX}/LocationBarMediator.java": [
        (ENDS_WITH_X, "    private void updateDeleteButtonVisibility() {\n        boolean showDeleteButton =\n                (mUrlHasFocus && !mIsTablet) ||\n"),
        (
            X_CLICKED,
            X_CLICKED.replace(
                "        if (OmniboxCapabilities",
                "        if (!mIsTablet && TextUtils.isEmpty(mCurrentInput.getUserText())) {\n"
                "            backKeyPressed();\n            return;\n        }\n\n        if (OmniboxCapabilities",
            ),
        ),
        (MIC, MIC + "        if (!mIsTablet && mUrlHasFocus) return false;\n"),
    ],
    f"{HUB}/FadeHubLayoutAnimationFactoryImpl.java": [
        (FADE, GLIDE),
        (RESET, RESET + "                        KiteGlide.rest(hubContainerView);\n"),
        (
            "                Interpolators.FAST_OUT_LINEAR_IN_INTERPOLATOR,\n                durationMs,\n",
            "                Interpolators.FAST_OUT_LINEAR_IN_INTERPOLATOR,\n                durationMs * 6 / 10,\n",
        ),
    ],
    "chrome/browser/hub/android/java/src/org/chromium/chrome/browser/hub/HubAnimationConstants.java": [
        ("HUB_LAYOUT_FADE_DURATION_MS = 325L;", "HUB_LAYOUT_FADE_DURATION_MS = 380L;"),
    ],
    "chrome/browser/hub/internal/BUILD.gn": [
        (
            '    "android/java/src/org/chromium/chrome/browser/hub/KiteTabsBar.java",\n',
            '    "android/java/src/org/chromium/chrome/browser/hub/KiteGlide.java",\n'
            '    "android/java/src/org/chromium/chrome/browser/hub/KiteTabsBar.java",\n',
        ),
    ],
    f"{TAB_UI}/TabSwitcherPaneBase.java": [
        (
            "        @Nullable Tab tab = getCurrentTab();\n        if (tab == null || SysUtils.isLowEndDevice()) {\n",
            "        @Nullable Tab tab = getCurrentTab();\n"
            "        if (tab == null || !isFullSpaceModeOnAndroidXr || SysUtils.isLowEndDevice()) {\n",
        ),
        (
            "        Tab tab = getCurrentTab();\n        if (tab == null || SysUtils.isLowEndDevice()) {\n",
            "        Tab tab = getCurrentTab();\n"
            "        boolean isFullSpace = mXrSpaceModeObservableSupplier.get();\n"
            "        if (tab == null || !isFullSpace || SysUtils.isLowEndDevice()) {\n",
        ),
    ],
}
