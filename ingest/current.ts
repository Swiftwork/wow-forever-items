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

export async function loadCurrent(): Promise<Current> {
  const { latest } = await builds();
  const snaps = await hotfixSnapshots();
  const snapshot = snaps.filter((s) => s.build === latest.version).at(-1) ?? snaps.at(-1);
  const t: Record<string, Map<number, Row>> = {};
  for (const name of CURRENT_TABLES) t[name] = await tableAt(name, latest.version, snapshot);
  return { build: latest.version, snapshot, t, budget: await budgetTables(latest.version, snapshot) };
}
