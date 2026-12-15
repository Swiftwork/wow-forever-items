// The current Forever view: the newest usable build's shipped tables with the newest local hotfix snapshot on top.
import type { Row } from '../datamine/lib/csv.ts';
import { budgetTables, builds, currentBuild, hotfixSnapshots, tableAt, type HotfixSnapshot } from './data.ts';
import type { BudgetTables } from './stats.ts';

export interface Current {
  build: string;
  snapshot: HotfixSnapshot | undefined;
  t: Record<string, Map<number, Row>>;
  budget: BudgetTables;
}

export const CURRENT_TABLES = [
  'Item', 'ItemSparse', 'ItemSearchName', 'ItemEffect', 'ItemXItemEffect', 'ItemSet', 'ItemSetSpell',
  'Spell', 'SpellName', 'SpellEffect', 'SpellAuraOptions', 'SpellDuration', 'SpellMisc', 'DungeonEncounter',
];

/** The view of `version` (default: see currentBuild) with that build's newest snapshot. */
export async function loadCurrent(version?: string): Promise<Current> {
  const snaps = await hotfixSnapshots();
  const { forever, latest } = await builds();
  const build = version ?? currentBuild(forever, snaps);
  if (!version && build !== latest.version) {
    console.warn(`! Build ${latest.version} is out, but there are no hotfixes from your client for it yet: staying on ${build}. Update the game and log in, then run this again.`);
  }
  const snapshot = snaps.findLast((s) => s.build === build);
  const t: Record<string, Map<number, Row>> = {};
  for (const name of CURRENT_TABLES) t[name] = await tableAt(name, build, snapshot);
  return { build, snapshot, t, budget: await budgetTables(build, snapshot) };
}
