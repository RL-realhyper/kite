export type Tree = string | [number, ...Tree[]];
export type Block = [number, Tree[]];

const ENTITIES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;' };
const escape = (text: string) => text.replace(/[&<>]/g, (sign) => ENTITIES[sign]);

export function toHtml(trees: Tree[]): string {
  return trees.map((tree) => {
    if (typeof tree === 'string') return escape(tree);
    const [place, ...children] = tree;
    return children.length ? `<b id="k${place}">${toHtml(children)}</b>` : `<img id="k${place}">`;
  }).join('');
}

function fromNodes(nodes: NodeListOf<ChildNode>): Tree[] {
  const trees: Tree[] = [];
  nodes.forEach((node) => {
    if (node instanceof Text) {
      const last = trees.length - 1;
      if (typeof trees[last] === 'string') trees[last] += node.data; else trees.push(node.data);
    } else if (node instanceof Element) {
      const place = Number(node.id.slice(1));
      if (node.id && Number.isInteger(place)) trees.push([place, ...fromNodes(node.childNodes)]); else trees.push(...fromNodes(node.childNodes));
    }
  });
  return trees;
}

export function fromHtml(html: string): Tree[] {
  return fromNodes(new DOMParser().parseFromString(html, 'text/html').body.childNodes);
}
