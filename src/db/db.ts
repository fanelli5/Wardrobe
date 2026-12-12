import Dexie, { type EntityTable } from 'dexie';
import type { Affinity, Item, OutfitLog, Settings, Slot } from '../domain/types';
import { DEFAULT_SLOTS } from './seed';

export class WardrobeDB extends Dexie {
  slots!: EntityTable<Slot, 'id'>;
  items!: EntityTable<Item, 'id'>;
  logs!: EntityTable<OutfitLog, 'date'>;
  affinity!: EntityTable<Affinity, 'key'>;
  settings!: EntityTable<Settings, 'id'>;

  constructor() {
    super('wardrobe');
    this.version(1).stores({
      slots: 'id, order',
      items: 'id, slotId, *alsoSlotIds, archived, createdAt, cutoutStatus',
      logs: 'date',
      affinity: 'key',
      settings: 'id',
    });
  }
}

export const db = new WardrobeDB();

export const DEFAULT_SETTINGS: Settings = { id: 'settings', units: 'F', itemsSinceBackup: 0, installHintSeen: false };

export async function ensureSeeded(): Promise<void> {
  await db.transaction('rw', db.slots, db.settings, async () => {
    if ((await db.slots.count()) === 0) await db.slots.bulkAdd(DEFAULT_SLOTS.map((s) => ({ ...s })));
    if (!(await db.settings.get('settings'))) await db.settings.add({ ...DEFAULT_SETTINGS });
  });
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
