import { db, getSettings, patchSettings } from '../db/db';
import { commitDeltas } from '../db/affinity';
import { applyLog } from './learn';
import { ZipWriter, ZipFormatError, entryBlob, entryText, readEntries } from './zip';
import type { Affinity, Item, OutfitLog, Slot } from './types';

export class BackupError extends Error {}

type FileRefs = { original: string; thumb: string; cutout?: string };
type ItemRow = Omit<Item, 'original' | 'thumb' | 'cutout'> & { files: FileRefs };
interface Manifest { app: 'wardrobe'; version: 1; exportedAt: number; slots: Slot[]; items: ItemRow[]; logs: OutfitLog[]; affinity: Affinity[] }

const ext = (t: string) => (t === 'image/png' ? 'png' : t === 'image/webp' ? 'webp' : 'jpg');
const typeFor = (name: string) => (name.endsWith('.png') ? 'image/png' : name.endsWith('.webp') ? 'image/webp' : 'image/jpeg');

/** Zip of everything: wardrobe.json plus every image. Photos stay as Blobs; nothing big is copied. */
export async function exportBackup(): Promise<Blob> {
  const zip = new ZipWriter();
  const [slots, logs, affinity] = await Promise.all([db.slots.toArray(), db.logs.toArray(), db.affinity.toArray()]);
  const rows: ItemRow[] = [];
  for (const id of await db.items.toCollection().primaryKeys()) {
    const it = await db.items.get(id);
    if (!it) continue;
    const { original, thumb, cutout, ...rest } = it;
    const files: FileRefs = { original: `img/${id}-original.${ext(original.type)}`, thumb: `img/${id}-thumb.${ext(thumb.type)}` };
    await zip.add(files.original, original);
    await zip.add(files.thumb, thumb);
    if (cutout) { files.cutout = `img/${id}-cutout.${ext(cutout.type)}`; await zip.add(files.cutout, cutout); }
    rows.push({ ...rest, files });
  }
  const manifest: Manifest = { app: 'wardrobe', version: 1, exportedAt: Date.now(), slots, items: rows, logs, affinity };
  await zip.add('wardrobe.json', new TextEncoder().encode(JSON.stringify(manifest)));
  return zip.finish();
}

/**
 * Restore from a backup zip. Everything is checked before anything is written.
 * replace: the phone ends up exactly like the backup.
 * merge: only adds what the phone doesn't have yet; never overwrites newer data.
 */
export async function importBackup(file: Blob, mode: 'merge' | 'replace'): Promise<{ items: number; logs: number }> {
  try {
    const entries = await readEntries(file);
    const me = entries.get('wardrobe.json');
    if (!me) throw new BackupError('This isn’t a Wardrobe backup.');
    let m: Manifest;
    try { m = JSON.parse(await entryText(file, me)); } catch (e) { if (e instanceof ZipFormatError) throw e; throw new BackupError('This backup file is damaged.'); }
    if (m?.app !== 'wardrobe' || m.version !== 1 || !Array.isArray(m.items) || !Array.isArray(m.logs) || !Array.isArray(m.slots)) {
      throw new BackupError('This backup was made by a different app or version.');
    }
    const blob = async (name: string | undefined) => {
      if (!name) return undefined;
      const e = entries.get(name);
      if (!e) throw new BackupError(`This backup is missing ${name}.`);
      return entryBlob(file, e, typeFor(name));
    };
    const items: Item[] = [];
    for (const { files: f, ...rest } of m.items) {
      if (!rest.id || !rest.slotId || !f?.original || !f?.thumb) throw new BackupError('This backup is missing photos.');
      items.push({
        ...rest, alsoSlotIds: rest.alsoSlotIds ?? [], seasons: rest.seasons ?? [], archived: !!rest.archived,
        createdAt: rest.createdAt ?? Date.now(), updatedAt: rest.updatedAt ?? Date.now(),
        original: (await blob(f.original))!, thumb: (await blob(f.thumb))!, cutout: await blob(f.cutout),
      } as Item);
    }

    let added = { items: items.length, logs: m.logs.length };
    await db.transaction('rw', [db.items, db.logs, db.affinity, db.slots], async () => {
      if (mode === 'replace') {
        await Promise.all([db.items.clear(), db.logs.clear(), db.affinity.clear(), db.slots.clear()]);
        if (m.slots.length) await db.slots.bulkAdd(m.slots);
        await db.items.bulkAdd(items);
        await db.logs.bulkAdd(m.logs);
        await db.affinity.bulkAdd(m.affinity ?? []);
        return;
      }
      const missing = async <T,>(rows: T[], key: (r: T) => string, has: (keys: string[]) => Promise<unknown[]>) => {
        const found = await has(rows.map(key));
        return rows.filter((_, i) => !found[i]);
      };
      const newSlots = await missing(m.slots, (s) => s.id, (k) => db.slots.bulkGet(k));
      const newItems = await missing(items, (i) => i.id, (k) => db.items.bulkGet(k));
      const newLogs = await missing(m.logs, (l) => l.date, (k) => db.logs.bulkGet(k));
      await db.slots.bulkAdd(newSlots);
      await db.items.bulkAdd(newItems);
      await db.logs.bulkAdd(newLogs);
      for (const l of newLogs) await commitDeltas(applyLog(undefined, l));
      added = { items: newItems.length, logs: newLogs.length };
    });
    return added;
  } catch (e) {
    if (e instanceof BackupError) throw e;
    if (e instanceof ZipFormatError) throw new BackupError('This backup file is damaged or incomplete.');
    throw new BackupError('This backup file is damaged.');
  }
}

export async function markBackedUp(): Promise<void> {
  await getSettings();
  await patchSettings({ lastBackupAt: Date.now(), itemsSinceBackup: 0 });
}
