import { render, screen, fireEvent } from '@testing-library/react';
import App from './App';

test('shows the four tabs and switches to Closet', () => {
  render(<App />);
  for (const t of ['Today', 'Closet', 'History', 'Settings']) {
    expect(screen.getByRole('tab', { name: t })).toBeTruthy();
  }
  fireEvent.click(screen.getByRole('tab', { name: 'Closet' }));
  expect(screen.getByRole('heading', { level: 1, name: 'Closet' })).toBeTruthy();
});

test('the outfit being built survives a trip to another tab', async () => {
  const { db, ensureSeeded } = await import('./db/db');
  const { resetDraft } = await import('./app/draft');
  resetDraft(); await db.delete(); await db.open(); await ensureSeeded();
  const blob = new Blob(['x'], { type: 'image/png' });
  await db.items.bulkAdd(['s1', 's2'].map((id) => ({ id, slotId: 'shirt', name: id, alsoSlotIds: [], seasons: [], original: blob, thumb: blob, cutoutStatus: 'done' as const, archived: false, createdAt: 1, updatedAt: 1 })));
  render(<App />);
  const keep = await screen.findByRole('button', { name: 'Keep shirt' });
  fireEvent.click(keep);
  fireEvent.click(screen.getByRole('tab', { name: 'Closet' }));
  fireEvent.click(screen.getByRole('tab', { name: 'Today' }));
  expect((await screen.findByRole('button', { name: 'Keep shirt' })).getAttribute('aria-pressed')).toBe('true');
});
