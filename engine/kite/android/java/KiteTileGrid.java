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
    private static final int TWO_ROWS = COLUMNS * 2;
    private static final int SIDE_DP = 14;

    private KiteTileGrid() {}

    static int measure(ViewGroup parent, int width) {
        List<View> tiles = shownTiles(parent);
        int column = (width - 2 * side(parent)) / COLUMNS;
        int row = 0;
        for (int place = 0; place < parent.getChildCount(); place++) {
            View child = parent.getChildAt(place);
            if (!tiles.contains(child)) {
                child.measure(exactly(0), exactly(0));
                continue;
            }
            child.measure(
                    exactly(column), MeasureSpec.makeMeasureSpec(0, MeasureSpec.UNSPECIFIED));
            row = Math.max(row, child.getMeasuredHeight());
        }
        int rows = (tiles.size() + COLUMNS - 1) / COLUMNS;
        return rows * row;
    }

    static void layout(ViewGroup parent, int width) {
        List<View> tiles = shownTiles(parent);
        int side = side(parent);
        int column = (width - 2 * side) / COLUMNS;
        int row = 0;
        for (View tile : tiles) row = Math.max(row, tile.getMeasuredHeight());
        boolean mirrored = parent.getLayoutDirection() == View.LAYOUT_DIRECTION_RTL;
        for (int place = 0; place < parent.getChildCount(); place++) {
            View child = parent.getChildAt(place);
            int position = tiles.indexOf(child);
            if (position < 0) {
                child.layout(0, 0, 0, 0);
                continue;
            }
            int across = position % COLUMNS;
            int left = side + column * (mirrored ? COLUMNS - 1 - across : across);
            int top = row * (position / COLUMNS);
            child.layout(left, top, left + column, top + child.getMeasuredHeight());
        }
    }

    private static List<View> shownTiles(ViewGroup parent) {
        List<View> tiles = new ArrayList<>();
        for (int place = 0; place < parent.getChildCount(); place++) {
            View child = parent.getChildAt(place);
            if (child instanceof TileView && child.getVisibility() != View.GONE) tiles.add(child);
        }
        if (tiles.size() == TWO_ROWS + 1 && isSuggested(tiles.get(TWO_ROWS - 1))) {
            tiles.remove(TWO_ROWS - 1);
        }
        return tiles;
    }

    private static boolean isSuggested(View tile) {
        return tile instanceof SuggestionsTileView && !((SuggestionsTileView) tile).isDraggable();
    }

    private static int side(View view) {
        return Math.round(SIDE_DP * view.getResources().getDisplayMetrics().density);
    }

    private static int exactly(int size) {
        return MeasureSpec.makeMeasureSpec(size, MeasureSpec.EXACTLY);
    }
}
