import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/db';
import type { Item, OutfitLog, Settings, Slot } from '../domain/types';

export function useSlots(includeHidden = false): Slot[] | undefined {
  return useLiveQuery(async () => {
    const s = await db.slots.orderBy('order').toArray();
    return includeHidden ? s : s.filter((x) => !x.hidden);
  }, [includeHidden]);
}

export function useItems(): Item[] | undefined {
  return useLiveQuery(() => db.items.orderBy('createdAt').toArray(), []);
}

export function useLogs(): OutfitLog[] | undefined {
  return useLiveQuery(() => db.logs.orderBy('date').reverse().toArray(), []);
}

export function useSettings(): Settings | undefined {
  return useLiveQuery(() => db.settings.get('settings'), []);
}

export function wearCounts(logs: OutfitLog[] | undefined): Map<string, number> {
  const m = new Map<string, number>();
  for (const l of logs ?? []) for (const id of new Set(Object.values(l.picks))) if (id) m.set(id, (m.get(id) ?? 0) + 1);
  return m;
}
