#include "third_party/blink/renderer/core/frame/kite_farbling_seed.h"

#include "third_party/blink/renderer/core/dom/document.h"
#include "third_party/blink/renderer/core/execution_context/execution_context.h"
#include "third_party/blink/renderer/core/frame/local_dom_window.h"
#include "third_party/blink/renderer/core/workers/worker_global_scope.h"
#include "third_party/blink/renderer/platform/kite/kite_farbling.h"
#include "third_party/blink/renderer/platform/weborigin/security_origin.h"

namespace blink {

uint64_t KiteFarblingSeed(const ExecutionContext* context) {
  if (!context || !KiteFarbling::IsOn()) {
    return 0;
  }
  if (const auto* window = DynamicTo<LocalDOMWindow>(context)) {
    const Document* document = window->document();
    return document ? KiteFarbling::SeedFor(document->TopFrameOrigin().get())
                    : 0;
  }
  if (const auto* worker = DynamicTo<WorkerGlobalScope>(context)) {
    const SecurityOrigin* top = worker->top_level_frame_security_origin();
    return KiteFarbling::SeedFor(top ? top : worker->GetSecurityOrigin());
  }
  return 0;
}

}  // namespace blink
