import type { Slot } from '../domain/types';

const s = (id: string, name: string, order: number, core = false): Slot => ({ id, name, order, hidden: false, isCustom: false, core });

export const DEFAULT_SLOTS: Slot[] = [
  s('hat', 'Hat', 0),
  s('sunglasses', 'Sunglasses', 1),
  s('coat', 'Coat', 2),
  s('jacket', 'Jacket', 3),
  s('shirt', 'Shirt', 4, true),
  s('watch', 'Watch', 5),
  s('belt', 'Belt', 6),
  s('pants', 'Pants', 7, true),
  s('socks', 'Socks', 8),
  s('shoes', 'Shoes', 9, true),
];
