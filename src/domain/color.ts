/**
 * Reads the color text a person typed on an item and scores an outfit against simple,
 * widely used menswear color conventions. Soft by design: it nudges the suggestion ranking
 * and gives a short hint; it never removes an outfit. Text it can't read is ignored.
 */

export interface Tone {
  family: string;
  /** Hue in degrees for accent colors; null for neutrals. */
  hue: number | null;
  neutral: boolean;
  /** Muted accents (burgundy, sage, mustard...) count as half a color and clash more gently. */
  muted: boolean;
  /** Leather color family, for the belt and shoes rule. */
  leather?: 'black' | 'brown';
}

export interface ParsedColor {
  tones: Tone[];
  pattern: string | null;
  known: boolean;
}

const N = (family: string, leather?: 'black' | 'brown'): Tone => ({ family, hue: null, neutral: true, muted: false, leather });
const A = (family: string, hue: number, muted = false): Tone => ({ family, hue, neutral: false, muted });

// Longer phrases are matched before single words.
const WORDS: Record<string, Tone> = {
  // neutrals
  black: N('black', 'black'), jet: N('black', 'black'), onyx: N('black', 'black'),
  white: N('white'), 'off white': N('white'), ivory: N('white'), cream: N('cream'), ecru: N('cream'), bone: N('cream'), oatmeal: N('cream'),
  gray: N('gray'), grey: N('gray'), 'heather gray': N('gray'), 'heather grey': N('gray'), heather: N('gray'), charcoal: N('gray'), slate: N('gray'),
  silver: N('silver'), steel: N('silver'), gunmetal: N('silver'), chrome: N('silver'), gold: N('gold'), 'rose gold': N('gold'), brass: N('gold'),
  navy: N('navy'), 'navy blue': N('navy'), midnight: N('navy'),
  denim: N('denim'), indigo: N('denim'), jean: N('denim'), jeans: N('denim'), chambray: N('denim'),
  'dark wash': N('denim'), 'light wash': N('denim'), 'medium wash': N('denim'), 'mid wash': N('denim'), 'raw denim': N('denim'),
  khaki: N('khaki'), beige: N('khaki'), sand: N('khaki'), stone: N('khaki'), taupe: N('khaki'), putty: N('khaki'), chino: N('khaki'),
  tan: N('brown', 'brown'), camel: N('brown', 'brown'), brown: N('brown', 'brown'), chocolate: N('brown', 'brown'), cognac: N('brown', 'brown'),
  espresso: N('brown', 'brown'), walnut: N('brown', 'brown'), mocha: N('brown', 'brown'), coffee: N('brown', 'brown'), chestnut: N('brown', 'brown'),
  tortoise: N('brown'), tortoiseshell: N('brown'),
  olive: N('olive'), 'olive green': N('olive'), 'army green': N('olive'), 'military green': N('olive'),
  // accents
  red: A('red', 0), crimson: A('red', 350), scarlet: A('red', 5), cherry: A('red', 355),
  burgundy: A('burgundy', 345, true), maroon: A('burgundy', 345, true), wine: A('burgundy', 345, true), oxblood: A('burgundy', 350, true), merlot: A('burgundy', 345, true),
  pink: A('pink', 335), 'hot pink': A('pink', 330), 'dusty pink': A('pink', 340, true), blush: A('pink', 345, true), salmon: A('pink', 10, true),
  orange: A('orange', 28), 'burnt orange': A('rust', 22, true), rust: A('rust', 20, true), coral: A('coral', 12), peach: A('peach', 25, true), terracotta: A('rust', 18, true),
  yellow: A('yellow', 55), mustard: A('mustard', 45, true), lemon: A('yellow', 58),
  green: A('green', 130), 'kelly green': A('green', 130), 'forest green': A('green', 140), 'hunter green': A('green', 145), 'dark green': A('green', 140),
  emerald: A('green', 145), lime: A('lime', 85), sage: A('sage', 110, true), 'sage green': A('sage', 110, true), mint: A('mint', 150, true),
  teal: A('teal', 180), turquoise: A('teal', 175), aqua: A('teal', 185),
  blue: A('blue', 220), 'royal blue': A('blue', 225), cobalt: A('blue', 225), 'light blue': A('light blue', 205, true), 'sky blue': A('light blue', 200, true),
  'baby blue': A('light blue', 205, true), 'powder blue': A('light blue', 205, true),
  purple: A('purple', 280), violet: A('purple', 275), lavender: A('lavender', 270, true), lilac: A('lavender', 275, true), plum: A('plum', 300, true),
  magenta: A('magenta', 315), fuchsia: A('magenta', 315),
};

const PATTERNS: Record<string, string> = {
  plaid: 'plaid', tartan: 'plaid', check: 'check', checked: 'check', checkered: 'check', gingham: 'gingham',
  stripe: 'striped', stripes: 'striped', striped: 'striped', pinstripe: 'striped', camo: 'camo', camouflage: 'camo',
  floral: 'floral', paisley: 'paisley', print: 'print', printed: 'print', graphic: 'graphic', polka: 'polka dot',
  houndstooth: 'houndstooth', 'tie dye': 'tie-dye', multicolor: 'multicolor', multicolored: 'multicolor',
};

const PHRASES = [...Object.keys(WORDS), ...Object.keys(PATTERNS)].sort((a, b) => b.split(' ').length - a.split(' ').length);

export function parseColor(text: string | undefined): ParsedColor {
  const words = (text ?? '').toLowerCase().replace(/[^a-z\s]/g, ' ').split(/\s+/).filter(Boolean);
  const tones: Tone[] = [];
  let pattern: string | null = null;
  for (let i = 0; i < words.length; ) {
    const hit = PHRASES.find((ph) => { const n = ph.split(' '); return n.every((w, k) => words[i + k] === w); });
    if (!hit) { i += 1; continue; }
    if (WORDS[hit] && !tones.some((t) => t.family === WORDS[hit].family)) tones.push(WORDS[hit]);
    if (PATTERNS[hit] && !pattern) pattern = PATTERNS[hit];
    i += hit.split(' ').length;
  }
  return { tones, pattern, known: tones.length > 0 || pattern !== null };
}

export interface ColorReport {
  /** Added to an outfit's suggestion score. Roughly -5 to +1. */
  score: number;
  /** Short hints for real problems, most important first. */
  issues: string[];
}

const TOPS = ['shirt'];
const BOTTOMS = ['pants'];

function hueGap(a: number, b: number): number {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

export function colorReport(pieces: { slotId: string; color?: string }[]): ColorReport {
  const parsed = pieces.map((p) => ({ slotId: p.slotId, c: parseColor(p.color) })).filter((p) => p.c.known);
  let score = 0;
  const issues: string[] = [];

  // Accent colors, each family counted once.
  const accents = new Map<string, Tone>();
  for (const p of parsed) for (const t of p.c.tones) if (!t.neutral) accents.set(t.family, t);
  const list = [...accents.values()];
  const weight = list.reduce((s, t) => s + (t.muted ? 0.5 : 1), 0);

  for (let i = 0; i < list.length; i++)
    for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j];
      const d = hueGap(a.hue!, b.hue!);
      if (d > 50 && d < 140) {
        if (a.muted && b.muted) continue;
        const both = !a.muted && !b.muted;
        score -= both ? 1.5 : 0.75;
        if (both) issues.push(`${cap(a.family)} and ${b.family} can clash`);
      } else score += 0.3; // tonal, analogous or complementary
    }
  if (weight > 2) {
    score -= 1.5 * (weight - 2);
    issues.push('A lot of colors at once');
  } else if (list.length === 1) score += 0.5; // one accent among neutrals

  // Belt and shoes leather should match.
  const leather = (slot: string) => parsed.find((p) => p.slotId === slot)?.c.tones.find((t) => t.leather)?.leather;
  const belt = leather('belt'), shoes = leather('shoes');
  if (belt && shoes) {
    if (belt === shoes) score += 0.5;
    else { score -= 1.5; issues.push(`Belt and shoes don’t match (${belt} and ${shoes})`); }
  }

  // One pattern at a time.
  const patterns = parsed.map((p) => p.c.pattern).filter((x): x is string => !!x);
  if (patterns.length >= 2) {
    score -= 1;
    issues.push(`Two patterns (${patterns[0]} and ${patterns[1]}) compete`);
  }

  // Some contrast between top and pants; all-black is a deliberate look.
  const main = (slots: string[]) => parsed.find((p) => slots.includes(p.slotId))?.c.tones[0]?.family;
  const top = main(TOPS), bottom = main(BOTTOMS);
  if (top && top === bottom && top !== 'black') score -= 0.5;

  return { score: Math.round(score * 100) / 100, issues };
}

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
