import { db } from './db';
import { commitDeltas } from './affinity';
import { applyLog } from '../domain/learn';
import type { OutfitLog } from '../domain/types';

/** Save a day's outfit and update learned taste, replacing that day's earlier log if any. */
export async function saveLog(next: OutfitLog): Promise<void> {
  await db.transaction('rw', db.logs, db.affinity, async () => {
    const prev = await db.logs.get(next.date);
    await db.logs.put(next);
    await commitDeltas(applyLog(prev, next));
  });
}
