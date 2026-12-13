import { render, screen } from '@testing-library/react';
import { DetailFields, type Fields } from './ItemFields';
import { DEFAULT_SLOTS } from '../db/seed';

test('item details no longer ask for warmth', () => {
  const f: Fields = { slotId: 'shirt', alsoSlotIds: [], name: '', color: '', seasons: [], notes: '', occasions: [] };
  render(<DetailFields slots={DEFAULT_SLOTS} f={f} set={() => {}} startOpen />);
  expect(screen.queryByText('Warmth')).toBeNull();
  expect(screen.getByText('Color')).toBeTruthy();
});

test('item details offer Good for occasions, without Everyday', () => {
  const set = vi.fn();
  const f: Fields = { slotId: 'shirt', alsoSlotIds: [], name: '', color: '', seasons: [], notes: '', occasions: [] };
  render(<DetailFields slots={DEFAULT_SLOTS} f={f} set={set} startOpen />);
  expect(screen.getByText('Good for')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Everyday' })).toBeNull();
  screen.getByRole('button', { name: 'Date' }).click();
  expect(set).toHaveBeenCalledWith({ occasions: ['date'] });
});
