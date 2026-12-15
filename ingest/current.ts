// The current Forever view: latest build's shipped tables with the newest local hotfix snapshot on top.
import type { Row } from '../datamine/lib/csv.ts';
import { budgetTables, builds, hotfixSnapshots, tableAt, type HotfixSnapshot } from './data.ts';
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

/** The latest build's view, or an earlier build's when given (with that build's newest snapshot). */
export async function loadCurrent(version?: string): Promise<Current> {
  const build = version ?? (await builds()).latest.version;
  const snaps = await hotfixSnapshots();
  const snapshot = snaps.filter((s) => s.build === build).at(-1) ?? snaps.at(-1);
  const t: Record<string, Map<number, Row>> = {};
  for (const name of CURRENT_TABLES) t[name] = await tableAt(name, build, snapshot);
  return { build, snapshot, t, budget: await budgetTables(build, snapshot) };
}
