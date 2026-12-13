import { render, screen } from '@testing-library/react';
import { DetailFields, type Fields } from './ItemFields';
import { DEFAULT_SLOTS } from '../db/seed';

test('item details no longer ask for warmth', () => {
  const f: Fields = { slotId: 'shirt', alsoSlotIds: [], name: '', color: '', seasons: [], notes: '' };
  render(<DetailFields slots={DEFAULT_SLOTS} f={f} set={() => {}} startOpen />);
  expect(screen.queryByText('Warmth')).toBeNull();
  expect(screen.getByText('Color')).toBeTruthy();
});
