package org.chromium.chrome.browser.suggestions.tile;

import android.view.View;
import android.view.View.MeasureSpec;
import android.view.ViewGroup;

import org.chromium.build.annotations.NullMarked;
import org.chromium.components.browser_ui.widget.tile.TileView;

import java.util.ArrayList;
import java.util.List;

@NullMarked
final class KiteTileGrid {
    private static final int COLUMNS = 4;
    private static final int MOST_TILES = COLUMNS * 2;
    private static final int SIDE_DP = 14;
    private static final int ROW_GAP_DP = 4;
    private static final int ROOMY_FROM_DP = 520;
    private static final int ROOMY_COLUMN_DP = 84;
    private static final int ROOMY_GAP_DP = 18;
    private static final int ROOMY_ROW_GAP_DP = 8;

    private final int mStart;
    private final int mColumn;
    private final int mGap;
    private final int mRowGap;

    private KiteTileGrid(View parent, int width) {
        float density = parent.getResources().getDisplayMetrics().density;
        boolean roomy = width >= Math.round(ROOMY_FROM_DP * density);
        mColumn =
                roomy
                        ? Math.round(ROOMY_COLUMN_DP * density)
                        : (width - 2 * Math.round(SIDE_DP * density)) / COLUMNS;
        mGap = roomy ? Math.round(ROOMY_GAP_DP * density) : 0;
        mRowGap = Math.round((roomy ? ROOMY_ROW_GAP_DP : ROW_GAP_DP) * density);
        mStart = (width - COLUMNS * mColumn - (COLUMNS - 1) * mGap) / 2;
    }

    static int measure(ViewGroup parent, int width) {
        KiteTileGrid grid = new KiteTileGrid(parent, width);
        List<View> tiles = shownTiles(parent);
        int row = 0;
        for (int place = 0; place < parent.getChildCount(); place++) {
            View child = parent.getChildAt(place);
            if (!tiles.contains(child)) {
                child.measure(exactly(0), exactly(0));
                continue;
            }
            child.measure(
                    exactly(grid.mColumn), MeasureSpec.makeMeasureSpec(0, MeasureSpec.UNSPECIFIED));
            row = Math.max(row, child.getMeasuredHeight());
        }
        int rows = (tiles.size() + COLUMNS - 1) / COLUMNS;
        return rows * row + Math.max(0, rows - 1) * grid.mRowGap;
    }

    static void layout(ViewGroup parent, int width) {
        KiteTileGrid grid = new KiteTileGrid(parent, width);
        List<View> tiles = shownTiles(parent);
        int row = grid.mRowGap;
        for (View tile : tiles) row = Math.max(row, tile.getMeasuredHeight() + grid.mRowGap);
        boolean mirrored = parent.getLayoutDirection() == View.LAYOUT_DIRECTION_RTL;
        for (int place = 0; place < parent.getChildCount(); place++) {
            View child = parent.getChildAt(place);
            int position = tiles.indexOf(child);
            if (position < 0) {
                child.layout(0, 0, 0, 0);
                continue;
            }
            int across = position % COLUMNS;
            int column = mirrored ? COLUMNS - 1 - across : across;
            int left = grid.mStart + column * (grid.mColumn + grid.mGap);
            int top = row * (position / COLUMNS);
            child.layout(left, top, left + grid.mColumn, top + child.getMeasuredHeight());
        }
    }

    private static List<View> shownTiles(ViewGroup parent) {
        List<View> tiles = new ArrayList<>();
        for (int place = 0; place < parent.getChildCount(); place++) {
            View child = parent.getChildAt(place);
            if (child instanceof TileView && child.getVisibility() != View.GONE) tiles.add(child);
        }
        while (tiles.size() > MOST_TILES && isSuggested(tiles.get(MOST_TILES - 1))) {
            tiles.remove(MOST_TILES - 1);
        }
        return tiles;
    }

    private static boolean isSuggested(View tile) {
        return tile instanceof SuggestionsTileView && !((SuggestionsTileView) tile).isDraggable();
    }

    private static int exactly(int size) {
        return MeasureSpec.makeMeasureSpec(size, MeasureSpec.EXACTLY);
    }
}
