#ifndef CHROME_BROWSER_KITE_PAGE_MOTION_H_
#define CHROME_BROWSER_KITE_PAGE_MOTION_H_

#include "build/build_config.h"
#include "ui/gfx/native_ui_types.h"

namespace content {
class WebContents;
}

namespace views {
class WebView;
}

namespace kite {

void LeavePage(views::WebView* view);
void ArrivePage(views::WebView* view);

bool PanelOpensOver(content::WebContents* page);
void PanelArrives(views::WebView* panel);
bool PanelLeavesFrom(content::WebContents* page);

#if BUILDFLAG(IS_MAC)
void ZoomIntoView(gfx::NativeView view);
#endif

}  // namespace kite

#endif  // CHROME_BROWSER_KITE_PAGE_MOTION_H_
