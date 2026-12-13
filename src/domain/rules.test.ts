import { hardConflicts, isFleece, isQuarterZip } from './rules';
import type { Item } from './types';

const b = new Blob(['x']);
const it = (id: string, slotId: string, extra: Partial<Item> = {}): Item =>
  ({ id, slotId, alsoSlotIds: [], seasons: [], original: b, thumb: b, cutoutStatus: 'done', archived: false, createdAt: 1, updatedAt: 1, ...extra });

test('spots quarter zips however they are written', () => {
  for (const name of ['Navy quarter zip', 'Quarter-Zip pullover', 'Gray 1/4 zip', 'QTR ZIP', 'quarterzip']) expect(isQuarterZip(it('a', 'sweater', { name }))).toBe(true);
  expect(isQuarterZip(it('a', 'sweater', { name: 'Full zip hoodie' }))).toBe(false);
  expect(isQuarterZip(it('a', 'sweater', { name: 'Pullover', notes: 'quarter zip' }))).toBe(true);
});

test('spots fleece in the name, color or notes', () => {
  expect(isFleece(it('a', 'jacket', { name: 'Patagonia fleece' }))).toBe(true);
  expect(isFleece(it('a', 'jacket', { color: 'Cream fleece' }))).toBe(true);
  expect(isFleece(it('a', 'jacket', { name: 'Rain shell' }))).toBe(false);
});

test('a quarter zip and a separate fleece conflict', () => {
  const pieces = [{ slotId: 'sweater', item: it('q', 'sweater', { name: 'Quarter zip' }) }, { slotId: 'jacket', item: it('f', 'jacket', { name: 'Fleece vest' }) }];
  expect(hardConflicts(pieces)).toEqual(['Quarter zips don’t go with fleece']);
});

test('one fleece quarter zip on its own is fine', () => {
  expect(hardConflicts([{ slotId: 'sweater', item: it('q', 'sweater', { name: 'Fleece quarter zip' }) }])).toEqual([]);
});

test('sweatshirt, jacket and coat together is too many layers', () => {
  const three = ['sweatshirt', 'jacket', 'coat'].map((s) => ({ slotId: s, item: it(s, s) }));
  expect(hardConflicts(three)).toEqual(['Sweatshirt, jacket and coat is one layer too many']);
  expect(hardConflicts(three.slice(0, 2))).toEqual([]);
});
