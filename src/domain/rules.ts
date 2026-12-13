/**
 * Hard personal rules: combinations the person never wears. Suggestions never break them;
 * a hand-built outfit that does gets a hint.
 */
import type { Item } from './types';

const text = (i: Item) => [i.name, i.color, i.notes].filter(Boolean).join(' ').toLowerCase().replace(/[^a-z0-9]+/g, ' ');

export const isQuarterZip = (i: Item) => /\b(quarter ?zip|qtr ?zip|1 4 zip)\b/.test(text(i)) || /\bquarterzip\b/.test(text(i));
export const isFleece = (i: Item) => /\bfleece\b/.test(text(i));

export const LAYER_TRIO = ['sweatshirt', 'jacket', 'coat'];

/** The quarter zip and fleece pair in these items, if any (two different items). */
export function quarterZipFleece(items: Item[]): [Item, Item] | null {
  for (const q of items) if (isQuarterZip(q)) for (const f of items) if (f.id !== q.id && isFleece(f)) return [q, f];
  return null;
}

export function hardConflicts(pieces: { slotId: string; item: Item }[]): string[] {
  const out: string[] = [];
  if (quarterZipFleece(pieces.map((p) => p.item))) out.push('Quarter zips don’t go with fleece');
  if (LAYER_TRIO.every((s) => pieces.some((p) => p.slotId === s))) out.push('Sweatshirt, jacket and coat is one layer too many');
  return out;
}
