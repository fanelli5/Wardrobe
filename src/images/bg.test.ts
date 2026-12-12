import { db, ensureSeeded } from '../db/db';
import { processPending } from './bg';
import type { Item } from '../domain/types';

const blob = new Blob(['not an image'], { type: 'image/jpeg' });
const item = (id: string, cutoutAttempts?: number): Item => ({ id, slotId: 'shirt', alsoSlotIds: [], seasons: [], original: blob, thumb: blob, cutoutStatus: 'pending', cutoutAttempts, archived: false, createdAt: 1, updatedAt: 1 });

beforeEach(async () => { await db.delete(); await db.open(); await ensureSeeded(); });

test('an item whose earlier attempts never finished is marked failed instead of retried', async () => {
  await db.items.add(item('crashy', 2));
  await processPending();
  expect((await db.items.get('crashy'))?.cutoutStatus).toBe('failed');
});

test('the attempt is recorded before running, and a first failure stays pending for a retry', async () => {
  await db.items.add(item('once'));
  await processPending();
  const it = await db.items.get('once');
  expect(it?.cutoutAttempts).toBe(1);
  expect(it?.cutoutStatus).toBe('pending');
});

test('a second failure marks the item failed', async () => {
  await db.items.add(item('twice', 1));
  await processPending();
  expect((await db.items.get('twice'))?.cutoutStatus).toBe('failed');
});
