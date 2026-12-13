import type { Outfit, OutfitLog } from './types';
import { occasionKey } from './occasion';

export const pairKey = (a: string, b: string) => (a < b ? `p:${a}|${b}` : `p:${b}|${a}`);
export const bandKey = (itemId: string, band: string) => `b:${itemId}|${band}`;

function add(m: Map<string, number>, k: string, v: number) {
  const n = (m.get(k) ?? 0) + v;
  if (n === 0) m.delete(k);
  else m.set(k, n);
}

function picked(o: Outfit): string[] {
  return [...new Set(Object.values(o).filter((v): v is string => !!v))];
}

function logDeltas(log: OutfitLog, sign: number, into: Map<string, number>) {
  const ids = picked(log.picks);
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) add(into, pairKey(ids[i], ids[j]), sign);
  if (log.weather) for (const id of ids) add(into, bandKey(id, log.weather.band), sign);
  if (log.occasion && log.occasion !== 'everyday') for (const id of ids) add(into, occasionKey(id, log.occasion), sign);
}

/** Affinity changes for logging `next`, replacing `prev` (same day) if there was one. */
export function applyLog(prev: OutfitLog | undefined, next: OutfitLog): Map<string, number> {
  const m = new Map<string, number>();
  if (prev) logDeltas(prev, -1, m);
  logDeltas(next, 1, m);
  return m;
}

/** Affinity changes for rejecting a suggestion: -1 on pairs that involve a non-kept slot. */
export function applyReject(suggested: Outfit, kept: Outfit): Map<string, number> {
  const m = new Map<string, number>();
  const entries = Object.entries(suggested).filter(([, v]) => !!v) as [string, string][];
  for (let i = 0; i < entries.length; i++)
    for (let j = i + 1; j < entries.length; j++) {
      const [sa, a] = entries[i];
      const [sb, b] = entries[j];
      if (a === b) continue;
      if (sa in kept && sb in kept) continue;
      add(m, pairKey(a, b), -1);
    }
  return m;
}
