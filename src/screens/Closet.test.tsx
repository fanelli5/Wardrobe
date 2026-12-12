import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { db, ensureSeeded } from '../db/db';
import Closet from './Closet';
import type { Item } from '../domain/types';

const blob = new Blob(['x'], { type: 'image/jpeg' });
const it = (id: string, slotId: string, name: string): Item => ({ id, slotId, name, alsoSlotIds: [], seasons: [], original: blob, thumb: blob, cutoutStatus: 'done', archived: false, createdAt: 1, updatedAt: 1 });

beforeEach(async () => {
  await db.delete(); await db.open(); await ensureSeeded();
  await db.items.bulkAdd([it('a', 'shirt', 'White oxford'), it('b', 'shirt', 'Denim shirt'), it('c', 'pants', 'Raw denim')]);
  await db.logs.add({ date: '2026-12-01', picks: { shirt: 'a', pants: 'c' }, source: 'manual' });
});

test('groups items by slot with counts and wear counts', async () => {
  render(<Closet />);
  const shirts = await screen.findByRole('region', { name: 'Shirts' });
  expect(within(shirts).getByText('2')).toBeTruthy();
  expect(within(shirts).getByText('White oxford')).toBeTruthy();
  expect(within(shirts).getByText('Worn once')).toBeTruthy();
  expect(within(shirts).getByText('Never worn')).toBeTruthy();
  expect(screen.getByText('3 items')).toBeTruthy();
});

test('filter pill shows only that slot', async () => {
  render(<Closet />);
  await screen.findByText('Raw denim');
  fireEvent.click(screen.getByRole('button', { name: 'Shirts' }));
  await waitFor(() => expect(screen.queryByText('Raw denim')).toBeNull());
  expect(screen.getByText('Denim shirt')).toBeTruthy();
});

test('empty closet invites adding the first item', async () => {
  await db.items.clear();
  render(<Closet />);
  expect(await screen.findByText('Your closet is empty')).toBeTruthy();
});
