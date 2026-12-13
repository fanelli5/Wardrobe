export type Warmth = 'light' | 'medium' | 'heavy';

export type Occasion = 'everyday' | 'casual' | 'class' | 'date' | 'bars' | 'club' | 'formal' | 'gym' | 'outdoors' | 'workwear' | 'job' | 'beach';
export type Season = 'spring' | 'summer' | 'fall' | 'winter';
export type Band = 'hot' | 'warm' | 'cool' | 'cold' | 'freezing';
export const SEASONS: Season[] = ['spring', 'summer', 'fall', 'winter'];

export interface Slot {
  id: string;
  name: string;
  order: number;
  hidden: boolean;
  isCustom: boolean;
  core: boolean;
}

export type CutoutStatus = 'pending' | 'done' | 'failed' | 'skipped';

export interface Item {
  id: string;
  slotId: string;
  alsoSlotIds: string[];
  name?: string;
  color?: string;
  /** No longer used or edited; kept so older saved items and backups still load unchanged. */
  warmth?: Warmth;
  seasons: Season[];
  notes?: string;
  /** "Good for" tags. When set, the item is only suggested for these occasions (and Everyday). */
  occasions?: Occasion[];
  original: Blob;
  cutout?: Blob;
  thumb: Blob;
  cutoutStatus: CutoutStatus;
  /** Cutout runs started but not finished. A run that kills the page never gets to record its own failure. */
  cutoutAttempts?: number;
  archived: boolean;
  createdAt: number;
  updatedAt: number;
}

/** slotId -> itemId, or null for "None" */
export type Outfit = Record<string, string | null>;

export interface WeatherSnapshot { band: Band; high: number; low: number; code: number }

export interface OutfitLog {
  date: string; // local YYYY-MM-DD
  picks: Outfit;
  weather?: WeatherSnapshot;
  source: 'manual' | 'suggestion' | 'edited-suggestion';
  /** Left out for Everyday. */
  occasion?: Occasion;
}

export interface Affinity { key: string; score: number }

export interface Forecast {
  fetchedAt: number;
  date: string;
  high: number; // °F
  low: number; // °F
  apparentHigh: number; // °F
  code: number;
  precip: number;
}

export interface Place { lat: number; lon: number; name: string }

export interface Settings {
  id: 'settings';
  location?: Place;
  units: 'F' | 'C';
  lastBackupAt?: number;
  itemsSinceBackup: number;
  persisted?: boolean;
  installHintSeen: boolean;
  backupBannerSnoozedUntil?: number;
  lastForecast?: Forecast;
}
