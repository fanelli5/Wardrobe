import { db, ensureSeeded, localDate } from './db';

beforeEach(async () => { await db.delete(); await db.open(); });

test('ensureSeeded creates the 12 default slots in body order', async () => {
  await ensureSeeded();
  const slots = await db.slots.orderBy('order').toArray();
  expect(slots.map((s) => s.name)).toEqual(['Hat', 'Sunglasses', 'Coat', 'Jacket', 'Sweatshirt', 'Overshirt', 'Sweater', 'Shirt', 'Watch', 'Belt', 'Pants', 'Shoes']);
  expect(slots.filter((s) => s.core).map((s) => s.id)).toEqual(['shirt', 'pants', 'shoes']);
});

test('ensureSeeded is idempotent and creates settings once', async () => {
  await ensureSeeded();
  await ensureSeeded();
  expect(await db.slots.count()).toBe(12);
  const s = await db.settings.get('settings');
  expect(s?.units).toBe('F');
  expect(s?.itemsSinceBackup).toBe(0);
});

test('localDate uses the local calendar day', () => {
  expect(localDate(new Date(2026, 11, 12, 23, 30))).toBe('2026-12-12');
  expect(localDate(new Date(2026, 0, 3, 0, 5))).toBe('2026-01-03');
});

// The 10 slots an install from before the mid-layer update has.
const OLD_SLOTS = ['hat', 'sunglasses', 'coat', 'jacket', 'shirt', 'watch', 'belt', 'pants', 'socks', 'shoes']
  .map((id, order) => ({ id, name: id[0].toUpperCase() + id.slice(1), order, hidden: false, isCustom: false, core: ['shirt', 'pants', 'shoes'].includes(id) }));

async function oldInstall() {
  const slots = OLD_SLOTS.map((s) => ({ ...s }));
  slots[0] = { ...slots[0], hidden: true }; // hat hidden
  slots[4] = { ...slots[4], name: 'Tee' }; // shirt renamed
  await db.slots.bulkAdd(slots);
  await db.slots.add({ id: 'custom-ab', name: 'Bag', order: 10, hidden: false, isCustom: true, core: false });
  await db.settings.add({ id: 'settings', units: 'C', itemsSinceBackup: 7, installHintSeen: true });
  const blob = new Blob(['img']);
  await db.items.add({ id: 'i1', slotId: 'shirt', alsoSlotIds: [], seasons: [], original: blob, thumb: blob, cutoutStatus: 'done', archived: false, createdAt: 1, updatedAt: 1 });
  await db.logs.add({ date: '2026-12-11', picks: { shirt: 'i1' }, weather: null } as never);
  await db.affinity.add({ key: 'i1|x', value: 2 } as never);
}

test('upgrading an existing install adds only the 3 new slots and changes nothing else', async () => {
  await oldInstall();
  const before = { slots: await db.slots.toArray(), items: await db.items.toArray(), logs: await db.logs.toArray(), affinity: await db.affinity.toArray(), settings: await db.settings.toArray() };
  await ensureSeeded();
  const after = await db.slots.toArray();
  expect(after).toHaveLength(14);
  for (const s of before.slots) expect(after.find((a) => a.id === s.id)).toEqual(s);
  expect(await db.items.toArray()).toEqual(before.items);
  expect(await db.logs.toArray()).toEqual(before.logs);
  expect(await db.affinity.toArray()).toEqual(before.affinity);
  expect(await db.settings.toArray()).toEqual(before.settings);
  const ordered = (await db.slots.orderBy('order').toArray()).map((s) => s.id);
  expect(ordered.slice(3, 8)).toEqual(['jacket', 'sweatshirt', 'overshirt', 'sweater', 'shirt']);
  const added = after.filter((s) => ['sweatshirt', 'overshirt', 'sweater'].includes(s.id));
  for (const s of added) expect(s).toMatchObject({ hidden: false, isCustom: false, core: false });
});

test('the upgrade is idempotent', async () => {
  await oldInstall();
  await ensureSeeded();
  await ensureSeeded();
  expect(await db.slots.count()).toBe(14);
});

test('new slots follow Jacket wherever the person moved it', async () => {
  await db.slots.bulkAdd(OLD_SLOTS.map((s) => (s.id === 'jacket' ? { ...s, order: 9 } : s.id === 'shoes' ? { ...s, order: 3 } : { ...s })));
  await ensureSeeded();
  const ordered = (await db.slots.orderBy('order').toArray()).map((s) => s.id);
  expect(ordered.slice(-4)).toEqual(['jacket', 'sweatshirt', 'overshirt', 'sweater']);
});

test('a slot the person already added with the same name is not duplicated', async () => {
  await db.slots.bulkAdd(OLD_SLOTS.map((s) => ({ ...s })));
  await db.slots.add({ id: 'custom-hd', name: ' sweatshirt ', order: 10, hidden: false, isCustom: true, core: false });
  await ensureSeeded();
  const names = (await db.slots.toArray()).map((s) => s.name.trim().toLowerCase());
  expect(names.filter((n) => n === 'sweatshirt')).toHaveLength(1);
  expect(await db.slots.get('sweatshirt')).toBeUndefined();
  expect(await db.slots.get('sweater')).toBeDefined();
});

import Dexie from 'dexie';

/** Write a database the way version 1 of the app left it, then reopen it with the current app. */
async function asVersion1(fill: (old: Dexie) => Promise<void>) {
  db.close();
  await Dexie.delete('wardrobe');
  const old = new Dexie('wardrobe');
  old.version(1).stores({ slots: 'id, order', items: 'id, slotId, *alsoSlotIds, archived, createdAt, cutoutStatus', logs: 'date', affinity: 'key', settings: 'id' });
  await old.open();
  await fill(old);
  old.close();
  await db.open();
}

const blob = () => new Blob(['img']);
const baseItem = (id: string, slotId: string, alsoSlotIds: string[] = []) =>
  ({ id, slotId, alsoSlotIds, seasons: [], original: blob(), thumb: blob(), cutoutStatus: 'done', archived: false, createdAt: 1, updatedAt: 1 });

test('upgrade removes an empty Socks slot and keeps everything else', async () => {
  await asVersion1(async (old) => {
    await old.table('slots').bulkAdd(OLD_SLOTS);
    await old.table('items').add(baseItem('i1', 'shirt'));
    await old.table('logs').add({ date: '2026-12-11', picks: { shirt: 'i1', socks: null } });
    await old.table('settings').add({ id: 'settings', units: 'F', itemsSinceBackup: 3, installHintSeen: true });
  });
  await ensureSeeded();
  expect(await db.slots.get('socks')).toBeUndefined();
  expect(await db.items.get('i1')).toBeDefined();
  expect((await db.logs.get('2026-12-11'))?.picks.shirt).toBe('i1');
  expect((await db.settings.get('settings'))?.itemsSinceBackup).toBe(3);
});

test('upgrade hides Socks instead of deleting it when socks are saved, and stays hidden by choice only', async () => {
  await asVersion1(async (old) => {
    await old.table('slots').bulkAdd(OLD_SLOTS);
    await old.table('items').add(baseItem('sk', 'socks'));
  });
  await ensureSeeded();
  expect(await db.slots.get('socks')).toMatchObject({ hidden: true });
  expect(await db.items.get('sk')).toBeDefined();
  await db.slots.update('socks', { hidden: false });
  await ensureSeeded();
  expect(await db.slots.get('socks')).toMatchObject({ hidden: false });
});

test('upgrade keeps Socks hidden when an item only lists it as an extra slot', async () => {
  await asVersion1(async (old) => {
    await old.table('slots').bulkAdd(OLD_SLOTS);
    await old.table('items').add(baseItem('x', 'shirt', ['socks']));
  });
  await ensureSeeded();
  expect(await db.slots.get('socks')).toMatchObject({ hidden: true });
});

test('live views re-read items from storage after a save instead of reusing cached photo blobs', () => {
  // Safari can leave a cached Blob pointing at storage a save has replaced, which shows as a "?" image
  // until the app restarts. With Dexie's live-query cache off, views always read fresh blobs.
  expect((db as unknown as { _options: { cache?: string } })._options.cache).toBe('disabled');
});
