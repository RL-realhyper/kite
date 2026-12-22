#ifndef UI_VIEWS_KITE_GLASS_H_
#define UI_VIEWS_KITE_GLASS_H_

#include <memory>

#include "base/memory/raw_ptr.h"
#include "third_party/skia/include/core/SkColor.h"
#include "ui/base/class_property.h"
#include "ui/gfx/geometry/insets.h"
#include "ui/gfx/geometry/point_f.h"
#include "ui/gfx/geometry/rect.h"
#include "ui/gfx/geometry/rounded_corners_f.h"
#include "ui/gfx/native_ui_types.h"
#include "ui/views/views_export.h"
#include "ui/views/widget/widget.h"

namespace gfx {
class Canvas;
}

namespace views {

class View;

extern const ui::ClassProperty<bool>* const kKiteInsideWindowKey;

class VIEWS_EXPORT KiteGlass {
 public:
  enum class Kind { kCard, kMenu };

  KiteGlass(View* surface, Kind kind);

  KiteGlass(const KiteGlass&) = delete;
  KiteGlass& operator=(const KiteGlass&) = delete;

  ~KiteGlass();

  static void SetAllowed(bool glass, bool motion);
  static bool IsMotionAllowed();
  static bool CardBelongsInWindow(const Widget::InitParams& params);
  static bool MenuBelongsInWindow(const Widget::InitParams& params);
  static gfx::Rect SpaceForMenus(gfx::NativeWindow owner,
                                 const gfx::Rect& screen);

  bool Apply(const gfx::Insets& margin,
             const gfx::RoundedCornersF& corners,
             SkColor solid);
  void Clear();
  bool shown() const { return !!plate_; }

  void Paint(gfx::Canvas* canvas) const;
  void Opened(const gfx::PointF& origin);
  void Closing();

 private:
  class Plate;

  const raw_ptr<View> surface_;
  [[maybe_unused]] const Kind kind_;
  std::unique_ptr<Plate> plate_;
};

}  // namespace views

#endif  // UI_VIEWS_KITE_GLASS_H_
