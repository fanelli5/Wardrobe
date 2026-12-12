import { stats } from './stats';
import type { Item, OutfitLog } from './types';

const blob = new Blob(['x']);
const it = (id: string, archived = false): Item => ({ id, slotId: 'shirt', alsoSlotIds: [], seasons: [], original: blob, thumb: blob, cutoutStatus: 'done', archived, createdAt: 1, updatedAt: 1 });
const log = (date: string, ...ids: string[]): OutfitLog => ({ date, picks: Object.fromEntries(ids.map((id, i) => [`s${i}`, id])), source: 'manual' });

test('stats counts wear, finds idle and never-worn items, ignores archived', () => {
  const items = [it('a'), it('b'), it('c'), it('d', true)];
  const logs = [log('2026-12-10', 'a'), log('2026-12-11', 'a'), log('2026-10-13', 'b'), log('2026-12-01', 'd')];
  const s = stats(items, logs, '2026-12-12');
  expect(s.mostWorn).toEqual([{ item: items[0], count: 2 }, { item: items[1], count: 1 }]);
  expect(s.idle.map((i) => i.id)).toEqual(['b']); // last worn 60 days before today
  expect(s.never.map((i) => i.id)).toEqual(['c']);
});

test('an item worn 59 days ago is not idle', () => {
  const s = stats([it('b')], [log('2026-10-14', 'b')], '2026-12-12');
  expect(s.idle).toEqual([]);
});
