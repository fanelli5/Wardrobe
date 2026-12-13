import { colorReport, parseColor } from './color';

const p = (slotId: string, color?: string) => ({ slotId, color });

test('parses common color words, case and spacing insensitive', () => {
  expect(parseColor('Navy').tones.map((t) => t.family)).toEqual(['navy']);
  expect(parseColor('  light BLUE ').tones.map((t) => t.family)).toEqual(['light blue']);
  expect(parseColor('Heather grey').tones.map((t) => t.family)).toEqual(['gray']);
  expect(parseColor('Forest green').tones.map((t) => t.family)).toEqual(['green']);
  expect(parseColor('Dark wash').tones.map((t) => t.family)).toEqual(['denim']);
});

test('parses several colors and patterns', () => {
  const c = parseColor('Red and black plaid');
  expect(c.tones.map((t) => t.family)).toEqual(['red', 'black']);
  expect(c.pattern).toBe('plaid');
  expect(parseColor('Blue/white striped').pattern).toBe('striped');
});

test('unknown or empty text is marked unknown and scores nothing', () => {
  expect(parseColor('Seafoam-ish').known).toBe(false);
  expect(parseColor('').known).toBe(false);
  expect(parseColor(undefined).known).toBe(false);
  expect(colorReport([p('shirt', 'Seafoam-ish'), p('pants', undefined)])).toEqual({ score: 0, issues: [] });
});

test('an all-neutral outfit has no issues', () => {
  const r = colorReport([p('shirt', 'White'), p('pants', 'Khaki'), p('shoes', 'Brown'), p('belt', 'Brown'), p('jacket', 'Navy')]);
  expect(r.issues).toEqual([]);
  expect(r.score).toBeGreaterThan(0); // matching belt and shoes
});

test('one accent color among neutrals scores better than none', () => {
  const plain = colorReport([p('shirt', 'White'), p('pants', 'Navy')]).score;
  const accent = colorReport([p('shirt', 'Burgundy'), p('pants', 'Navy')]).score;
  expect(accent).toBeGreaterThan(plain);
});

test('bright colors that clash are penalized and named in the hint', () => {
  const r = colorReport([p('shirt', 'Red'), p('pants', 'Khaki'), p('jacket', 'Green')]);
  expect(r.score).toBeLessThan(0);
  expect(r.issues).toEqual(['Red and green can clash']);
});

test('analogous and complementary pairs are not called clashes', () => {
  expect(colorReport([p('shirt', 'Red'), p('jacket', 'Orange')]).issues).toEqual([]);
  expect(colorReport([p('shirt', 'Blue'), p('jacket', 'Orange')]).issues).toEqual([]);
});

test('muted colors are gentler: two muted colors never clash', () => {
  expect(colorReport([p('shirt', 'Sage'), p('jacket', 'Burgundy')]).issues).toEqual([]);
});

test('three bright colors at once is flagged', () => {
  const r = colorReport([p('shirt', 'Yellow'), p('jacket', 'Purple'), p('hat', 'Red'), p('pants', 'Khaki')]);
  expect(r.issues).toContain('A lot of colors at once');
});

test('belt and shoes in black and brown leather is flagged', () => {
  const r = colorReport([p('belt', 'Black'), p('shoes', 'Brown')]);
  expect(r.issues).toEqual(['Belt and shoes don’t match (black and brown)']);
  expect(r.score).toBeLessThan(0);
  expect(colorReport([p('belt', 'Tan'), p('shoes', 'Cognac')]).issues).toEqual([]);
  expect(colorReport([p('belt', 'Black'), p('shoes', 'White')]).issues).toEqual([]);
});

test('two patterns are flagged', () => {
  expect(colorReport([p('shirt', 'Blue gingham'), p('overshirt', 'Red plaid')]).issues).toEqual(['Two patterns (gingham and plaid) compete']);
});

test('the same non-black color on shirt and pants scores lower, without a hint', () => {
  const same = colorReport([p('shirt', 'Olive'), p('pants', 'Olive')]);
  const diff = colorReport([p('shirt', 'White'), p('pants', 'Olive')]);
  expect(same.score).toBeLessThan(diff.score);
  expect(same.issues).toEqual([]);
  expect(colorReport([p('shirt', 'Black'), p('pants', 'Black')]).score).toBe(0);
});

test('a color shared by two items counts once', () => {
  expect(colorReport([p('shirt', 'Red'), p('hat', 'Red'), p('pants', 'Navy')]).issues).toEqual([]);
});
