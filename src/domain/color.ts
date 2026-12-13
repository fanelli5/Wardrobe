/**
 * Reads the color text a person typed on an item and scores an outfit against simple,
 * widely used menswear color conventions. Soft by design: it nudges the suggestion ranking
 * and gives a short hint; it never removes an outfit. Text it can't read is ignored.
 */

import type { Band, Season } from './types';

export interface Tone {
  family: string;
  /** Hue in degrees for accent colors; null for neutrals. */
  hue: number | null;
  /** Rough lightness, 0 (black) to 100 (white). */
  light: number;
  neutral: boolean;
  /** Muted accents (burgundy, sage, mustard...) count as half a color and clash more gently. */
  muted: boolean;
  /** Leather color family, for the belt, shoes and watch rules. */
  leather?: 'black' | 'brown';
}

export interface ParsedColor {
  tones: Tone[];
  pattern: string | null;
  /** The text mentions leather or a strap (used to tell a black leather watch from a black steel one). */
  leatherWord: boolean;
  known: boolean;
}

const N = (family: string, light: number, leather?: 'black' | 'brown'): Tone => ({ family, hue: null, light, neutral: true, muted: false, leather });
const A = (family: string, hue: number, light: number, muted = false): Tone => ({ family, hue, light, neutral: false, muted });

// Longer phrases are matched before single words.
const WORDS: Record<string, Tone> = {
  // neutrals
  black: N('black', 5, 'black'), jet: N('black', 5, 'black'), onyx: N('black', 5, 'black'),
  white: N('white', 97), 'off white': N('white', 93), ivory: N('white', 93), cream: N('cream', 90), ecru: N('cream', 88), bone: N('cream', 88), oatmeal: N('cream', 82),
  gray: N('gray', 55), grey: N('gray', 55), 'heather gray': N('gray', 62), 'heather grey': N('gray', 62), heather: N('gray', 62), charcoal: N('gray', 25), slate: N('gray', 40),
  silver: N('silver', 72), steel: N('silver', 65), gunmetal: N('silver', 35), chrome: N('silver', 75), gold: N('gold', 65), 'rose gold': N('gold', 68), brass: N('gold', 60),
  navy: N('navy', 15), 'navy blue': N('navy', 15), midnight: N('navy', 12),
  denim: N('denim', 40), indigo: N('denim', 25), jean: N('denim', 40), jeans: N('denim', 40), chambray: N('denim', 65),
  'dark wash': N('denim', 22), 'light wash': N('denim', 68), 'medium wash': N('denim', 45), 'mid wash': N('denim', 45), 'raw denim': N('denim', 18),
  khaki: N('khaki', 72), beige: N('khaki', 78), sand: N('khaki', 78), stone: N('khaki', 75), taupe: N('khaki', 55), putty: N('khaki', 70), chino: N('khaki', 70),
  tan: N('brown', 60, 'brown'), camel: N('brown', 58, 'brown'), brown: N('brown', 30, 'brown'), chocolate: N('brown', 20, 'brown'), cognac: N('brown', 40, 'brown'),
  espresso: N('brown', 15, 'brown'), walnut: N('brown', 30, 'brown'), mocha: N('brown', 35, 'brown'), coffee: N('brown', 28, 'brown'), chestnut: N('brown', 35, 'brown'),
  tortoise: N('brown', 35), tortoiseshell: N('brown', 35),
  olive: N('olive', 40), 'olive green': N('olive', 40), 'army green': N('olive', 38), 'military green': N('olive', 38),
  // accents
  red: A('red', 0, 45), crimson: A('red', 350, 38), scarlet: A('red', 5, 48), cherry: A('red', 355, 42),
  burgundy: A('burgundy', 345, 25, true), maroon: A('burgundy', 345, 22, true), wine: A('burgundy', 345, 25, true), oxblood: A('burgundy', 350, 22, true), merlot: A('burgundy', 345, 24, true),
  pink: A('pink', 335, 75), 'hot pink': A('pink', 330, 60), 'dusty pink': A('pink', 340, 70, true), blush: A('pink', 345, 85, true), salmon: A('pink', 10, 70, true),
  orange: A('orange', 28, 58), 'burnt orange': A('rust', 22, 42, true), rust: A('rust', 20, 40, true), coral: A('coral', 12, 65), peach: A('peach', 25, 82, true), terracotta: A('rust', 18, 45, true),
  yellow: A('yellow', 55, 82), mustard: A('mustard', 45, 60, true), lemon: A('yellow', 58, 88),
  green: A('green', 130, 45), 'kelly green': A('green', 130, 48), 'forest green': A('green', 140, 25), 'hunter green': A('green', 145, 22), 'dark green': A('green', 140, 25),
  emerald: A('green', 145, 40), lime: A('lime', 85, 70), sage: A('sage', 110, 65, true), 'sage green': A('sage', 110, 65, true), mint: A('mint', 150, 82, true),
  teal: A('teal', 180, 42), turquoise: A('teal', 175, 60), aqua: A('teal', 185, 68),
  blue: A('blue', 220, 45), 'royal blue': A('blue', 225, 38), cobalt: A('blue', 225, 40), 'light blue': A('light blue', 205, 78, true), 'sky blue': A('light blue', 200, 78, true),
  'baby blue': A('light blue', 205, 82, true), 'powder blue': A('light blue', 205, 82, true),
  purple: A('purple', 280, 35), violet: A('purple', 275, 42), lavender: A('lavender', 270, 78, true), lilac: A('lavender', 275, 78, true), plum: A('plum', 300, 28, true),
  magenta: A('magenta', 315, 48), fuchsia: A('magenta', 315, 50),
};

const PATTERNS: Record<string, string> = {
  plaid: 'plaid', tartan: 'plaid', check: 'check', checked: 'check', checkered: 'check', gingham: 'gingham',
  stripe: 'striped', stripes: 'striped', striped: 'striped', pinstripe: 'striped', camo: 'camo', camouflage: 'camo',
  floral: 'floral', paisley: 'paisley', print: 'print', printed: 'print', graphic: 'graphic', polka: 'polka dot',
  houndstooth: 'houndstooth', 'tie dye': 'tie-dye', multicolor: 'multicolor', multicolored: 'multicolor',
};

/** Words that lighten or darken the color right after them ("dark gray", "pale green"). */
const SHIFT: Record<string, number> = { light: 22, pale: 25, pastel: 25, bright: 5, dark: -22, deep: -20, faded: 12 };

const PHRASES = [...Object.keys(WORDS), ...Object.keys(PATTERNS)].sort((a, b) => b.split(' ').length - a.split(' ').length);

export function parseColor(text: string | undefined): ParsedColor {
  const words = (text ?? '').toLowerCase().replace(/[^a-z\s]/g, ' ').split(/\s+/).filter(Boolean);
  const tones: Tone[] = [];
  let pattern: string | null = null;
  let shift = 0;
  for (let i = 0; i < words.length; ) {
    const hit = PHRASES.find((ph) => { const n = ph.split(' '); return n.every((w, k) => words[i + k] === w); });
    if (!hit) { shift = SHIFT[words[i]] ?? 0; i += 1; continue; }
    const t = WORDS[hit];
    if (t && !tones.some((x) => x.family === t.family)) tones.push(shift ? { ...t, light: Math.max(0, Math.min(100, t.light + shift)) } : t);
    if (PATTERNS[hit] && !pattern) pattern = PATTERNS[hit];
    shift = 0;
    i += hit.split(' ').length;
  }
  const leatherWord = words.some((w) => w === 'leather' || w === 'strap' || w === 'suede');
  return { tones, pattern, leatherWord, known: tones.length > 0 || pattern !== null };
}

export interface ColorReport {
  /** Added to an outfit's suggestion score. Roughly -5 to +1. */
  score: number;
  /** Short hints for real problems, most important first. */
  issues: string[];
  /** What the outfit does well, in a few words each, most notable first. */
  good: string[];
}

const TOPS = ['shirt'];
const BOTTOMS = ['pants'];

function hueGap(a: number, b: number): number {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

export interface ColorContext {
  band?: Band | null;
  season?: Season;
}

export function colorReport(pieces: { slotId: string; color?: string }[], ctx: ColorContext = {}): ColorReport {
  const parsed = pieces.map((p) => ({ slotId: p.slotId, c: parseColor(p.color) })).filter((p) => p.c.known);
  let score = 0;
  const issues: string[] = [];
  const good: string[] = [];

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
      } else {
        score += 0.3; // tonal, analogous or complementary
        good.push(`${a.family} and ${b.family} go together`);
      }
    }
  if (weight > 2) {
    score -= 1.5 * (weight - 2);
    issues.push('A lot of colors at once');
  } else if (list.length === 1) {
    score += 0.5; // one accent among neutrals
    good.push(`${list[0].family} against neutrals`);
  }

  // Belt and shoes leather should match.
  const leather = (slot: string) => parsed.find((p) => p.slotId === slot)?.c.tones.find((t) => t.leather)?.leather;
  const belt = leather('belt'), shoes = leather('shoes');
  if (belt && shoes) {
    if (belt === shoes) { score += 0.5; good.unshift('belt matches shoes'); }
    else { score -= 1.5; issues.push(`Belt and shoes don’t match (${belt} and ${shoes})`); }
  }

  // A brown watch strap (or one the text calls leather) should match the shoes.
  const watch = parsed.find((p) => p.slotId === 'watch')?.c;
  const strap = watch?.tones.find((t) => t.leather === 'brown' || (t.leather && watch.leatherWord))?.leather;
  if (strap && shoes) {
    score += strap === shoes ? 0.3 : -0.75;
    if (strap === shoes) good.push('watch strap matches shoes');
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

  // A clear light and dark split between shirt and pants reads better than two mid-tones.
  const lightOf = (slots: string[]) => parsed.find((p) => slots.includes(p.slotId))?.c.tones[0]?.light;
  const lt = lightOf(TOPS), lb = lightOf(BOTTOMS);
  if (lt !== undefined && lb !== undefined) {
    const gap = Math.abs(lt - lb);
    if (gap >= 35) { score += 0.4; good.push('light and dark contrast'); }
    else if (gap < 20 && lt > 30 && lt < 70 && lb > 30 && lb < 70) score -= 0.5;
  }

  // Seasonal nudge: lighter colors when it's hot, darker ones when it's cold.
  const lights = parsed.flatMap((p) => p.c.tones.slice(0, 1).map((t) => t.light));
  const heat = ctx.band ? (ctx.band === 'hot' || ctx.band === 'warm' ? 1 : ctx.band === 'cold' || ctx.band === 'freezing' ? -1 : 0)
    : ctx.season === 'summer' ? 1 : ctx.season === 'winter' ? -1 : 0;
  if (heat && lights.length) {
    const avg = lights.reduce((a, b) => a + b, 0) / lights.length;
    const lean = (avg - 50) / 50; // -1 dark .. +1 light
    const bonus = Math.max(0, heat * lean) * 0.6;
    score += bonus;
    if (bonus >= 0.15) good.push(heat > 0 ? 'light colors for the heat' : 'dark colors for the cold');
  }
  if (!list.length && parsed.length >= 3 && !patterns.length) good.push('all neutral colors');

  return { score: Math.round(score * 100) / 100, issues, good };
}


const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
