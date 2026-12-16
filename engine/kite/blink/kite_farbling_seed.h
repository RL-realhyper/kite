#ifndef THIRD_PARTY_BLINK_RENDERER_CORE_FRAME_KITE_FARBLING_SEED_H_
#define THIRD_PARTY_BLINK_RENDERER_CORE_FRAME_KITE_FARBLING_SEED_H_

#include <cstdint>

#include "third_party/blink/renderer/core/core_export.h"

namespace blink {

class ExecutionContext;

CORE_EXPORT uint64_t KiteFarblingSeed(const ExecutionContext* context);

}  // namespace blink

#endif  // THIRD_PARTY_BLINK_RENDERER_CORE_FRAME_KITE_FARBLING_SEED_H_
