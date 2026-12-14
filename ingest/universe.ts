// Which items count as WoW Forever raid items:
//  1. anything a web source attributes to one of the three raids (boss, trash, token, quest)
//  2. raid quest rewards (quests.ts)
//  3. "unsourced" datamined epics: new Forever epics at raid item level that no source places yet
import fs from 'node:fs/promises';
import path from 'node:path';
import type { Row } from '../datamine/lib/csv.ts';
import { WEB_CACHE } from '../datamine/lib/paths.ts';
import { RAID_QUESTS } from './quests.ts';
import type { Claim } from './sources/common.ts';

// Forever's raid-era items start at 278000 (earlier 27xxxx IDs are PvP/reputation gear)
export const NEW_ID_FLOOR = 278000;
export const RAID_ILVL = 65;
/** PvP vendor sets share the raid item level; they are not raid loot. */
const NOT_RAID = /^Premier |^(Grand Marshal|High Warlord|Field Marshal|Warlord|General)'s /;

export async function loadClaims(): Promise<Claim[]> {
  return JSON.parse(await fs.readFile(path.join(WEB_CACHE, 'claims.json'), 'utf8'));
}

export interface Universe {
  ids: Set<number>;
  claimed: Set<number>;
  questRewards: Set<number>;
  unsourced: Set<number>;
}

/**
 * @param sparse current ItemSparse (shipped + hotfixes)
 * @param searchName current ItemSearchName (name/quality/ilvl even when ItemSparse is hidden)
 * @param item current Item (class/subclass)
 */
export function computeUniverse(claims: Claim[], sparse: Map<number, Row>, searchName: Map<number, Row>, item: Map<number, Row>): Universe {
  const claimed = new Set(claims.map((c) => c.itemId).filter((x): x is number => !!x));
  const questRewards = new Set(RAID_QUESTS.flatMap((q) => [...q.starter, ...q.rewards]));
  const unsourced = new Set<number>();
  const consider = (id: number, r: Row) => {
    if (id < NEW_ID_FLOOR || claimed.has(id)) return;
    const quality = Number(r.OverallQualityID);
    const ilvl = Number(r.ItemLevel);
    const req = Number(r.RequiredLevel);
    const cls = Number(item.get(id)?.ClassID ?? -1);
    // ItemSearchName has no Bonding column: for items whose ItemSparse row is still hidden, binding is
    // unknown, so it must not rule them out (the other checks still apply).
    const bop = r.Bonding == null || r.Bonding === '' ? true : Number(r.Bonding) === 1;
    const rep = Number(r.MinFactionID) > 0;
    if (quality >= 4 && ilvl >= RAID_ILVL && req >= 60 && (cls === 2 || cls === 4) && bop && !rep && !NOT_RAID.test(r.Display_lang ?? '')) {
      unsourced.add(id);
    }
  };
  for (const [id, r] of sparse) consider(id, r);
  for (const [id, r] of searchName) if (!sparse.has(id)) consider(id, r);
  return { ids: new Set([...claimed, ...questRewards, ...unsourced]), claimed, questRewards, unsourced };
}
