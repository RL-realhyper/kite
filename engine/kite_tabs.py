import shutil

import kite_features as features

VIEWS = "ui/views"
FILES = ("kite_tab_motion.h", "kite_tab_motion.cc")
HEADER = f'#include "{VIEWS}/kite_tab_motion.h"\n'
STRIP = "chrome/browser/ui/views/tabs/tab_container.cc"
SIDEBAR = "chrome/browser/ui/views/tabs/common/tab_collection_animating_layout_manager.cc"

SLIDES = "gfx::Animation::RichAnimationDuration(base::Milliseconds(200)));\n"
SLIDES_LIKE_KITE = "gfx::Animation::RichAnimationDuration(views::kKiteTabSlides));\n"
STRIP_MOVES = "  bounds_animator_.AnimateViewTo(view, target, std::move(delegate));\n"
STRIP_CURVE = "  bounds_animator_.set_tween_type(views::kKiteTabCurve);\n"
STRIP_GROUP = "  group_views_[group] = std::move(group_view);\n  MarkZOrderCacheDirty();\n"
STRIP_ADDS = """  bounds.set_width(tab_overlap);
  GetTabAtModelIndex(model_index)->SetBoundsRect(bounds);
"""
STRIP_POPS = """  bounds.set_width(tab_overlap);
  Tab* const new_tab = GetTabAtModelIndex(model_index);
  if (gfx::Animation::ShouldRenderRichAnimation()) {
    UpdateIdealBounds();
    bounds = tabs_view_model_.ideal_bounds(model_index);
  }
  new_tab->SetBoundsRect(bounds);
  views::KiteTabArrives(new_tab);
"""
STRIP_CLOSES = """  AnimateViewTo(tab, target_bounds,
                std::make_unique<RemoveTabDelegate>(this, tab));
"""

SIDEBAR_CURVE = "  animation_.SetTweenType(gfx::Tween::EASE_IN_OUT);\n"
SIDEBAR_RESTART = "    animation_.Reset(0.0);\n    animation_.SetSlideDuration(\n        "
SIDEBAR_START = "    : views::AnimationDelegateViews(&view) {\n  animation_.SetSlideDuration(\n      "
SIDEBAR_ADDS = """    AcquireLayoutAnimationLayer(view);
    view->layer()->SetOpacity(0.0f);
"""
SIDEBAR_POPS = """    if (delegate_->ShouldAnimateLayout()) {
      views::KiteTabArrives(view, base::BindRepeating(&AcquireViewLayer),
                            base::BindRepeating(&ReleaseViewLayer));
    }
"""
SIDEBAR_CLOSES = """    AcquireLayoutAnimationLayer(child_view);
    child_view->layer()->SetOpacity(1.0f);
"""
SIDEBAR_LEAVES = """    views::KiteTabLeaves(child_view, base::BindRepeating(&AcquireViewLayer),
                         base::BindRepeating(&ReleaseViewLayer));
"""
SIDEBAR_GROWS = """          gfx::Rect initial_bounds = target_it->second.bounds;
          if (animation_axis_ == AnimationAxis::kVertical) {
            initial_bounds.set_height(0);
"""
SIDEBAR_FULL = """          gfx::Rect initial_bounds = target_it->second.bounds;
          if (animation_axis_ == AnimationAxis::kVertical) {
            initial_bounds.set_height(
                delegate_->ShouldAnimateOpacityForAddAndRemove(*child_view)
                    ? initial_bounds.height()
                    : 0);
"""

STRIP_INCLUDE = '#include "ui/views/accessibility/view_accessibility.h"\n'
SIDEBAR_INCLUDE = '#include "ui/views/controls/scroll_view.h"\n'
SIDEBAR_BIND = '#include "base/containers/flat_set.h"\n'

EDITS = [
    [STRIP, STRIP_INCLUDE, STRIP_INCLUDE + HEADER],
    [STRIP, "      " + SLIDES + STRIP_MOVES, "      " + SLIDES_LIKE_KITE + STRIP_CURVE + STRIP_MOVES],
    [STRIP, STRIP_GROUP, STRIP_GROUP + "  views::KiteGroupArrives(group_views_[group]->header());\n"],
    [STRIP, STRIP_ADDS, STRIP_POPS],
    [STRIP, STRIP_CLOSES, "  views::KiteTabLeaves(tab);\n" + STRIP_CLOSES],
    [SIDEBAR, SIDEBAR_BIND, SIDEBAR_BIND + '#include "base/functional/bind.h"\n'],
    [SIDEBAR, SIDEBAR_INCLUDE, SIDEBAR_INCLUDE + HEADER],
    [SIDEBAR, SIDEBAR_START + SLIDES + SIDEBAR_CURVE, SIDEBAR_START + SLIDES_LIKE_KITE + "  animation_.SetTweenType(views::kKiteTabCurve);\n"],
    [SIDEBAR, SIDEBAR_RESTART + SLIDES, SIDEBAR_RESTART + SLIDES_LIKE_KITE],
    [SIDEBAR, SIDEBAR_ADDS, SIDEBAR_POPS],
    [SIDEBAR, SIDEBAR_CLOSES, SIDEBAR_LEAVES],
    [SIDEBAR, SIDEBAR_GROWS, SIDEBAR_FULL],
]
BUILD_EDITS = [
    [f"{VIEWS}/BUILD.gn", f'    "kite_glass.{kind}",\n', f'    "kite_glass.{kind}",\n    "kite_tab_motion.{kind}",\n']
    for kind in ("h", "cc")
]


def apply(src, kite):
    for name in FILES:
        shutil.copyfile(kite / "engine/kite/views" / name, src / VIEWS / name)
    for path, before, after in BUILD_EDITS + EDITS:
        features.replace_once(src / path, before, after)
