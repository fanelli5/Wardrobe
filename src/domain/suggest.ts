import type { Band, Item, Outfit, OutfitLog, Season, Slot } from './types';
import { bandKey, pairKey } from './learn';
import { MID_LAYER_IDS } from '../db/seed';
import { colorReport } from './color';

export interface SuggestInput {
  slots: Slot[];
  items: Item[];
  affinity: Map<string, number>;
  logs: OutfitLog[];
  today: string; // local YYYY-MM-DD
  band: Band | null;
  spread: number; // forecast high minus low, °F
  season: Season;
  clear: boolean;
  /** Rain, snow or storms in today's forecast. */
  wet?: boolean;
  kept: Outfit; // only the slots the person chose to keep
  count: number;
  rng?: () => number;
}

const CANDIDATES = 300;
const COLD: Band[] = ['cold', 'freezing'];

function daysBetween(a: string, b: string): number {
  const [y1, m1, d1] = a.split('-').map(Number);
  const [y2, m2, d2] = b.split('-').map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000);
}

function eligible(item: Item, slotId: string, inp: SuggestInput): boolean {
  if (item.archived) return false;
  if (item.slotId !== slotId && !item.alsoSlotIds.includes(slotId)) return false;
  if (item.seasons.length && !item.seasons.includes(inp.season)) return false;
  return true;
}

/** Should this slot get an item today (before checking that one exists)? */
function wantsFill(slot: Slot, inp: SuggestInput, usage: (slotId: string) => number): boolean {
  if (slot.core || slot.id === 'watch') return true; // a watch goes with every outfit
  if (slot.id === 'belt') return true; // filled per outfit, only when the pants have belt loops
  const b = inp.band;
  if (b) {
    if (slot.id === 'coat') return COLD.includes(b);
    if (slot.id === 'jacket') return b === 'cool' || COLD.includes(b) || (b === 'warm' && inp.spread >= 15);
    if (slot.id === 'sunglasses') return inp.clear;
    if (slot.id === 'hat' && inp.wet) return true;
    if (MID_LAYER_IDS.includes(slot.id)) return b === 'cool' || COLD.includes(b) || (b === 'warm' && inp.spread >= 15);
  }
  return usage(slot.id) >= 0.5;
}

/** Pants without belt loops: athletic and elastic-waist styles, or the item's text says so. */
const NO_LOOPS = /\b(sweat ?pants?|sweats|joggers?|track ?pants?|trackies|athletic|gym|lounge|pajamas?|pyjamas?|pj|leggings?|tights|elastic|drawstring|no (belt )?loops?|beltless)\b/i;
export function hasBeltLoops(item: Item | undefined): boolean {
  if (!item) return false;
  return !NO_LOOPS.test([item.name, item.color, item.notes].filter(Boolean).join(' '));
}

export function suggest(inp: SuggestInput): Outfit[] {
  const rng = inp.rng ?? Math.random;
  const slots = inp.slots.filter((s) => !s.hidden).sort((a, b) => a.order - b.order);

  const bandLogs = inp.logs.filter((l) => l.date !== inp.today && (!inp.band || l.weather?.band === inp.band));
  const usage = (slotId: string) => (bandLogs.length ? bandLogs.filter((l) => !!l.picks[slotId]).length / bandLogs.length : 0);

  const lastWorn = new Map<string, number>();
  for (const l of inp.logs) {
    if (l.date === inp.today) continue;
    const d = daysBetween(l.date, inp.today);
    if (d <= 0) continue;
    for (const id of Object.values(l.picks)) if (id) lastWorn.set(id, Math.min(lastWorn.get(id) ?? Infinity, d));
  }

  const plan = slots.map((slot) => {
    if (slot.id in inp.kept) return { slot, kept: true, pool: [] as Item[] };
    const pool = wantsFill(slot, inp, usage) ? inp.items.filter((i) => eligible(i, slot.id, inp)) : [];
    return { slot, kept: false, pool };
  });
  if (!plan.some((p) => !p.kept && p.pool.length)) return [];

  // At most one mid-layer per outfit: a kept one wins, otherwise each candidate picks one at random.
  const mid = plan.filter((p) => MID_LAYER_IDS.includes(p.slot.id));
  const midKept = mid.some((p) => p.kept && inp.kept[p.slot.id]);
  const midOpen = midKept ? [] : mid.filter((p) => !p.kept && p.pool.length);

  const byId = new Map(inp.items.map((i) => [i.id, i]));
  const score = (o: Outfit): number => {
    const ids = [...new Set(Object.values(o).filter((v): v is string => !!v))];
    // Color principles: a soft term next to personal taste, which can outweigh it over time.
    let s = colorReport(Object.entries(o).filter(([, id]) => !!id).map(([slotId, id]) => ({ slotId, color: byId.get(id!)?.color })), { band: inp.band, season: inp.season }).score;
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) s += inp.affinity.get(pairKey(ids[i], ids[j])) ?? 0;
    if (inp.band) for (const id of ids) s += 0.5 * (inp.affinity.get(bandKey(id, inp.band)) ?? 0);
    for (const id of ids) {
      const d = lastWorn.get(id);
      if (d === 1) s -= 3;
      else if (d === 2) s -= 2;
      else if (d === 3) s -= 1;
    }
    return s;
  };

  const seen = new Map<string, { o: Outfit; s: number }>();
  for (let c = 0; c < CANDIDATES; c++) {
    const o: Outfit = {};
    const used = new Set<string>();
    for (const p of plan) if (p.kept && inp.kept[p.slot.id]) used.add(inp.kept[p.slot.id]!);
    const midPick = midOpen.length ? midOpen[Math.floor(rng() * midOpen.length)].slot.id : null;
    for (const p of plan) {
      if (p.kept) { o[p.slot.id] = inp.kept[p.slot.id]; continue; }
      if (MID_LAYER_IDS.includes(p.slot.id) && p.slot.id !== midPick) { o[p.slot.id] = null; continue; }
      const pool = p.pool.filter((i) => !used.has(i.id));
      const pick = pool.length ? pool[Math.floor(rng() * pool.length)] : null;
      o[p.slot.id] = pick ? pick.id : null;
      if (pick) used.add(pick.id);
    }
    // The belt follows the pants: none without pants that take one.
    const beltPlan = plan.find((p) => p.slot.id === 'belt' && !p.kept);
    if (beltPlan && !hasBeltLoops(o.pants ? byId.get(o.pants) : undefined)) {
      if (o.belt) used.delete(o.belt);
      o.belt = null;
    }
    const key = JSON.stringify(o);
    if (seen.has(key)) continue;
    seen.set(key, { o, s: score(o) + rng() * 0.3 });
  }
  return [...seen.values()].sort((a, b) => b.s - a.s).slice(0, inp.count).map((x) => x.o);
}
