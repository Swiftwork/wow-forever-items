// Raid quest rewards. Classic DB2 carries no quest reward data, so these are curated: the
// quest-starting drop, its quest, and the reward items (Classic's Onyxia chain, verified to exist
// in the Forever client by their Wowhead Forever tooltips). Add Forever's new chains here once
// their rewards are known (The Darkened Glaive, the corrupted gemstone).
import type { RaidKey } from './sources/common.ts';

export interface RaidQuest {
  raid: RaidKey;
  boss: string | null;
  starter: number[];
  quest: string;
  rewards: number[];
  note?: string;
}

export const RAID_QUESTS: RaidQuest[] = [
  {
    raid: 'onyxia',
    boss: 'onyxia',
    starter: [18422, 18423],
    quest: 'Victory for the Alliance / Victory for the Horde',
    rewards: [18403, 18404, 18406],
  },
  {
    raid: 'onyxia',
    boss: 'onyxia',
    starter: [18705],
    quest: 'Mature Black Dragon Sinew (hunter)',
    rewards: [18714],
    note: 'Classic reward; Forever may differ',
  },
];
