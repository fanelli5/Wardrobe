import { inflateSync } from 'fflate';

/**
 * Minimal ZIP writer and reader for backups. Entries are stored uncompressed (photos are
 * already compressed), and file contents stay as Blobs, so a closet of hundreds of photos
 * is never copied into memory at once.
 */

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(data: Uint8Array, crc = 0): number {
  let c = ~crc >>> 0;
  for (let i = 0; i < data.length; i++) c = CRC_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  return ~c >>> 0;
}

const enc = new TextEncoder();
const dec = new TextDecoder();

export class ZipWriter {
  private parts: BlobPart[] = [];
  private central: Uint8Array[] = [];
  private offset = 0;
  private count = 0;

  /** Adds one file. Reads the data once to compute its checksum, then keeps only the Blob. */
  async add(name: string, data: Blob | Uint8Array): Promise<void> {
    const isBytes = ArrayBuffer.isView(data); // instanceof fails across realms
    const blob = isBytes ? new Blob([data as BlobPart]) : (data as Blob);
    const bytes = isBytes ? (data as Uint8Array) : new Uint8Array(await blob.arrayBuffer());
    const crc = crc32(bytes);
    const size = blob.size;
    const nm = enc.encode(name);
    const local = new Uint8Array(30 + nm.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true); lv.setUint16(4, 20, true); lv.setUint16(6, 0x0800, true); lv.setUint16(8, 0, true);
    lv.setUint16(10, 0, true); lv.setUint16(12, 0x21, true); lv.setUint32(14, crc, true); lv.setUint32(18, size, true); lv.setUint32(22, size, true);
    lv.setUint16(26, nm.length, true); lv.setUint16(28, 0, true); local.set(nm, 30);
    const cd = new Uint8Array(46 + nm.length);
    const cv = new DataView(cd.buffer);
    cv.setUint32(0, 0x02014b50, true); cv.setUint16(4, 20, true); cv.setUint16(6, 20, true); cv.setUint16(8, 0x0800, true); cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true); cv.setUint16(14, 0x21, true); cv.setUint32(16, crc, true); cv.setUint32(20, size, true); cv.setUint32(24, size, true);
    cv.setUint16(28, nm.length, true); cv.setUint32(42, this.offset, true); cd.set(nm, 46);
    this.parts.push(local, blob);
    this.central.push(cd);
    this.offset += local.length + size;
    this.count++;
  }

  finish(type = 'application/zip'): Blob {
    const cdSize = this.central.reduce((n, c) => n + c.length, 0);
    const end = new Uint8Array(22);
    const ev = new DataView(end.buffer);
    ev.setUint32(0, 0x06054b50, true); ev.setUint16(8, this.count, true); ev.setUint16(10, this.count, true);
    ev.setUint32(12, cdSize, true); ev.setUint32(16, this.offset, true);
    return new Blob([...this.parts, ...(this.central as BlobPart[]), end], { type });
  }
}

export class ZipFormatError extends Error {}

export interface ZipEntry { name: string; method: number; csize: number; localOffset: number }

async function bytes(file: Blob, start: number, end: number): Promise<Uint8Array> {
  if (start < 0 || end > file.size || start > end) throw new ZipFormatError('out of range');
  return new Uint8Array(await file.slice(start, end).arrayBuffer());
}

/** Lists a zip's files from its central directory without reading their contents. */
export async function readEntries(file: Blob): Promise<Map<string, ZipEntry>> {
  const tailLen = Math.min(file.size, 22 + 65535);
  const tail = await bytes(file, file.size - tailLen, file.size);
  const tv = new DataView(tail.buffer, tail.byteOffset, tail.byteLength);
  let eocd = -1;
  for (let i = tail.length - 22; i >= 0; i--) if (tv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new ZipFormatError('no end record');
  const count = tv.getUint16(eocd + 10, true);
  const cdSize = tv.getUint32(eocd + 12, true);
  const cdOff = tv.getUint32(eocd + 16, true);
  const cd = await bytes(file, cdOff, cdOff + cdSize);
  const v = new DataView(cd.buffer, cd.byteOffset, cd.byteLength);
  const out = new Map<string, ZipEntry>();
  let p = 0;
  for (let i = 0; i < count; i++) {
    if (p + 46 > cd.length || v.getUint32(p, true) !== 0x02014b50) throw new ZipFormatError('bad directory');
    const method = v.getUint16(p + 10, true);
    const csize = v.getUint32(p + 20, true);
    const nl = v.getUint16(p + 28, true), el = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true);
    const localOffset = v.getUint32(p + 42, true);
    const name = dec.decode(cd.subarray(p + 46, p + 46 + nl));
    out.set(name, { name, method, csize, localOffset });
    p += 46 + nl + el + cl;
  }
  return out;
}

/** Contents of one entry: a slice of the file when stored, inflated bytes when deflated. */
export async function entryBlob(file: Blob, e: ZipEntry, type = ''): Promise<Blob> {
  const lh = await bytes(file, e.localOffset, e.localOffset + 30);
  const lv = new DataView(lh.buffer, lh.byteOffset, lh.byteLength);
  if (lv.getUint32(0, true) !== 0x04034b50) throw new ZipFormatError('bad local header');
  const start = e.localOffset + 30 + lv.getUint16(26, true) + lv.getUint16(28, true);
  const end = start + e.csize;
  if (end > file.size) throw new ZipFormatError('truncated');
  if (e.method === 0) return file.slice(start, end, type);
  if (e.method === 8) return new Blob([inflateSync(await bytes(file, start, end)) as BlobPart], { type });
  throw new ZipFormatError(`unsupported compression ${e.method}`);
}

export async function entryText(file: Blob, e: ZipEntry): Promise<string> {
  return dec.decode(new Uint8Array(await (await entryBlob(file, e)).arrayBuffer()));
}
