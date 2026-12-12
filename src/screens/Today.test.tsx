import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { db, ensureSeeded, localDate } from '../db/db';
import Today from './Today';
import type { Item } from '../domain/types';

const blob = new Blob(['x'], { type: 'image/png' });
const it = (id: string, slotId: string, name: string): Item => ({ id, slotId, name, alsoSlotIds: [], seasons: [], original: blob, thumb: blob, cutout: blob, cutoutStatus: 'done', archived: false, createdAt: 1, updatedAt: 1 });

beforeEach(async () => { await db.delete(); await db.open(); await ensureSeeded(); });

test('empty closet shows empty rows, Suggest is harmless, Wear is disabled', async () => {
  render(<Today />);
  expect((await screen.findAllByText('Nothing yet')).length).toBe(10);
  fireEvent.click(screen.getByRole('button', { name: 'Suggest' }));
  expect((screen.getByRole('button', { name: 'Wear this outfit' }) as HTMLButtonElement).disabled).toBe(true);
  expect(await db.logs.count()).toBe(0);
});

test('Wear logs today, and a second Wear replaces it after confirming', async () => {
  await db.items.bulkAdd([it('s1', 'shirt', 'White oxford'), it('p1', 'pants', 'Raw denim'), it('f1', 'shoes', 'White sneakers')]);
  render(<Today />);
  await screen.findByText('White oxford');
  const wear = screen.getByRole('button', { name: 'Wear this outfit' });
  await waitFor(() => expect((wear as HTMLButtonElement).disabled).toBe(false));
  fireEvent.click(wear);
  await waitFor(async () => expect(await db.logs.get(localDate())).toBeTruthy());
  const log = await db.logs.get(localDate());
  expect(log!.picks).toMatchObject({ shirt: 's1', pants: 'p1', shoes: 'f1' });
  expect(await db.affinity.count()).toBeGreaterThan(0);

  const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);
  await screen.findByRole('button', { name: 'Wear this outfit' }, { timeout: 3000 });
  fireEvent.click(screen.getByRole('button', { name: 'Wear this outfit' }));
  await waitFor(() => expect(confirmSpy).toHaveBeenCalled());
  expect(await db.logs.count()).toBe(1);
});
