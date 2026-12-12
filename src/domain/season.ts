import type { Season } from './types';

const NORTH: Season[] = ['winter', 'winter', 'spring', 'spring', 'spring', 'summer', 'summer', 'summer', 'fall', 'fall', 'fall', 'winter'];
const FLIP: Record<Season, Season> = { winter: 'summer', summer: 'winter', spring: 'fall', fall: 'spring' };

/** Meteorological seasons (Dec-Feb winter in the north), flipped south of the equator. */
export function seasonFor(date: Date, lat: number): Season {
  const s = NORTH[date.getMonth()];
  return lat < 0 ? FLIP[s] : s;
}
