// Loading shipped tables (wago CSV cache) and merging local DBCache hotfix snapshots over them.
import fs from 'node:fs/promises';
import path from 'node:path';
import type { Row } from '../datamine/lib/csv.ts';
import type { TableHotfix } from '../datamine/lib/dbcache.ts';
import { CLASSIC_PRODUCT, FOREVER_PRODUCT, HOTFIX_DIR } from '../datamine/lib/paths.ts';
import { fullVersion, getBuilds, getTable, type WagoBuild } from '../datamine/lib/wago.ts';
import type { BudgetTables } from './stats.ts';

export interface HotfixSnapshot {
  file: string;
  build: string;
  capturedAt: string;
  sha: string;
  tables: Record<string, TableHotfix[]>;
}

export async function hotfixSnapshots(): Promise<HotfixSnapshot[]> {
  const files = (await fs.readdir(HOTFIX_DIR).catch(() => [] as string[])).filter((f) => f.endsWith('.json')).sort();
  const out: HotfixSnapshot[] = [];
  // A client newer than the fetched tables has nothing to apply its hotfixes to until a full update.
  const listed = await getBuilds(FOREVER_PRODUCT);
  for (const f of files) {
    const version = fullVersion(listed, f.split('-')[0]);
    if (!listed.some((b) => b.version === version)) continue;
    out.push({ file: f, ...JSON.parse(await fs.readFile(path.join(HOTFIX_DIR, f), 'utf8')) });
  }
  return out.sort((a, b) => a.capturedAt.localeCompare(b.capturedAt));
}

export const byId = (rows: Row[] | null) => new Map((rows ?? []).map((r) => [Number(r.ID), r]));

/** Shipped rows of table@build, with a hotfix snapshot applied when given (DBCD semantics). */
export async function tableAt(table: string, build: string, snap?: HotfixSnapshot): Promise<Map<number, Row>> {
  const base = byId(await getTable(table, build));
  const fixes = snap && snap.build === build ? snap.tables[table] : undefined;
  if (fixes) {
    for (const f of fixes) {
      if (f.row) base.set(f.recordId, f.row);
      else if (f.state !== 4) base.delete(f.recordId);
    }
  }
  return base;
}

const DAMAGE_TABLES = [
  'ItemDamageOneHand', 'ItemDamageOneHandCaster', 'ItemDamageTwoHand', 'ItemDamageTwoHandCaster',
  'ItemDamageRanged', 'ItemDamageWand', 'ItemDamageThrown',
];

export async function budgetTables(build: string, snap?: HotfixSnapshot): Promise<BudgetTables> {
  const damage: BudgetTables['damage'] = {};
  for (const t of DAMAGE_TABLES) damage[t] = await tableAt(t, build, snap);
  return {
    rpp: await tableAt('RandPropPoints', build, snap),
    armorTotal: await tableAt('ItemArmorTotal', build, snap),
    armorQuality: await tableAt('ItemArmorQuality', build, snap),
    armorLocation: await tableAt('ArmorLocation', build, snap),
    armorShield: await tableAt('ItemArmorShield', build, snap),
    damage,
  };
}

/**
 * The newest build we have the client's hotfixes for. Most raid items exist only as hotfixes, so a build
 * released before the client has been patched and logged in to would show nearly all of them as hidden.
 */
export function currentBuild(forever: Pick<WagoBuild, 'version'>[], snaps: Pick<HotfixSnapshot, 'build'>[]): string {
  const have = new Set(snaps.map((s) => s.build));
  return (forever.findLast((b) => have.has(b.version)) ?? forever.at(-1)!).version;
}

export interface Builds {
  forever: WagoBuild[];
  latest: WagoBuild;
  classic: WagoBuild;
}

export async function builds(): Promise<Builds> {
  const forever = await getBuilds(FOREVER_PRODUCT);
  const classic = (await getBuilds(CLASSIC_PRODUCT)).at(-1)!;
  return { forever, latest: forever.at(-1)!, classic };
}

/** ItemXItemEffect + ItemEffect → per-item effect refs. */
export function effectIndex(itemX: Map<number, Row>, effects: Map<number, Row>) {
  const out = new Map<number, { spellId: number; trigger: number; charges: number; cooldownMs: number }[]>();
  const push = (itemId: number, e: Row | undefined) => {
    if (!e) return;
    const list = out.get(itemId) ?? [];
    list.push({
      spellId: Number(e.SpellID),
      trigger: Number(e.TriggerType),
      charges: Number(e.Charges) || 0,
      cooldownMs: Math.max(0, Number(e.CoolDownMSec) || 0),
    });
    out.set(itemId, list);
  };
  if (itemX.size) for (const x of itemX.values()) push(Number(x.ItemID), effects.get(Number(x.ItemEffectID)));
  else for (const e of effects.values()) if (e.ParentItemID) push(Number(e.ParentItemID), e);
  for (const list of out.values()) list.sort((a, b) => a.trigger - b.trigger || a.spellId - b.spellId);
  return out;
}
