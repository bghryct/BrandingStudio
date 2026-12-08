/**
 * A small ZIP writer (PKWARE APPNOTE 6.3), written for the deliverables package.
 *
 *  • Deflate through the browser's own `CompressionStream('deflate-raw')`; files that are already
 *    compressed (PNG, JPEG, MP4, WebM, PDF, fonts …) are stored as they are, and so is anything
 *    deflate would not make smaller, or everything when the browser has no CompressionStream.
 *  • CRC-32 computed while the bytes stream through, so a file is read once.
 *  • UTF-8 names (general purpose flag bit 11), forward slashes, no absolute or parent paths;
 *    a name used twice gets " (2)" before its extension.
 *  • Sizes and CRC are known before the local header is written, so there are no data
 *    descriptors: the archive reads in every unzip tool, Finder and Windows Explorer included.
 *  • Low peak memory: every part (headers, compressed data, stored files) is kept as a Blob, which
 *    the browser can page out to disk, and the archive is one Blob made of those parts.
 *  • No ZIP64: a package over 4 GB (or 65 535 files) stops with a ZipLimitError that says so,
 *    before the entry that would cross the limit is added, so what is in stays valid.
 *
 *   const zip = new ZipWriter();
 *   await zip.add('01 Logo/logo.svg', svgText);
 *   await zip.add('06 Mockups/front.png', pngBlob);
 *   const blob = zip.finish();
 */

/* -------------------------------------------------------------------------- */
/* CRC-32 (IEEE 802.3, reflected, as ZIP uses it)                              */
/* -------------------------------------------------------------------------- */

const CRC_TABLE = (() => {
  // Slicing-by-4 tables: four bytes per step, about three times the speed of the byte-wise loop.
  const t = new Uint32Array(1024);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  for (let n = 0; n < 256; n++) {
    let c = t[n];
    for (let k = 1; k < 4; k++) { c = t[c & 0xff] ^ (c >>> 8); t[k * 256 + n] = c >>> 0; }
  }
  return t;
})();

/** Continue a CRC-32 over `bytes` (start with 0; the pre and post inversion are handled here). */
export function crc32(bytes: Uint8Array, crc = 0): number {
  const t = CRC_TABLE;
  let c = ~crc >>> 0;
  let i = 0;
  const n = bytes.length;
  for (; i + 4 <= n; i += 4) {
    c ^= bytes[i] | (bytes[i + 1] << 8) | (bytes[i + 2] << 16) | (bytes[i + 3] << 24);
    c = t[768 + (c & 0xff)] ^ t[512 + ((c >>> 8) & 0xff)] ^ t[256 + ((c >>> 16) & 0xff)] ^ t[c >>> 24];
  }
  for (; i < n; i++) c = t[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return ~c >>> 0;
}

/* -------------------------------------------------------------------------- */
/* Types                                                                       */
/* -------------------------------------------------------------------------- */

export type ZipData = Blob | Uint8Array | ArrayBuffer | string;

export interface ZipAddOptions {
  /** Deflate (true), store (false), or decide from the extension (default). */
  compress?: boolean;
  /** Modification time (default: when the writer was made). */
  date?: Date;
}

export interface ZipEntryInfo {
  /** The name in the archive (after clean-up and de-duplication). */
  name: string;
  size: number;
  compressedSize: number;
  method: 'deflate' | 'store';
}

/** The archive would pass a limit of the classic ZIP format (4 GB, 65 535 entries). */
export class ZipLimitError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ZipLimitError';
  }
}

interface Entry {
  name: Uint8Array;
  crc: number;
  size: number;
  csize: number;
  method: 0 | 8;
  time: number;
  date: number;
  offset: number;
  dir: boolean;
}

/** Already-compressed formats: deflating them costs time and saves next to nothing. */
const STORED = new Set([
  'png', 'jpg', 'jpeg', 'gif', 'webp', 'avif', 'heic', 'mp4', 'm4v', 'mov', 'webm', 'mkv', 'mp3', 'm4a', 'aac', 'ogg', 'opus',
  'pdf', 'zip', 'gz', 'tgz', 'bz2', 'xz', '7z', 'rar', 'woff', 'woff2', 'ico', 'brotli', 'br', 'zst',
]);

const LIMIT = 0xffffffff;
const MAX_ENTRIES = 0xffff;
const enc = new TextEncoder();

/* -------------------------------------------------------------------------- */
/* Helpers                                                                     */
/* -------------------------------------------------------------------------- */

/** MS-DOS time and date (local time, 2-second resolution, 1980–2107). */
function dosDateTime(d: Date): { time: number; date: number } {
  const y = d.getFullYear();
  if (!Number.isFinite(y) || y < 1980) return { time: 0, date: (0 << 9) | (1 << 5) | 1 };
  const year = Math.min(127, y - 1980);
  return {
    time: (d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2),
    date: (year << 9) | ((d.getMonth() + 1) << 5) | d.getDate(),
  };
}

/** A safe archive path: forward slashes, no drive, no leading slash, no "." or ".." segments. */
export function cleanZipPath(name: string): string {
  const parts = String(name)
    .replace(/\\/g, '/')
    .replace(/^[a-zA-Z]:/, '')
    .split('/')
    .map((s) => s.replace(/[\u0000-\u001f\u007f]/g, '').trim())
    .filter((s) => s && s !== '.' && s !== '..');
  return parts.join('/');
}

const extOf = (name: string) => {
  const base = name.slice(name.lastIndexOf('/') + 1);
  const dot = base.lastIndexOf('.');
  return dot > 0 ? base.slice(dot + 1).toLowerCase() : '';
};

/** Bytes as a part a Blob can hold (a view onto a plain ArrayBuffer). */
const part = (u: Uint8Array): Uint8Array<ArrayBuffer> => (u.buffer instanceof ArrayBuffer ? u as Uint8Array<ArrayBuffer> : new Uint8Array(u));

function toBlob(data: ZipData): Blob {
  if (data instanceof Blob) return data;
  if (typeof data === 'string') return new Blob([enc.encode(data)]);
  if (data instanceof ArrayBuffer) return new Blob([data]);
  return new Blob([part(data)]);
}

/** Read a Blob in chunks (a stream where the browser has one; slices otherwise). */
async function* chunks(blob: Blob): AsyncGenerator<Uint8Array> {
  if (typeof blob.stream === 'function') {
    const reader = blob.stream().getReader();
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) return;
        if (value?.length) yield value;
      }
    } finally {
      reader.releaseLock();
    }
  }
  const step = 4 << 20;
  for (let i = 0; i < blob.size; i += step) yield new Uint8Array(await blob.slice(i, i + step).arrayBuffer());
}

let deflateWorks: boolean | null = null;
/** Whether this browser can deflate (CompressionStream with the raw format). */
export function canDeflate(): boolean {
  if (deflateWorks != null) return deflateWorks;
  try {
    // eslint-disable-next-line no-new
    new CompressionStream('deflate-raw' as CompressionFormat);
    deflateWorks = true;
  } catch {
    deflateWorks = false;
  }
  return deflateWorks;
}

/** CRC and size of a Blob, read once. */
async function scan(blob: Blob): Promise<{ crc: number; size: number }> {
  let crc = 0, size = 0;
  for await (const c of chunks(blob)) { crc = crc32(c, crc); size += c.length; }
  return { crc, size };
}

/** Deflate a Blob, with its CRC and size taken on the way in. */
async function deflate(blob: Blob): Promise<{ crc: number; size: number; out: Blob }> {
  const cs = new CompressionStream('deflate-raw' as CompressionFormat);
  const writer = cs.writable.getWriter();
  const parts: Uint8Array<ArrayBuffer>[] = [];
  const drained = (async () => {
    const reader = cs.readable.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value?.length) parts.push(part(value));
    }
  })();
  let crc = 0, size = 0;
  try {
    for await (const c of chunks(blob)) {
      crc = crc32(c, crc);
      size += c.length;
      await writer.write(part(c));
    }
    await writer.close();
  } catch (e) {
    writer.abort(e).catch(() => undefined);
    await drained.catch(() => undefined);
    throw e;
  }
  await drained;
  return { crc, size, out: new Blob(parts) };
}

/* -------------------------------------------------------------------------- */
/* Writer                                                                      */
/* -------------------------------------------------------------------------- */

export class ZipWriter {
  private parts: Blob[] = [];
  private entries: Entry[] = [];
  private names = new Set<string>();
  private offset = 0;
  private finished = false;
  private readonly date: Date;

  constructor(opts: { date?: Date } = {}) {
    this.date = opts.date ?? new Date();
  }

  /** Files and folders added so far. */
  get count(): number { return this.entries.length; }
  /** Bytes written so far (before the central directory). */
  get size(): number { return this.offset; }

  /** A name not used yet: "a.png", then "a (2).png", "a (3).png" … (case-insensitive, as on macOS and Windows). */
  private unique(name: string): string {
    if (!this.names.has(name.toLowerCase())) return name;
    const slash = name.lastIndexOf('/');
    const dot = name.lastIndexOf('.');
    const cut = dot > slash + 1 ? dot : name.length;
    for (let i = 2; ; i++) {
      const n = `${name.slice(0, cut)} (${i})${name.slice(cut)}`;
      if (!this.names.has(n.toLowerCase())) return n;
    }
  }

  private check(adding: number, nameBytes: number) {
    if (this.finished) throw new Error('The ZIP file is already finished.');
    if (this.entries.length + 1 > MAX_ENTRIES) throw new ZipLimitError('The package would hold more than 65,535 files, the limit of a standard ZIP file. Choose fewer items.');
    // Local header + name + data now, and its central directory record later, must stay under 4 GB.
    const cdSoFar = this.entries.reduce((s, e) => s + 46 + e.name.length, 0);
    if (this.offset + 30 + nameBytes + adding + cdSoFar + 46 + nameBytes + 22 > LIMIT) {
      throw new ZipLimitError('The package would be larger than 4 GB, the limit of a standard ZIP file. Leave out some videos or the largest stills and build it again.');
    }
  }

  /** Add an (empty) folder entry. Folders of files are implied; this is for empty ones. */
  addFolder(path: string): string {
    const clean = cleanZipPath(path);
    if (!clean) throw new Error('A folder needs a name.');
    const name = `${clean}/`;
    if (this.names.has(name.toLowerCase())) return name;
    const nb = enc.encode(name);
    this.check(0, nb.length);
    const { time, date } = dosDateTime(this.date);
    this.write({ name: nb, crc: 0, size: 0, csize: 0, method: 0, time, date, offset: this.offset, dir: true }, null);
    this.names.add(name.toLowerCase());
    return name;
  }

  /** Add a file. Returns what was written (the name may have gained " (2)"). */
  async add(path: string, data: ZipData, opts: ZipAddOptions = {}): Promise<ZipEntryInfo> {
    const clean = cleanZipPath(path);
    if (!clean) throw new Error('A file needs a name.');
    const blob = toBlob(data);
    const name = this.unique(clean);
    const nb = enc.encode(name);
    if (blob.size > LIMIT) throw new ZipLimitError(`${name} is larger than 4 GB, the limit of a standard ZIP file.`);
    this.check(blob.size, nb.length);
    const wantDeflate = (opts.compress ?? !STORED.has(extOf(name))) && blob.size > 0 && canDeflate();
    let crc: number, size: number, body: Blob, method: 0 | 8 = 0;
    if (wantDeflate) {
      const d = await deflate(blob);
      crc = d.crc; size = d.size;
      // Deflate that doesn't shrink the file isn't worth it: store the original instead.
      if (d.out.size < size) { body = d.out; method = 8; } else body = blob;
    } else {
      ({ crc, size } = await scan(blob));
      body = blob;
    }
    // The finished state or the limit may have changed while the data streamed (two adds at once).
    this.check(body.size, nb.length);
    if (this.names.has(name.toLowerCase())) return this.add(path, blob, opts);
    const { time, date } = dosDateTime(opts.date ?? this.date);
    this.write({ name: nb, crc, size, csize: body.size, method, time, date, offset: this.offset, dir: false }, body);
    this.names.add(name.toLowerCase());
    return { name, size, compressedSize: body.size, method: method === 8 ? 'deflate' : 'store' };
  }

  private write(e: Entry, body: Blob | null) {
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true);           // local file header signature
    h.setUint16(4, 20, true);                   // version needed: 2.0 (deflate, folders)
    h.setUint16(6, 0x0800, true);               // flags: bit 11, names are UTF-8
    h.setUint16(8, e.method, true);
    h.setUint16(10, e.time, true);
    h.setUint16(12, e.date, true);
    h.setUint32(14, e.crc, true);
    h.setUint32(18, e.csize, true);
    h.setUint32(22, e.size, true);
    h.setUint16(26, e.name.length, true);
    h.setUint16(28, 0, true);                   // extra field length
    this.parts.push(new Blob([h.buffer, part(e.name)]));
    if (body && body.size) this.parts.push(body);
    this.offset += 30 + e.name.length + e.csize;
    this.entries.push(e);
  }

  /** The finished archive. The writer can't take more files afterwards. */
  finish(comment = ''): Blob {
    if (this.finished) throw new Error('The ZIP file is already finished.');
    this.finished = true;
    const cb = enc.encode(comment).slice(0, 0xffff);
    const cdParts: BlobPart[] = [];
    let cdSize = 0;
    for (const e of this.entries) {
      const c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true);         // central directory header signature
      c.setUint16(4, (3 << 8) | 20, true);      // made by: Unix, spec 2.0 (so the permissions below apply)
      c.setUint16(6, 20, true);                 // version needed
      c.setUint16(8, 0x0800, true);             // flags: UTF-8 names
      c.setUint16(10, e.method, true);
      c.setUint16(12, e.time, true);
      c.setUint16(14, e.date, true);
      c.setUint32(16, e.crc, true);
      c.setUint32(20, e.csize, true);
      c.setUint32(24, e.size, true);
      c.setUint16(28, e.name.length, true);
      c.setUint16(30, 0, true);                 // extra length
      c.setUint16(32, 0, true);                 // comment length
      c.setUint16(34, 0, true);                 // disk number start
      c.setUint16(36, 0, true);                 // internal attributes
      // External attributes: Unix mode in the high word (rw-r--r-- files, rwxr-xr-x folders) and
      // the MS-DOS directory bit for folders.
      c.setUint32(38, e.dir ? ((0o040755 << 16) | 0x10) >>> 0 : (0o100644 << 16) >>> 0, true);
      c.setUint32(42, e.offset, true);
      cdParts.push(c.buffer, part(e.name));
      cdSize += 46 + e.name.length;
    }
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true);         // end of central directory signature
    end.setUint16(4, 0, true);                  // this disk
    end.setUint16(6, 0, true);                  // disk with the central directory
    end.setUint16(8, this.entries.length, true);
    end.setUint16(10, this.entries.length, true);
    end.setUint32(12, cdSize, true);
    end.setUint32(16, this.offset, true);
    end.setUint16(20, cb.length, true);
    const blob = new Blob([...this.parts, ...cdParts, end.buffer, part(cb)], { type: 'application/zip' });
    this.parts = [];
    return blob;
  }
}

/** Zip a list of files in one go. */
export async function zipFiles(files: { name: string; data: ZipData; compress?: boolean }[], comment?: string): Promise<Blob> {
  const zip = new ZipWriter();
  for (const f of files) await zip.add(f.name, f.data, { compress: f.compress });
  return zip.finish(comment);
}
