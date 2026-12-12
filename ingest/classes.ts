// Who can use an item: AllowableClass mask, then level-60 armor and weapon proficiencies.
import { CLASSES } from './stats.ts';

const ALL = Object.keys(CLASSES).map(Number);

/** armor subclass → classes that can wear it at 60 */
const ARMOR: Record<number, number[]> = {
  1: ALL,
  2: [1, 2, 3, 4, 7, 11],
  3: [1, 2, 3, 7],
  4: [1, 2],
  6: [1, 2, 7],
  7: [2],
  8: [11],
  9: [7],
};

/** weapon subclass → classes */
const WEAPON: Record<number, number[]> = {
  0: [1, 2, 3, 7],
  1: [1, 2, 3, 7],
  2: [1, 3, 4],
  3: [1, 3, 4],
  4: [1, 2, 4, 5, 7, 11],
  5: [1, 2, 7, 11],
  6: [1, 2, 3, 11],
  7: [1, 2, 3, 4, 8, 9],
  8: [1, 2, 3],
  10: [1, 3, 5, 7, 8, 9, 11],
  13: [1, 3, 4, 7, 11],
  15: [1, 3, 4, 5, 7, 8, 9, 11],
  16: [1, 3, 4],
  18: [1, 3, 4],
  19: [5, 8, 9],
};

export function usableClasses(classId: number, subclass: number, invType: number, allowableClass: number): number[] {
  let list = ALL;
  if (classId === 4 && ![2, 11, 12, 16, 23].includes(invType)) list = ARMOR[subclass] ?? ALL;
  if (classId === 2) list = WEAPON[subclass] ?? ALL;
  if (allowableClass > 0 && (allowableClass & 0x7ff) !== 0x7ff) list = list.filter((c) => allowableClass & (1 << (c - 1)));
  return list;
}

export const classKey = (id: number) => CLASSES[id]?.toLowerCase() ?? `class${id}`;
