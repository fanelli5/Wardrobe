import { db } from './db';

export async function loadAffinity(): Promise<Map<string, number>> {
  return new Map((await db.affinity.toArray()).map((a) => [a.key, a.score]));
}

/** Add deltas to stored affinity scores (inside the caller's transaction if there is one). */
export async function commitDeltas(deltas: Map<string, number>): Promise<void> {
  const keys = [...deltas.keys()];
  if (!keys.length) return;
  const cur = await db.affinity.bulkGet(keys);
  await db.affinity.bulkPut(keys.map((k, i) => ({ key: k, score: (cur[i]?.score ?? 0) + deltas.get(k)! })));
}
