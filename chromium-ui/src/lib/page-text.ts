export interface Box { left: number; top: number; right: number; bottom: number }

interface Piece { text: string; top: number; bottom: number; left: number }

const inside = (r: DOMRect, box: Box) => {
  const cx = r.left + r.width / 2;
  const cy = r.top + r.height / 2;
  return r.width > 0 && r.height > 0 && cx >= box.left && cx <= box.right && cy >= box.top && cy <= box.bottom;
};

const overlaps = (r: DOMRect, box: Box) => r.right > box.left && r.left < box.right && r.bottom > box.top && r.top < box.bottom;

function visible(el: Element | null): boolean {
  for (let n = el; n; n = n.parentElement) {
    const style = getComputedStyle(n);
    if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) return false;
  }
  return true;
}

function collectText(node: Text, box: Box, offsetX: number, offsetY: number, out: Piece[]) {
  const value = node.data;
  if (!value.trim() || !visible(node.parentElement)) return;
  const range = node.ownerDocument.createRange();
  range.selectNodeContents(node);
  const local: Box = { left: box.left - offsetX, right: box.right - offsetX, top: box.top - offsetY, bottom: box.bottom - offsetY };
  if (![...range.getClientRects()].some((r) => overlaps(r, local))) return;
  const words = value.matchAll(/\S+/g);
  for (const match of words) {
    range.setStart(node, match.index!);
    range.setEnd(node, match.index! + match[0].length);
    const rect = range.getBoundingClientRect();
    if (inside(rect, local)) out.push({ text: match[0], top: rect.top + offsetY, bottom: rect.bottom + offsetY, left: rect.left + offsetX });
  }
}

function walk(root: Node, box: Box, offsetX: number, offsetY: number, out: Piece[]) {
  for (let child = root.firstChild; child; child = child.nextSibling) {
    if (child.nodeType === Node.TEXT_NODE) collectText(child as Text, box, offsetX, offsetY, out);
    else if (child instanceof Element) {
      const tag = child.tagName;
      if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT' || tag === 'TEMPLATE') continue;
      if (tag === 'IFRAME') {
        const frame = child as HTMLIFrameElement;
        let doc: Document | null = null;
        try { doc = frame.contentDocument; } catch { doc = null; }
        if (doc?.body) {
          const r = frame.getBoundingClientRect();
          walk(doc.body, box, offsetX + r.left + frame.clientLeft, offsetY + r.top + frame.clientTop, out);
        }
        continue;
      }
      if (tag === 'INPUT' || tag === 'TEXTAREA') {
        const field = child as HTMLInputElement;
        const r = field.getBoundingClientRect();
        const shifted = new DOMRect(r.left + offsetX, r.top + offsetY, r.width, r.height);
        if (field.type !== 'password' && field.value && inside(shifted, box)) out.push({ text: field.value, top: shifted.top, bottom: shifted.bottom, left: shifted.left });
        continue;
      }
      if (child.shadowRoot) walk(child.shadowRoot, box, offsetX, offsetY, out);
      walk(child, box, offsetX, offsetY, out);
    }
  }
}

export function textInBox(root: Node, box: Box): string {
  const pieces: Piece[] = [];
  walk(root, box, 0, 0, pieces);
  pieces.sort((a, b) => (Math.abs(a.top - b.top) < (a.bottom - a.top) * 0.5 ? a.left - b.left : a.top - b.top));
  const lines: Piece[][] = [];
  for (const piece of pieces) {
    const line = lines.at(-1);
    if (line && Math.abs(line[0].top - piece.top) < (piece.bottom - piece.top) * 0.5) line.push(piece);
    else lines.push([piece]);
  }
  let text = '';
  lines.forEach((line, i) => {
    if (i > 0) {
      const previous = lines[i - 1][0];
      const gap = line[0].top - previous.bottom;
      text += gap > (previous.bottom - previous.top) * 0.8 ? '\n\n' : '\n';
    }
    text += line.sort((a, b) => a.left - b.left).map((p) => p.text).join(' ');
  });
  return text;
}
