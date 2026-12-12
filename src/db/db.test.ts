import { db, ensureSeeded, localDate } from './db';

beforeEach(async () => { await db.delete(); await db.open(); });

test('ensureSeeded creates the 10 default slots in body order', async () => {
  await ensureSeeded();
  const slots = await db.slots.orderBy('order').toArray();
  expect(slots.map((s) => s.name)).toEqual(['Hat', 'Sunglasses', 'Coat', 'Jacket', 'Shirt', 'Watch', 'Belt', 'Pants', 'Socks', 'Shoes']);
  expect(slots.filter((s) => s.core).map((s) => s.id)).toEqual(['shirt', 'pants', 'shoes']);
});

test('ensureSeeded is idempotent and creates settings once', async () => {
  await ensureSeeded();
  await ensureSeeded();
  expect(await db.slots.count()).toBe(10);
  const s = await db.settings.get('settings');
  expect(s?.units).toBe('F');
  expect(s?.itemsSinceBackup).toBe(0);
});

test('localDate uses the local calendar day', () => {
  expect(localDate(new Date(2026, 11, 12, 23, 30))).toBe('2026-12-12');
  expect(localDate(new Date(2026, 0, 3, 0, 5))).toBe('2026-01-03');
});
