import { exportBackup, importBackup, BackupError } from './backup';
import { db, ensureSeeded } from '../db/db';
import { zipSync, strToU8 } from 'fflate';
import type { Item } from './types';

const bytes = async (b?: Blob) => (b ? Array.from(new Uint8Array(await b.arrayBuffer())) : undefined);
const item = (id: string, withCutout: boolean): Item => ({
  id, slotId: 'shirt', alsoSlotIds: ['jacket'], name: `Item ${id}`, seasons: ['winter'], warmth: 'medium',
  original: new Blob([new Uint8Array([1, 2, 3, id.length])], { type: 'image/jpeg' }),
  thumb: new Blob([new Uint8Array([9, 9])], { type: 'image/png' }),
  cutout: withCutout ? new Blob([new Uint8Array([7, 7, 7])], { type: 'image/png' }) : undefined,
  cutoutStatus: withCutout ? 'done' : 'pending', archived: false, createdAt: 5, updatedAt: 6,
});

beforeEach(async () => {
  await db.delete(); await db.open(); await ensureSeeded();
  await db.items.bulkAdd([item('a', true), item('bb', false)]);
  await db.logs.add({ date: '2026-12-01', picks: { shirt: 'a' }, source: 'manual' });
  await db.affinity.add({ key: 'p:a|bb', score: 3 });
  await db.slots.update('hat', { name: 'Cap' });
});

test('export then replace-import restores identical data', async () => {
  const before = { items: await db.items.orderBy('id').toArray(), logs: await db.logs.toArray(), aff: await db.affinity.toArray(), slots: await db.slots.toArray() };
  const zip = await exportBackup();
  await db.items.clear(); await db.logs.clear(); await db.affinity.clear(); await db.slots.clear();
  const r = await importBackup(zip, 'replace');
  expect(r).toEqual({ items: 2, logs: 1 });
  const after = await db.items.orderBy('id').toArray();
  for (let i = 0; i < before.items.length; i++) {
    const { original, thumb, cutout, ...rest } = before.items[i];
    const { original: o2, thumb: t2, cutout: c2, ...rest2 } = after[i];
    expect(rest2).toEqual(rest);
    expect(await bytes(o2)).toEqual(await bytes(original));
    expect(await bytes(t2)).toEqual(await bytes(thumb));
    expect(await bytes(c2)).toEqual(await bytes(cutout));
    expect(o2.type).toBe('image/jpeg');
  }
  expect(await db.logs.toArray()).toEqual(before.logs);
  expect(await db.affinity.toArray()).toEqual(before.aff);
  expect((await db.slots.get('hat'))?.name).toBe('Cap');
});

test('a file that is not a zip is rejected and nothing changes', async () => {
  await expect(importBackup(new Blob(['hello']), 'replace')).rejects.toBeInstanceOf(BackupError);
  expect(await db.items.count()).toBe(2);
});

test('a zip without wardrobe.json is rejected and nothing changes', async () => {
  const z = zipSync({ 'other.txt': strToU8('x') });
  await expect(importBackup(new Blob([z]), 'replace')).rejects.toBeInstanceOf(BackupError);
  expect(await db.items.count()).toBe(2);
});

test('a backup missing an image file is rejected', async () => {
  const z = zipSync({ 'wardrobe.json': strToU8(JSON.stringify({ app: 'wardrobe', version: 1, slots: [], logs: [], affinity: [], items: [{ id: 'x', slotId: 'shirt', files: { original: 'img/x-original.jpg', thumb: 'img/x-thumb.png' } }] })) });
  await expect(importBackup(new Blob([z]), 'merge')).rejects.toBeInstanceOf(BackupError);
  expect(await db.items.count()).toBe(2);
});

test('merge keeps existing items and adds new ones', async () => {
  const zip = await exportBackup();
  await db.items.delete('bb');
  await db.items.add({ ...item('c', true) });
  await importBackup(zip, 'merge');
  expect((await db.items.toCollection().primaryKeys()).sort()).toEqual(['a', 'bb', 'c']);
});
