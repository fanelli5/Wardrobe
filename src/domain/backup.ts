import { Unzip, UnzipPassThrough, Zip, ZipPassThrough, strFromU8, strToU8 } from 'fflate';
import { db, getSettings, patchSettings } from '../db/db';
import type { Affinity, Item, OutfitLog, Slot } from './types';

export class BackupError extends Error {}

type FileRefs = { original: string; thumb: string; cutout?: string };
type ItemRow = Omit<Item, 'original' | 'thumb' | 'cutout'> & { files: FileRefs; types?: Record<string, string> };
interface Manifest { app: 'wardrobe'; version: 1; exportedAt: number; slots: Slot[]; items: ItemRow[]; logs: OutfitLog[]; affinity: Affinity[] }

const ext = (t: string) => (t === 'image/png' ? 'png' : t === 'image/webp' ? 'webp' : 'jpg');
const typeFor = (name: string) => (name.endsWith('.png') ? 'image/png' : name.endsWith('.webp') ? 'image/webp' : 'image/jpeg');

/** Zip of everything: wardrobe.json plus every image, written one item at a time. */
export async function exportBackup(): Promise<Blob> {
  const parts: Uint8Array[] = [];
  let fail: Error | null = null;
  const zip = new Zip((err, chunk) => { if (err) fail = err; else parts.push(chunk); });
  const add = async (name: string, data: Uint8Array) => {
    const f = new ZipPassThrough(name);
    zip.add(f);
    f.push(data, true);
  };

  const [slots, logs, affinity] = await Promise.all([db.slots.toArray(), db.logs.toArray(), db.affinity.toArray()]);
  const rows: ItemRow[] = [];
  const keys = await db.items.toCollection().primaryKeys();
  for (const id of keys) {
    const it = await db.items.get(id);
    if (!it) continue;
    const { original, thumb, cutout, ...rest } = it;
    const files: FileRefs = { original: `img/${id}-original.${ext(original.type)}`, thumb: `img/${id}-thumb.${ext(thumb.type)}` };
    await add(files.original, new Uint8Array(await original.arrayBuffer()));
    await add(files.thumb, new Uint8Array(await thumb.arrayBuffer()));
    if (cutout) { files.cutout = `img/${id}-cutout.${ext(cutout.type)}`; await add(files.cutout, new Uint8Array(await cutout.arrayBuffer())); }
    rows.push({ ...rest, files });
  }
  const manifest: Manifest = { app: 'wardrobe', version: 1, exportedAt: Date.now(), slots, items: rows, logs, affinity };
  await add('wardrobe.json', strToU8(JSON.stringify(manifest)));
  zip.end();
  if (fail) throw fail;
  return new Blob(parts as BlobPart[], { type: 'application/zip' });
}

async function readZip(file: Blob): Promise<Map<string, Uint8Array>> {
  const files = new Map<string, Uint8Array>();
  const pending: Promise<void>[] = [];
  let bad: unknown = null;
  const un = new Unzip((f) => {
    pending.push(new Promise((res) => {
      const chunks: Uint8Array[] = [];
      f.ondata = (err, d, final) => {
        if (err) { bad = err; res(); return; }
        chunks.push(d);
        if (final) {
          const len = chunks.reduce((n, c) => n + c.length, 0);
          const out = new Uint8Array(len);
          let o = 0;
          for (const c of chunks) { out.set(c, o); o += c.length; }
          files.set(f.name, out);
          res();
        }
      };
      f.start();
    }));
  });
  un.register(UnzipPassThrough);
  const STEP = 4 * 1024 * 1024;
  try {
    for (let i = 0; i < file.size; i += STEP) {
      const buf = new Uint8Array(await file.slice(i, i + STEP).arrayBuffer());
      un.push(buf, i + STEP >= file.size);
    }
    if (file.size === 0) un.push(new Uint8Array(0), true);
  } catch (e) { bad = e; }
  await Promise.all(pending);
  if (bad) throw new BackupError('This backup file is damaged.');
  return files;
}

/** Restore from a backup zip. Everything is checked before anything is written. */
export async function importBackup(file: Blob, mode: 'merge' | 'replace'): Promise<{ items: number; logs: number }> {
  const files = await readZip(file);
  const raw = files.get('wardrobe.json');
  if (!raw) throw new BackupError('This isn’t a Wardrobe backup.');
  let m: Manifest;
  try { m = JSON.parse(strFromU8(raw)); } catch { throw new BackupError('This backup file is damaged.'); }
  if (m?.app !== 'wardrobe' || m.version !== 1 || !Array.isArray(m.items) || !Array.isArray(m.logs) || !Array.isArray(m.slots)) {
    throw new BackupError('This backup was made by a different app or version.');
  }
  const blob = (name: string | undefined) => {
    if (!name) return undefined;
    const d = files.get(name);
    if (!d) throw new BackupError(`This backup is missing ${name}.`);
    return new Blob([d as BlobPart], { type: typeFor(name) });
  };
  const items: Item[] = m.items.map(({ files: f, types: _t, ...rest }) => {
    if (!f?.original || !f?.thumb) throw new BackupError('This backup is missing photos.');
    return { ...rest, alsoSlotIds: rest.alsoSlotIds ?? [], seasons: rest.seasons ?? [], original: blob(f.original)!, thumb: blob(f.thumb)!, cutout: blob(f.cutout) } as Item;
  });

  await db.transaction('rw', [db.items, db.logs, db.affinity, db.slots], async () => {
    if (mode === 'replace') await Promise.all([db.items.clear(), db.logs.clear(), db.affinity.clear(), db.slots.clear()]);
    if (m.slots.length) await db.slots.bulkPut(m.slots);
    await db.items.bulkPut(items);
    await db.logs.bulkPut(m.logs);
    await db.affinity.bulkPut(m.affinity ?? []);
  });
  return { items: items.length, logs: m.logs.length };
}

export async function markBackedUp(): Promise<void> {
  await getSettings();
  await patchSettings({ lastBackupAt: Date.now(), itemsSinceBackup: 0 });
}
