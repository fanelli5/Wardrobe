import type { Item, OutfitLog } from './types';

export function daysBetween(a: string, b: string): number {
  const [y1, m1, d1] = a.split('-').map(Number);
  const [y2, m2, d2] = b.split('-').map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000);
}

export interface Stats { mostWorn: { item: Item; count: number }[]; idle: Item[]; never: Item[] }

export function stats(items: Item[], logs: OutfitLog[], today: string, top = 5): Stats {
  const count = new Map<string, number>();
  const last = new Map<string, string>();
  for (const l of logs) {
    for (const id of new Set(Object.values(l.picks))) {
      if (!id) continue;
      count.set(id, (count.get(id) ?? 0) + 1);
      if (!last.has(id) || last.get(id)! < l.date) last.set(id, l.date);
    }
  }
  const active = items.filter((i) => !i.archived);
  return {
    mostWorn: active.filter((i) => count.has(i.id)).map((item) => ({ item, count: count.get(item.id)! })).sort((a, b) => b.count - a.count).slice(0, top),
    idle: active.filter((i) => last.has(i.id) && daysBetween(last.get(i.id)!, today) >= 60),
    never: active.filter((i) => !count.has(i.id)),
  };
}
