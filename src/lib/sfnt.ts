/**
 * SFNT (TrueType / OpenType) containers: rebuilding a font from its tables, and splitting font
 * collections (.ttc / .otc) into standalone fonts.
 *
 * Collections are common for CJK fonts: macOS ships Apple SD Gothic Neo (Korean), Hiragino and
 * PingFang as .ttc, and Windows ships Gulim, Batang and MS Gothic the same way. Browsers load the
 * first font of a collection, but the shaping engine needs one font at a time, so each font in the
 * file becomes its own face.
 */

export interface SfntTable { tag: number; checksum: number; data: Uint8Array }

const tagAt = (b: Uint8Array, o: number) => String.fromCharCode(b[o], b[o + 1], b[o + 2], b[o + 3]);

/** Assemble a standalone SFNT from its tables (directory sorted by tag, tables 4-byte aligned). */
export function buildSfnt(flavor: number, tablesIn: SfntTable[]): Uint8Array {
  const tables = [...tablesIn].sort((a, b) => (a.tag >>> 0) - (b.tag >>> 0));
  const numTables = tables.length;
  let size = 12 + numTables * 16;
  for (const t of tables) size += (t.data.length + 3) & ~3;
  const out = new Uint8Array(size);
  const dv = new DataView(out.buffer);
  let entrySelector = 0;
  while (1 << (entrySelector + 1) <= numTables) entrySelector++;
  const searchRange = (1 << entrySelector) * 16;
  dv.setUint32(0, flavor);
  dv.setUint16(4, numTables);
  dv.setUint16(6, searchRange);
  dv.setUint16(8, entrySelector);
  dv.setUint16(10, numTables * 16 - searchRange);
  let offset = 12 + numTables * 16;
  tables.forEach((t, i) => {
    const o = 12 + i * 16;
    dv.setUint32(o, t.tag);
    dv.setUint32(o + 4, t.checksum);
    dv.setUint32(o + 8, offset);
    dv.setUint32(o + 12, t.data.length);
    out.set(t.data, offset);
    offset += (t.data.length + 3) & ~3;
  });
  return out;
}

/** True for a TrueType / OpenType collection. */
export const isCollection = (b: Uint8Array) => b.length >= 16 && tagAt(b, 0) === 'ttcf';

/** True for bytes that start like a single TrueType / OpenType font. */
export function isSfnt(b: Uint8Array): boolean {
  if (b.length < 12) return false;
  const sig = tagAt(b, 0);
  return sig === 'OTTO' || sig === 'true' || sig === 'typ1' || (b[0] === 0 && b[1] === 1 && b[2] === 0 && b[3] === 0);
}

/** The fonts of a collection: how big each would be on its own, and a way to extract it. */
export function collectionFaces(buf: Uint8Array): { size: number; extract: () => Uint8Array }[] {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const count = dv.getUint32(8);
  if (!count || count > 512 || 12 + count * 4 > buf.length) throw new Error('the font collection is damaged');
  const out: { size: number; extract: () => Uint8Array }[] = [];
  for (let i = 0; i < count; i++) {
    const off = dv.getUint32(12 + i * 4);
    if (off + 12 > buf.length) throw new Error('the font collection is damaged');
    const numTables = dv.getUint16(off + 4);
    let size = 12 + numTables * 16;
    for (let t = 0; t < numTables && off + 12 + t * 16 + 16 <= buf.length; t++) size += (dv.getUint32(off + 12 + t * 16 + 12) + 3) & ~3;
    out.push({ size, extract: () => extractFont(buf, dv, off) });
  }
  return out;
}

function extractFont(buf: Uint8Array, dv: DataView, off: number): Uint8Array {
  const flavor = dv.getUint32(off);
  const numTables = dv.getUint16(off + 4);
  if (off + 12 + numTables * 16 > buf.length) throw new Error('the font collection is damaged');
  const tables: SfntTable[] = [];
  for (let t = 0; t < numTables; t++) {
    const r = off + 12 + t * 16;
    const tag = dv.getUint32(r), checksum = dv.getUint32(r + 4), offset = dv.getUint32(r + 8), length = dv.getUint32(r + 12);
    if (offset + length > buf.length) throw new Error('the font collection is damaged');
    tables.push({ tag, checksum, data: buf.subarray(offset, offset + length) });
  }
  return buildSfnt(flavor, tables);
}

/** Every font of a collection as its own SFNT (tables shared between fonts are copied into each). */
export function splitCollection(buf: Uint8Array): Uint8Array[] {
  return collectionFaces(buf).map((f) => f.extract());
}
