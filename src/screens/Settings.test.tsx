import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { db, ensureSeeded } from '../db/db';
import Settings from './Settings';

beforeEach(async () => { await db.delete(); await db.open(); await ensureSeeded(); });

test('export prepares the file first, then shares it straight from the tap', async () => {
  const share = vi.fn(async () => {});
  Object.assign(navigator, { canShare: () => true, share });
  render(<Settings />);
  fireEvent.click(await screen.findByRole('button', { name: 'Export backup' }));
  const shareBtn = await screen.findByRole('button', { name: 'Share backup' });
  expect(share).not.toHaveBeenCalled();
  fireEvent.click(shareBtn);
  expect(share).toHaveBeenCalledTimes(1); // synchronously inside the tap
  await waitFor(async () => expect((await db.settings.get('settings'))?.lastBackupAt).toBeTruthy());
});

test('a refused share keeps the file ready instead of reporting failure', async () => {
  const share = vi.fn(async () => { throw new DOMException('no gesture', 'NotAllowedError'); });
  Object.assign(navigator, { canShare: () => true, share });
  render(<Settings />);
  fireEvent.click(await screen.findByRole('button', { name: 'Export backup' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Share backup' }));
  expect(await screen.findByText('Tap Share backup again to save it.')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Share backup' })).toBeTruthy();
  expect((await db.settings.get('settings'))?.lastBackupAt).toBeUndefined();
});
