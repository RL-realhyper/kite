const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

export function pngSize(png) {
  if (!Buffer.isBuffer(png) || png.length < 24 || !png.subarray(0, 8).equals(PNG_SIG)) {
    throw new Error('not a PNG');
  }
  return { width: png.readUInt32BE(16), height: png.readUInt32BE(20) };
}

export function writeIco(pngs) {
  if (!pngs.length) throw new Error('writeIco: no images');
  const sorted = [...pngs].sort((a, b) => pngSize(a).width - pngSize(b).width);
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(sorted.length, 4);
  const entries = [];
  let offset = 6 + 16 * sorted.length;
  for (const png of sorted) {
    const { width, height } = pngSize(png);
    if (width > 256 || height > 256) throw new Error(`writeIco: ${width}x${height} exceeds 256`);
    const e = Buffer.alloc(16);
    e.writeUInt8(width === 256 ? 0 : width, 0);
    e.writeUInt8(height === 256 ? 0 : height, 1);
    e.writeUInt8(0, 2);
    e.writeUInt8(0, 3);
    e.writeUInt16LE(1, 4);
    e.writeUInt16LE(32, 6);
    e.writeUInt32LE(png.length, 8);
    e.writeUInt32LE(offset, 12);
    offset += png.length;
    entries.push(e);
  }
  return Buffer.concat([header, ...entries, ...sorted]);
}

export function readIcoDirectory(buf) {
  const count = buf.readUInt16LE(4);
  const out = [];
  for (let i = 0; i < count; i++) {
    const o = 6 + i * 16;
    out.push({
      width: buf.readUInt8(o) || 256,
      height: buf.readUInt8(o + 1) || 256,
      size: buf.readUInt32LE(o + 8),
      offset: buf.readUInt32LE(o + 12),
    });
  }
  return { reserved: buf.readUInt16LE(0), type: buf.readUInt16LE(2), count, entries: out };
}

export const ICNS_TYPES = {
  ic07: 128,
  ic08: 256,
  ic09: 512,
  ic10: 1024,
  ic11: 32,
  ic12: 64,
  ic13: 256,
  ic14: 512,
};

export function writeIcns(entries) {
  const chunks = [];
  for (const type of Object.keys(entries).sort()) {
    if (!(type in ICNS_TYPES)) throw new Error(`writeIcns: unsupported type ${type}`);
    const png = entries[type];
    const { width } = pngSize(png);
    if (width !== ICNS_TYPES[type]) throw new Error(`writeIcns: ${type} needs ${ICNS_TYPES[type]}px, got ${width}px`);
    const head = Buffer.alloc(8);
    head.write(type, 0, 'ascii');
    head.writeUInt32BE(png.length + 8, 4);
    chunks.push(head, png);
  }
  const body = Buffer.concat(chunks);
  const head = Buffer.alloc(8);
  head.write('icns', 0, 'ascii');
  head.writeUInt32BE(body.length + 8, 4);
  return Buffer.concat([head, body]);
}

export function readIcns(buf) {
  const magic = buf.toString('ascii', 0, 4);
  const total = buf.readUInt32BE(4);
  const entries = [];
  let o = 8;
  while (o < buf.length) {
    const type = buf.toString('ascii', o, o + 4);
    const len = buf.readUInt32BE(o + 4);
    entries.push({ type, length: len });
    o += len;
  }
  return { magic, total, entries };
}
