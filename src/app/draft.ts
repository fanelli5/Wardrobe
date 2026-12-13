import { useSyncExternalStore } from 'react';
import type { Occasion, Outfit, OutfitLog } from '../domain/types';

/** Today's outfit-in-progress. Lives outside React so it survives tab switches. */
export interface Draft {
  date: string;
  picks: Outfit;
  kept: string[];
  source: OutfitLog['source'];
  lastSuggestion: Outfit | null;
  initialised: boolean;
  /** The person changed something by hand; never replace their outfit automatically. */
  touched: boolean;
  /** Closet contents the automatic suggestion was made from. */
  basis: string;
  queue: Outfit[];
  queueKey: string;
  /** Where today's outfit is for. Resets to Everyday each day. */
  occasion: Occasion;
}

const blank = (date = ''): Draft => ({ date, picks: {}, kept: [], source: 'manual', lastSuggestion: null, initialised: false, touched: false, basis: '', queue: [], queueKey: '', occasion: 'everyday' });

let draft: Draft = blank();
const listeners = new Set<() => void>();

export const getDraft = () => draft;
export function setDraft(patch: Partial<Draft> | ((d: Draft) => Partial<Draft>)) {
  draft = { ...draft, ...(typeof patch === 'function' ? patch(draft) : patch) };
  listeners.forEach((l) => l());
}
export function resetDraft(date = '') { draft = blank(date); listeners.forEach((l) => l()); }

export function useDraft(): Draft {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, getDraft);
}
