// Datamine step 1: shipped DB2 tables per build (wago CSV, cached) + a snapshot of the local hotfix cache.
//   node datamine/extract.ts            all Forever builds + Classic baseline + local DBCache snapshot
//   node datamine/extract.ts --latest   only the latest Forever build (+ Classic + DBCache)
//   node datamine/extract.ts --local    no network: only snapshot the local DBCache (shipped tables come from the cache)
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { readDbCache, tableHotfixes } from './lib/dbcache.ts';
import { CLASSIC_PRODUCT, DATA, DBCACHE_FILE, FOREVER_PRODUCT, HOTFIX_DIR } from './lib/paths.ts';
import { getBuilds, getTable } from './lib/wago.ts';

/** Tables whose values can change an item's computed tooltip: fetched for every build. */
export const ITEM_TABLES = [
  'Item', 'ItemSparse', 'ItemEffect', 'ItemXItemEffect', 'ItemSet', 'ItemSetSpell',
  'RandPropPoints', 'ItemArmorQuality', 'ItemArmorTotal', 'ArmorLocation', 'ItemArmorShield',
  'ItemDamageOneHand', 'ItemDamageOneHandCaster', 'ItemDamageTwoHand', 'ItemDamageTwoHandCaster',
  'ItemDamageRanged', 'ItemDamageWand', 'ItemDamageThrown',
];
/** Lookup tables only needed for the latest build. */
export const LATEST_TABLES = [
  'SpellName', 'Spell', 'SpellEffect', 'SpellAuraOptions', 'SpellMisc', 'SpellDuration',
  'ChrClasses', 'Map', 'DungeonEncounter', 'ItemNameDescription', 'Creature',
];
export const CLASSIC_TABLES = ['Item', 'ItemSparse', 'ItemEffect', 'ItemXItemEffect', 'SpellName', 'SpellEffect', 'Spell'];
/** Tables decoded out of DBCache.bin. */
export const HOTFIX_TABLES = [...ITEM_TABLES, ...LATEST_TABLES.filter((t) => t !== 'Map' && t !== 'ChrClasses'), 'ItemSearchName'];

const args = new Set(process.argv.slice(2));

async function fetchBuild(build: string, tables: string[]) {
  const counts: string[] = [];
  for (const t of tables) {
    const rows = await getTable(t, build);
    counts.push(`${t}:${rows?.length ?? '-'}`);
  }
  console.log(build, counts.join(' '));
}

async function snapshotDbCache() {
  const bytes = await fs.readFile(DBCACHE_FILE);
  const sha = createHash('sha256').update(bytes).digest('hex').slice(0, 16);
  const stat = await fs.stat(DBCACHE_FILE);
  const cache = await readDbCache(DBCACHE_FILE);
  const stamp = stat.mtime.toISOString().replace(/[:.]/g, '-');
  const name = `${cache.build}-${stamp}-${sha}`;
  const dir = path.join(DATA, 'dbcache');
  await fs.mkdir(dir, { recursive: true });
  await fs.mkdir(HOTFIX_DIR, { recursive: true });
  const existing = await fs.readdir(HOTFIX_DIR);
  if (existing.some((f) => f.includes(sha))) {
    console.log('DBCache unchanged since last snapshot', sha);
    return;
  }
  await fs.writeFile(path.join(dir, `${name}.bin`), bytes);
  const build = `1.60.1.${cache.build}`;
  const out: Record<string, unknown> = { build, capturedAt: stat.mtime.toISOString(), sha, tables: {} };
  for (const t of HOTFIX_TABLES) {
    try {
      (out.tables as Record<string, unknown>)[t] = await tableHotfixes(cache, t, build);
    } catch (e) {
      console.warn(`hotfix decode ${t}:`, (e as Error).message);
    }
  }
  await fs.writeFile(path.join(HOTFIX_DIR, `${name}.json`), JSON.stringify(out));
  console.log('DBCache snapshot', name);
}

if (args.has('--local')) {
  // Daily mode: the shipped tables only change with a client patch, so reuse what is cached and read the client.
  const latest = (await getBuilds(FOREVER_PRODUCT)).at(-1);
  const cache = await readDbCache(DBCACHE_FILE);
  const client = `1.60.1.${cache.build}`;
  if (latest && client !== latest.version) {
    console.warn(`! The client is on build ${client} but the cached tables are for ${latest.version}. Run a full \`pnpm update-db\` to fetch the new build.`);
  }
} else {
  const forever = await getBuilds(FOREVER_PRODUCT, { refresh: true });
  const latest = forever.at(-1)!;
  const targets = args.has('--latest') ? [latest] : forever;
  for (const b of targets) await fetchBuild(b.version, ITEM_TABLES);
  await fetchBuild(latest.version, LATEST_TABLES);

  const classic = (await getBuilds(CLASSIC_PRODUCT)).at(-1)!;
  await fetchBuild(classic.version, CLASSIC_TABLES);
}

await snapshotDbCache();
