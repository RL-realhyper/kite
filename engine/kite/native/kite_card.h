#ifndef CHROME_BROWSER_KITE_KITE_CARD_H_
#define CHROME_BROWSER_KITE_KITE_CARD_H_

#include <memory>
#include <string>

class GURL;

namespace gfx {
class ImageSkia;
struct VectorIcon;
}

namespace views {
class ToggleButton;
class View;
}

namespace kite {

inline constexpr int kCardWidth = 440;
inline constexpr int kCardPicture = 60;
inline constexpr int kNoteWidth = 380;

std::unique_ptr<views::View> CreateCard();

std::unique_ptr<views::View> CreateCardTop(const gfx::VectorIcon& icon,
                                           const std::u16string& title,
                                           const std::u16string& detail);

std::unique_ptr<views::View> CreateInstallTop(const gfx::ImageSkia& picture,
                                              const std::u16string& name,
                                              const GURL& address);

std::unique_ptr<views::View> CreateInstallTop(const GURL& address);

std::unique_ptr<views::View> CreateNote(const gfx::VectorIcon& icon,
                                        const std::u16string& title,
                                        const std::u16string& detail);

views::ToggleButton* AddCardOption(views::View* card,
                                   const std::u16string& label);

}  // namespace kite

#endif  // CHROME_BROWSER_KITE_KITE_CARD_H_
