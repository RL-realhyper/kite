export type FileKind = 'image' | 'audio' | 'video' | 'pdf' | 'markdown' | 'json' | 'table' | 'text' | 'unknown';

const TEXT_LIMIT = 2 * 1024 * 1024;
const TABLE_ROWS = 500;
const TEXT_TYPES = /\.(txt|log|md|markdown|json|csv|tsv|ts|tsx|js|mjs|jsx|css|scss|html?|xml|svg|yml|yaml|toml|ini|cfg|conf|sh|ps1|bat|py|rs|go|c|h|cc|cpp|hpp|java|kt|swift|rb|php|sql|lua)$/i;

export function fileKind(name: string, type = ''): FileKind {
  if (/\.(md|markdown)$/i.test(name)) return 'markdown';
  if (/\.json$/i.test(name) || type === 'application/json') return 'json';
  if (/\.(csv|tsv)$/i.test(name)) return 'table';
  if (/\.pdf$/i.test(name) || type === 'application/pdf') return 'pdf';
  if (type.startsWith('image/') || /\.(png|jpe?g|gif|webp|avif|bmp|ico|svg)$/i.test(name)) return 'image';
  if (type.startsWith('audio/') || /\.(mp3|wav|ogg|flac|m4a|opus)$/i.test(name)) return 'audio';
  if (type.startsWith('video/') || /\.(mp4|webm|mov|mkv)$/i.test(name)) return 'video';
  if (type.startsWith('text/') || TEXT_TYPES.test(name)) return 'text';
  return 'unknown';
}

export async function readText(file: Blob): Promise<{ text: string; cut: boolean }> {
  const cut = file.size > TEXT_LIMIT;
  return { text: await (cut ? file.slice(0, TEXT_LIMIT) : file).text(), cut };
}

export function parseTable(text: string, separator = ','): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length && rows.length < TABLE_ROWS; i++) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"' && cell === '') quoted = true;
    else if (char === separator) { row.push(cell); cell = ''; }
    else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      if (row.length > 1 || row[0] !== '') rows.push(row);
      row = [];
      cell = '';
    } else cell += char;
  }
  if ((cell || row.length) && rows.length < TABLE_ROWS) rows.push([...row, cell]);
  return rows;
}

export type MarkdownBlock =
  | { kind: 'heading'; level: number; text: string }
  | { kind: 'code'; text: string }
  | { kind: 'list'; ordered: boolean; items: string[] }
  | { kind: 'quote' | 'paragraph'; text: string }
  | { kind: 'rule' };

export function parseMarkdown(source: string): MarkdownBlock[] {
  const blocks: MarkdownBlock[] = [];
  const lines = source.replace(/\r\n?/g, '\n').split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim()) continue;
    const heading = /^(#{1,6})\s+(.*)$/.exec(line);
    if (heading) { blocks.push({ kind: 'heading', level: heading[1].length, text: heading[2] }); continue; }
    if (line.startsWith('```')) {
      const code: string[] = [];
      while (++i < lines.length && !lines[i].startsWith('```')) code.push(lines[i]);
      blocks.push({ kind: 'code', text: code.join('\n') });
      continue;
    }
    if (/^([-*_])(\s*\1){2,}\s*$/.test(line)) { blocks.push({ kind: 'rule' }); continue; }
    const bullet = /^\s*([-*+]|\d+[.)])\s+(.*)$/;
    const first = bullet.exec(line);
    if (first) {
      const items = [first[2]];
      while (i + 1 < lines.length && bullet.test(lines[i + 1])) items.push(bullet.exec(lines[++i])![2]);
      blocks.push({ kind: 'list', ordered: /\d/.test(first[1]), items });
      continue;
    }
    const quote = line.startsWith('>');
    const text = [line.replace(/^>\s?/, '')];
    while (i + 1 < lines.length && lines[i + 1].trim() && !/^(#{1,6}\s|```)/.test(lines[i + 1]) && !bullet.test(lines[i + 1]) && lines[i + 1].startsWith('>') === quote) text.push(lines[++i].replace(/^>\s?/, ''));
    blocks.push({ kind: quote ? 'quote' : 'paragraph', text: text.join(' ') });
  }
  return blocks;
}

export interface InlinePart { kind: 'text' | 'bold' | 'italic' | 'code'; text: string }

export function parseInline(text: string): InlinePart[] {
  const parts: InlinePart[] = [];
  const pattern = /\*\*([^*]+)\*\*|__([^_]+)__|`([^`]+)`|\*([^*\s][^*]*)\*|!?\[([^\]]*)\]\([^)]*\)/g;
  let last = 0;
  for (const match of text.matchAll(pattern)) {
    if (match.index > last) parts.push({ kind: 'text', text: text.slice(last, match.index) });
    if (match[1] ?? match[2]) parts.push({ kind: 'bold', text: match[1] ?? match[2] });
    else if (match[3]) parts.push({ kind: 'code', text: match[3] });
    else if (match[4]) parts.push({ kind: 'italic', text: match[4] });
    else parts.push({ kind: 'text', text: match[5] ?? '' });
    last = match.index + match[0].length;
  }
  if (last < text.length) parts.push({ kind: 'text', text: text.slice(last) });
  return parts;
}

export class LocalFiles {
  private files = new Map<string, File>();

  add(file: File): string {
    const id = crypto.randomUUID().slice(0, 8);
    this.files.set(id, file);
    return `kite://file/${id}/${encodeURIComponent(file.name)}`;
  }

  get(url: string): File | undefined { return this.files.get(url.split('/')[3] ?? ''); }
}

export function fileNameOf(url: string): string {
  try { return decodeURIComponent(url.split('/').slice(4).join('/')) || 'File'; } catch { return 'File'; }
}
