package org.chromium.components.browser_ui.widget;

import android.graphics.Canvas;
import android.graphics.Rect;
import android.graphics.drawable.Drawable;
import android.util.SparseArray;
import android.view.View;

import androidx.recyclerview.widget.RecyclerView;

import org.chromium.build.annotations.NullMarked;
import org.chromium.ui.util.KitePage;

@NullMarked
public class KiteRows extends RecyclerView.ItemDecoration {
    private static final int FIRST = 1;
    private static final int LAST = 2;

    private final SparseArray<Drawable> mCards = new SparseArray<>();
    private final int[] mRowTypes;

    public KiteRows(int... rowTypes) {
        mRowTypes = rowTypes;
    }

    @Override
    public void getItemOffsets(Rect space, View view, RecyclerView list, RecyclerView.State state) {
        if (!isRow(list, list.getChildAdapterPosition(view))) return;
        int side = KitePage.dp(view.getContext(), KitePage.SIDE_DP);
        space.left = side;
        space.right = side;
    }

    @Override
    public void onDraw(Canvas canvas, RecyclerView list, RecyclerView.State state) {
        for (int i = 0; i < list.getChildCount(); i++) {
            View row = list.getChildAt(i);
            int place = list.getChildAdapterPosition(row);
            if (!isRow(list, place)) continue;
            Drawable card = card(list, !isRow(list, place - 1), !isRow(list, place + 1));
            int left = Math.round(row.getX());
            int top = Math.round(row.getY());
            card.setBounds(left, top, left + row.getWidth(), top + row.getHeight());
            card.draw(canvas);
        }
    }

    private Drawable card(RecyclerView list, boolean isFirst, boolean isLast) {
        int kind = (isFirst ? FIRST : 0) + (isLast ? LAST : 0);
        Drawable card = mCards.get(kind);
        if (card == null) {
            card = KitePage.rowCard(list.getContext(), isFirst, isLast);
            mCards.put(kind, card);
        }
        return card;
    }

    protected boolean isRow(RecyclerView list, int place) {
        RecyclerView.Adapter<?> adapter = list.getAdapter();
        if (adapter == null || place < 0 || place >= adapter.getItemCount()) return false;
        int type = adapter.getItemViewType(place);
        for (int rowType : mRowTypes) {
            if (rowType == type) return true;
        }
        return false;
    }
}
