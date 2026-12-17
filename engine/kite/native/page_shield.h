#ifndef CHROME_RENDERER_KITE_PAGE_SHIELD_H_
#define CHROME_RENDERER_KITE_PAGE_SHIELD_H_

#include <optional>

#include "chrome/renderer/kite/page_rules.h"
#include "content/public/renderer/render_frame_observer.h"
#include "third_party/blink/public/common/tokens/tokens.h"

namespace kite {

class PageShield : public content::RenderFrameObserver {
 public:
  explicit PageShield(content::RenderFrame* render_frame);
  PageShield(const PageShield&) = delete;
  PageShield& operator=(const PageShield&) = delete;
  ~PageShield() override;

  void DidClearWindowObject() override;
  void DidCreateDocumentElement() override;
  void OnDestruct() override;

 private:
  bool IsOn() const;
  PageRules RulesForDocument() const;

  std::optional<blink::DocumentToken> scripted_;
};

}  // namespace kite

#endif  // CHROME_RENDERER_KITE_PAGE_SHIELD_H_
