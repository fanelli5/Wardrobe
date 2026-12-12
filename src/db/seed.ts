import type { Slot } from '../domain/types';

const s = (id: string, name: string, order: number, core = false): Slot => ({ id, name, order, hidden: false, isCustom: false, core });

export const DEFAULT_SLOTS: Slot[] = [
  s('hat', 'Hat', 0),
  s('sunglasses', 'Sunglasses', 1),
  s('coat', 'Coat', 2),
  s('jacket', 'Jacket', 3),
  s('sweatshirt', 'Sweatshirt', 4),
  s('overshirt', 'Overshirt', 5),
  s('sweater', 'Sweater', 6),
  s('shirt', 'Shirt', 7, true),
  s('watch', 'Watch', 8),
  s('belt', 'Belt', 9),
  s('pants', 'Pants', 10, true),
  s('socks', 'Socks', 11),
  s('shoes', 'Shoes', 12, true),
];

/** Mid-layers worn between Shirt and Jacket. Added to older installs on start-up; suggestions use at most one. */
export const MID_LAYER_IDS = ['sweatshirt', 'overshirt', 'sweater'];
