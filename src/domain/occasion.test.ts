import { OCCASIONS, occasionFit, occasionKey } from './occasion';
import type { Item } from './types';

const b = new Blob(['x']);
const it = (name: string, extra: Partial<Item> = {}): Item =>
  ({ id: name, slotId: 'shirt', name, alsoSlotIds: [], seasons: [], original: b, thumb: b, cutoutStatus: 'done', archived: false, createdAt: 1, updatedAt: 1, ...extra });
const fit = (name: string, occ: Parameters<typeof occasionFit>[1], extra: Partial<Item> = {}) => occasionFit(it(name, extra), occ, new Map());

test('has the twelve occasions with Everyday first', () => {
  expect(OCCASIONS.map((o) => o.label)).toEqual(['Everyday', 'Casual', 'Class', 'Date', 'Bars', 'Club', 'Formal', 'Gym', 'Outdoors', 'Workwear', 'Job', 'Beach']);
});

test('Everyday changes nothing', () => {
  expect(fit('Gray sweatpants', 'everyday')).toEqual({ allowed: true, score: 0, liked: false });
  expect(fit('Navy blazer', 'everyday')).toEqual({ allowed: true, score: 0, liked: false });
});

test('sweatpants are out for Formal and in for the Gym', () => {
  expect(fit('Gray sweatpants', 'formal').allowed).toBe(false);
  expect(fit('Gray sweatpants', 'gym')).toMatchObject({ allowed: true, liked: true });
});

test('a blazer suits Formal and is out for the Gym', () => {
  expect(fit('Navy blazer', 'formal')).toMatchObject({ allowed: true, liked: true });
  expect(fit('Navy blazer', 'gym').allowed).toBe(false);
});

test('a plaid fleece jacket suits Outdoors and Workwear', () => {
  expect(fit('Plaid fleece jacket', 'outdoors').liked).toBe(true);
  expect(fit('Plaid fleece jacket', 'workwear').liked).toBe(true);
  expect(fit('Plaid fleece jacket', 'formal').allowed).toBe(false);
});

test('an aran sweater suits a Date and the Job', () => {
  expect(fit('Aran sweater (cream)', 'date').liked).toBe(true);
  expect(fit('Aran sweater (cream)', 'job').liked).toBe(true);
});

test('Job likes jeans, chinos, leather shoes, quarter zips and polos', () => {
  for (const n of ['Dark jeans', 'Khaki chinos', 'Brown leather shoes', 'Navy quarter zip', 'White polo']) expect(fit(n, 'job').liked).toBe(true);
  expect(fit('Graphic tee', 'job').score).toBeLessThan(0);
});

test('Workwear likes chore coats, denim, boots and flannel', () => {
  for (const n of ['Tan chore coat', 'Raw denim', 'Moc toe boots', 'Red flannel']) expect(fit(n, 'workwear').liked).toBe(true);
});

test('the Beach likes shorts and linen and rules out boots and wool', () => {
  expect(fit('Linen shirt', 'beach').liked).toBe(true);
  expect(fit('Olive shorts', 'beach').liked).toBe(true);
  expect(fit('Leather boots', 'beach').allowed).toBe(false);
});

test('a plain item is allowed with no opinion', () => {
  expect(fit('White tee', 'date')).toMatchObject({ allowed: true, liked: false });
});

test('Good for tags decide on their own: tagged in, everything else out', () => {
  const tagged = { occasions: ['gym', 'casual'] as const };
  expect(fit('Navy blazer', 'gym', { occasions: [...tagged.occasions] })).toMatchObject({ allowed: true, liked: true });
  expect(fit('Gray sweatpants', 'formal', { occasions: ['formal'] })).toMatchObject({ allowed: true, liked: true });
  expect(fit('White tee', 'date', { occasions: ['gym'] }).allowed).toBe(false);
  expect(fit('White tee', 'everyday', { occasions: ['gym'] }).allowed).toBe(true);
});

test('what was worn for an occasion before counts toward it', () => {
  const item = it('White tee');
  const plain = occasionFit(item, 'date', new Map()).score;
  const learned = occasionFit(item, 'date', new Map([[occasionKey('White tee', 'date'), 3]])).score;
  expect(learned).toBeGreaterThan(plain);
});

test('words in the color or notes count too', () => {
  expect(fit('Pullover', 'gym', { notes: 'running' }).liked).toBe(true);
});
