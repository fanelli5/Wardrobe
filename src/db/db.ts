import Dexie, { type EntityTable } from 'dexie';
import type { Affinity, Item, OutfitLog, Settings, Slot } from '../domain/types';
import { DEFAULT_SLOTS, MID_LAYER_IDS } from './seed';

export class WardrobeDB extends Dexie {
  slots!: EntityTable<Slot, 'id'>;
  items!: EntityTable<Item, 'id'>;
  logs!: EntityTable<OutfitLog, 'date'>;
  affinity!: EntityTable<Affinity, 'key'>;
  settings!: EntityTable<Settings, 'id'>;

  constructor() {
    // No live-query cache: after a save, Safari can leave cached photo Blobs pointing at replaced storage ("?" images until restart).
    super('wardrobe', { cache: 'disabled' });
    const stores = {
      slots: 'id, order',
      items: 'id, slotId, *alsoSlotIds, archived, createdAt, cutoutStatus',
      logs: 'date',
      affinity: 'key',
      settings: 'id',
    };
    this.version(1).stores(stores);
    // v2 retires the built-in Socks slot. Runs once per install: an empty Socks slot is deleted;
    // if any item uses it, it is only hidden so nothing saved is lost (Settings can show it again).
    this.version(2).stores(stores).upgrade(async (tx) => {
      const socks = await tx.table('slots').get('socks');
      if (!socks || socks.isCustom) return;
      const used = (await tx.table('items').where('slotId').equals('socks').count()) + (await tx.table('items').where('alsoSlotIds').equals('socks').count());
      if (used) await tx.table('slots').update('socks', { hidden: true });
      else await tx.table('slots').delete('socks');
    });
  }
}

export const db = new WardrobeDB();

export const DEFAULT_SETTINGS: Settings = { id: 'settings', units: 'F', itemsSinceBackup: 0, installHintSeen: false };

export async function ensureSeeded(): Promise<void> {
  await db.transaction('rw', db.slots, db.settings, async () => {
    if ((await db.slots.count()) === 0) await db.slots.bulkAdd(DEFAULT_SLOTS.map((s) => ({ ...s })));
    else await addMissingMidLayers();
    if (!(await db.settings.get('settings'))) await db.settings.add({ ...DEFAULT_SETTINGS });
  });
}

/**
 * Installs from before the mid-layer update have 10 slots. Insert any missing mid-layer slot
 * right after Jacket (in the person's current order) without touching an existing slot.
 * A slot the person already made with the same name counts as present.
 */
async function addMissingMidLayers(): Promise<void> {
  const existing = await db.slots.toArray();
  const ids = new Set(existing.map((s) => s.id));
  const names = new Set(existing.map((s) => s.name.trim().toLowerCase()));
  const missing = DEFAULT_SLOTS.filter((d) => MID_LAYER_IDS.includes(d.id) && !ids.has(d.id) && !names.has(d.name.toLowerCase()));
  if (!missing.length) return;
  const orders = existing.map((s) => s.order).sort((a, b) => a - b);
  const anchor = existing.find((s) => s.id === 'jacket')?.order ?? orders[orders.length - 1];
  const next = orders.find((o) => o > anchor) ?? anchor + 1;
  const step = (next - anchor) / (missing.length + 1);
  await db.slots.bulkAdd(missing.map((d, i) => ({ ...d, order: anchor + step * (i + 1) })));
}

export async function getSettings(): Promise<Settings> {
  return (await db.settings.get('settings')) ?? { ...DEFAULT_SETTINGS };
}

export async function patchSettings(patch: Partial<Settings>): Promise<void> {
  const cur = await getSettings();
  await db.settings.put({ ...cur, ...patch, id: 'settings' });
}

export function localDate(d: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function newId(): string {
  return crypto.randomUUID();
}
