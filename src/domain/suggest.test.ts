import { explain, suggest, type SuggestInput } from './suggest';
import { applyLog, applyReject, pairKey } from './learn';
import { DEFAULT_SLOTS } from '../db/seed';
import type { Item, OutfitLog } from './types';

function rng(seed = 1) { let s = seed; return () => ((s = (s * 16807) % 2147483647) / 2147483647); }
const blob = new Blob(['x']);
let n = 0;
function item(slotId: string, extra: Partial<Item> = {}): Item {
  n += 1;
  return { id: extra.id ?? `${slotId}${n}`, slotId, alsoSlotIds: [], seasons: ['spring', 'summer', 'fall', 'winter'], original: blob, thumb: blob, cutoutStatus: 'done', archived: false, createdAt: n, updatedAt: n, ...extra };
}
function input(p: Partial<SuggestInput>): SuggestInput {
  return { slots: DEFAULT_SLOTS, items: [], affinity: new Map(), logs: [], today: '2026-12-12', band: 'cool', spread: 10, season: 'winter', clear: false, kept: {}, count: 5, rng: rng(), ...p };
}
const closet = () => [item('shirt', { id: 's1' }), item('shirt', { id: 's2' }), item('pants', { id: 'p1' }), item('shoes', { id: 'f1' }), item('coat', { id: 'c1', warmth: 'heavy' }), item('jacket', { id: 'j1', warmth: 'heavy' }), item('jacket', { id: 'j2', warmth: 'light' }), item('sunglasses', { id: 'g1' })];

test('returns [] for an empty closet without throwing', () => {
  expect(suggest(input({}))).toEqual([]);
});

test('core slots are filled and coat is None when warm', () => {
  const [o] = suggest(input({ items: closet(), band: 'warm' }));
  expect(o.shirt).toMatch(/^s/);
  expect(o.pants).toBe('p1');
  expect(o.shoes).toBe('f1');
  expect(o.coat).toBeNull();
});

test('coat is filled when freezing', () => {
  const [o] = suggest(input({ items: closet(), band: 'freezing' }));
  expect(o.coat).toBe('c1');
});

test('coat stays empty when hot', () => {
  for (const o of suggest(input({ items: closet(), band: 'hot', count: 20 }))) expect(o.coat).toBeNull();
});

test('warmth values left on old items are ignored', () => {
  const items = [item('shirt', { id: 'hs', warmth: 'heavy' }), item('pants', { id: 'p1' }), item('shoes', { id: 'f1' })];
  const [o] = suggest(input({ items, band: 'hot' }));
  expect(o.shirt).toBe('hs');
});

test('color principles steer suggestions toward the outfit that does not clash', () => {
  const items = [item('shirt', { id: 'red', color: 'Red' }), item('pants', { id: 'pk', color: 'Khaki' }), item('shoes', { id: 'f1', color: 'White' }),
    item('jacket', { id: 'grn', color: 'Kelly green' }), item('jacket', { id: 'nvy', color: 'Navy' })];
  const [o] = suggest(input({ items, band: 'cool' }));
  expect(o.jacket).toBe('nvy');
});

test('personal taste can still outweigh a color rule', () => {
  const items = [item('shirt', { id: 'red', color: 'Red' }), item('pants', { id: 'pk', color: 'Khaki' }), item('shoes', { id: 'f1', color: 'White' }),
    item('jacket', { id: 'grn', color: 'Kelly green' }), item('jacket', { id: 'nvy', color: 'Navy' })];
  const affinity = new Map([[pairKey('red', 'grn'), 6], [pairKey('grn', 'pk'), 6]]);
  const [o] = suggest(input({ items, band: 'cool', affinity }));
  expect(o.jacket).toBe('grn');
});

test('jacket in warm only with a big daily spread', () => {
  const items = closet().filter((i) => i.id !== 'j1');
  expect(suggest(input({ items, band: 'warm', spread: 10 }))[0].jacket).toBeNull();
  expect(suggest(input({ items, band: 'warm', spread: 15 }))[0].jacket).toBe('j2');
});

test('sunglasses only when clear', () => {
  expect(suggest(input({ items: closet(), clear: false }))[0].sunglasses).toBeNull();
  expect(suggest(input({ items: closet(), clear: true }))[0].sunglasses).toBe('g1');
});

test('kept slots are never changed', () => {
  for (const o of suggest(input({ items: closet(), kept: { shirt: 's2' }, count: 10 }))) expect(o.shirt).toBe('s2');
});

test('season tags and archived items are respected', () => {
  const items = [item('shirt', { id: 'summer', seasons: ['summer'] }), item('shirt', { id: 'gone', archived: true }), item('shirt', { id: 'ok' }), item('pants'), item('shoes')];
  for (const o of suggest(input({ items, count: 10 }))) expect(o.shirt).toBe('ok');
});

test('an alsoSlot item can fill jacket and is never used twice', () => {
  const items = [item('shirt', { id: 'over', alsoSlotIds: ['jacket'] }), item('pants'), item('shoes')];
  const outs = suggest(input({ items, band: 'cool', count: 10 }));
  for (const o of outs) expect(o.shirt === 'over' && o.jacket === 'over').toBe(false);
  expect(outs.some((o) => o.jacket === 'over')).toBe(true);
});

test('strong pair affinity ranks first', () => {
  const affinity = new Map([[pairKey('s2', 'p1'), 10]]);
  expect(suggest(input({ items: closet(), affinity }))[0].shirt).toBe('s2');
});

test('recently worn items are pushed down', () => {
  const logs: OutfitLog[] = [{ date: '2026-12-11', picks: { shirt: 's1', pants: 'p1', shoes: 'f1' }, source: 'manual' }];
  expect(suggest(input({ items: closet(), logs }))[0].shirt).toBe('s2');
});

test('band null disables weather rules', () => {
  const [o] = suggest(input({ items: closet(), band: null }));
  expect(o.shirt).toBeTruthy();
});

test('optional slots follow usage in the current band', () => {
  const items = [...closet(), item('hat', { id: 'h1' })];
  const logs: OutfitLog[] = [1, 2].map((d) => ({ date: `2026-11-0${d}`, picks: { shirt: 's1', pants: 'p1', shoes: 'f1', hat: 'h1' }, weather: { band: 'cool', high: 55, low: 40, code: 3 }, source: 'manual' }));
  expect(suggest(input({ items, logs }))[0].hat).toBe('h1');
  expect(suggest(input({ items }))[0].hat).toBeNull();
});

test('suggestions are distinct', () => {
  const outs = suggest(input({ items: closet(), count: 5 }));
  expect(new Set(outs.map((o) => JSON.stringify(o))).size).toBe(outs.length);
});

test('relogging the same day nets out the first log', () => {
  const a: OutfitLog = { date: 'd', picks: { shirt: 's1', pants: 'p1' }, weather: { band: 'cool', high: 1, low: 0, code: 0 }, source: 'manual' };
  const b: OutfitLog = { ...a, picks: { shirt: 's2', pants: 'p1' } };
  const d = applyLog(a, b);
  expect(d.get(pairKey('s1', 'p1'))).toBe(-1);
  expect(d.get(pairKey('s2', 'p1'))).toBe(1);
  expect(d.get('b:p1|cool') ?? 0).toBe(0);
  expect(applyLog(undefined, a).get('b:s1|cool')).toBe(1);
});

test('reject lowers only pairs touching non-kept slots', () => {
  const d = applyReject({ shirt: 's1', pants: 'p1', shoes: 'f1' }, { pants: 'p1', shoes: 'f1' });
  expect(d.get(pairKey('s1', 'p1'))).toBe(-1);
  expect(d.has(pairKey('p1', 'f1'))).toBe(false);
});

const layered = () => [...closet(), item('sweatshirt', { id: 'h1' }), item('overshirt', { id: 'o1' }), item('sweater', { id: 'w1' })];
const MID = ['sweatshirt', 'overshirt', 'sweater'] as const;

test('cool weather gets exactly one mid-layer, never two', () => {
  const out = suggest(input({ items: layered(), band: 'cool', count: 20 }));
  expect(out.length).toBeGreaterThan(0);
  for (const o of out) expect(MID.filter((m) => o[m]).length).toBe(1);
});

test('hot weather gets no mid-layer', () => {
  for (const o of suggest(input({ items: layered(), band: 'hot', count: 20 }))) for (const m of MID) expect(o[m]).toBeNull();
});

test('keeping a sweater leaves the other mid-layers empty', () => {
  for (const o of suggest(input({ items: layered(), band: 'cold', kept: { sweater: 'w1' }, count: 20 }))) {
    expect(o.sweater).toBe('w1');
    expect(o.sweatshirt).toBeNull();
    expect(o.overshirt).toBeNull();
  }
});

const basics = () => [item('shirt', { id: 's1' }), item('pants', { id: 'p1' }), item('shoes', { id: 'f1' })];

test('a watch is in every outfit when there is one', () => {
  const items = [...basics(), item('watch', { id: 'w1' })];
  for (const band of ['hot', 'cool', 'freezing'] as const)
    for (const o of suggest(input({ items, band, count: 10 }))) expect(o.watch).toBe('w1');
  expect(suggest(input({ items, band: null }))[0].watch).toBe('w1');
});

test('a hat is suggested in rain or snow and not on a dry day', () => {
  const items = [...basics(), item('hat', { id: 'h1' })];
  expect(suggest(input({ items, wet: true }))[0].hat).toBe('h1');
  expect(suggest(input({ items, wet: false }))[0].hat).toBeNull();
});

test('a belt comes with pants that have belt loops', () => {
  const belt = item('belt', { id: 'b1' });
  for (const name of ['Dark jeans', 'Khaki chinos', 'Gray dress pants', 'Navy trousers']) {
    const items = [item('shirt', { id: 's1' }), item('pants', { id: 'p1', name }), item('shoes', { id: 'f1' }), belt];
    expect(suggest(input({ items }))[0].belt).toBe('b1');
  }
});

test('no belt with sweatpants, joggers or pants noted as having no loops', () => {
  const belt = item('belt', { id: 'b1' });
  for (const extra of [{ name: 'Gray sweatpants' }, { name: 'Black joggers' }, { name: 'Travel pants', notes: 'No belt loops' }]) {
    const items = [item('shirt', { id: 's1' }), item('pants', { id: 'p1', ...extra }), item('shoes', { id: 'f1' }), belt];
    for (const o of suggest(input({ items, count: 5 }))) expect(o.belt).toBeNull();
  }
});

test('the belt follows whichever pants each outfit gets, including kept pants', () => {
  const items = [item('shirt', { id: 's1' }), item('pants', { id: 'jn', name: 'Jeans' }), item('pants', { id: 'jg', name: 'Joggers' }), item('shoes', { id: 'f1' }), item('belt', { id: 'b1' })];
  for (const o of suggest(input({ items, count: 10 }))) expect(o.belt).toBe(o.pants === 'jn' ? 'b1' : null);
  for (const o of suggest(input({ items, kept: { pants: 'jn' }, count: 5 }))) expect(o.belt).toBe('b1');
  for (const o of suggest(input({ items, kept: { pants: 'jg' }, count: 5 }))) expect(o.belt).toBeNull();
});

test('never a quarter zip with a fleece', () => {
  const items = [...basics(), item('sweater', { id: 'qz', name: 'Quarter zip' }), item('jacket', { id: 'fl', name: 'Fleece jacket' }), item('jacket', { id: 'dj', name: 'Denim jacket' })];
  const outs = suggest(input({ items, band: 'cold', count: 20 }));
  expect(outs.length).toBeGreaterThan(0);
  for (const o of outs) expect(o.sweater === 'qz' && o.jacket === 'fl').toBe(false);
});

test('never a sweatshirt, jacket and coat at once', () => {
  const items = [...basics(), item('sweatshirt', { id: 'hd' }), item('jacket', { id: 'jk' }), item('coat', { id: 'ct' })];
  const outs = suggest(input({ items, band: 'freezing', count: 20 }));
  expect(outs.length).toBeGreaterThan(0);
  for (const o of outs) expect(!!(o.sweatshirt && o.jacket && o.coat)).toBe(false);
  for (const o of outs) expect(o.coat).toBe('ct'); // the coat is what freezing weather needs
});

test('the layer rule keeps what the person chose to keep', () => {
  const items = [...basics(), item('sweatshirt', { id: 'hd' }), item('jacket', { id: 'jk' }), item('coat', { id: 'ct' })];
  for (const o of suggest(input({ items, band: 'freezing', kept: { jacket: 'jk' }, count: 10 }))) {
    expect(o.jacket).toBe('jk');
    expect(!!(o.sweatshirt && o.coat)).toBe(false);
  }
});

test('the explanation names real reasons from the rules and taste', () => {
  const items = [item('shirt', { id: 's1', color: 'White' }), item('pants', { id: 'p1', color: 'Navy', name: 'Chinos' }), item('shoes', { id: 'f1', color: 'Brown' }),
    item('belt', { id: 'b1', color: 'Brown' }), item('hat', { id: 'h1' })];
  const o = { shirt: 's1', pants: 'p1', shoes: 'f1', belt: 'b1', hat: 'h1' };
  const why = explain(input({ items, band: 'cool', wet: true }), o);
  expect(why.length).toBeLessThan(55);
  expect(why).toMatch(/hat for the rain/i);
  expect(why).toMatch(/belt matches shoes|light and dark/i);
  const worn = explain(input({ items, affinity: new Map([[pairKey('s1', 'p1'), 3]]) }), o);
  expect(worn).toMatch(/^Worn together before/);
});

test('the explanation falls back to something true when no rule stands out', () => {
  const items = basics();
  const why = explain(input({ items, band: null }), { shirt: 's1', pants: 'p1', shoes: 'f1' });
  expect(why).toBe('Nothing clashes, and none of it was worn in the last few days.');
});

import { occasionKey } from './occasion';

const occCloset = () => [
  item('shirt', { id: 'tee', name: 'White tee', color: 'White' }), item('shirt', { id: 'dshirt', name: 'Blue dress shirt', color: 'Light blue' }),
  item('shirt', { id: 'gymtee', name: 'Gray performance tee', color: 'Gray' }),
  item('pants', { id: 'sweats', name: 'Gray sweatpants', color: 'Gray' }), item('pants', { id: 'slacks', name: 'Charcoal dress pants', color: 'Charcoal' }),
  item('pants', { id: 'jeans', name: 'Dark jeans', color: 'Dark wash' }),
  item('shoes', { id: 'runners', name: 'Running shoes', color: 'White' }), item('shoes', { id: 'loafers', name: 'Brown loafers', color: 'Brown' }),
];

test('Formal never uses sweatpants or running shoes and prefers dressy pieces', () => {
  const outs = suggest(input({ items: occCloset(), occasion: 'formal', count: 10 }));
  expect(outs.length).toBeGreaterThan(0);
  for (const o of outs) { expect(o.pants).not.toBe('sweats'); expect(o.shoes).not.toBe('runners'); }
  expect(outs[0]).toMatchObject({ shirt: 'dshirt', pants: 'slacks', shoes: 'loafers' });
});

test('the Gym never uses dress pants, jeans or loafers', () => {
  for (const o of suggest(input({ items: occCloset(), occasion: 'gym', count: 10 })))
    expect([o.pants, o.shoes]).toEqual(['sweats', 'runners']);
});

test('Everyday ignores occasions entirely', () => {
  const a = suggest(input({ items: occCloset(), count: 10 }));
  const b = suggest(input({ items: occCloset(), occasion: 'everyday', count: 10 }));
  expect(b).toEqual(a);
});

test('items worn for an occasion before rise for it', () => {
  const items = [item('shirt', { id: 'a', name: 'Shirt A' }), item('shirt', { id: 'b', name: 'Shirt B' }), item('pants', { id: 'p1' }), item('shoes', { id: 'f1' })];
  const affinity = new Map([[occasionKey('b', 'date'), 4]]);
  expect(suggest(input({ items, affinity, occasion: 'date' }))[0].shirt).toBe('b');
});

test('the reason mentions the occasion when the outfit fits it', () => {
  const why = explain(input({ items: occCloset(), occasion: 'gym' }), { shirt: 'gymtee', pants: 'sweats', shoes: 'runners' });
  expect(why).toMatch(/gym/i);
});

test('logging with an occasion teaches it, and relogging the day moves it', () => {
  const log = (occasion?: string): OutfitLog => ({ date: '2026-12-12', picks: { shirt: 's1' }, source: 'manual', ...(occasion ? { occasion } : {}) } as OutfitLog);
  const first = applyLog(undefined, log('date'));
  expect(first.get(occasionKey('s1', 'date'))).toBe(1);
  const moved = applyLog(log('date'), log('bars'));
  expect(moved.get(occasionKey('s1', 'date'))).toBe(-1);
  expect(moved.get(occasionKey('s1', 'bars'))).toBe(1);
  expect(applyLog(undefined, log()).get(occasionKey('s1', 'everyday'))).toBeUndefined();
});
