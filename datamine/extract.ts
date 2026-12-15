// Datamine step 1: shipped DB2 tables per build (wago CSV, cached) + a snapshot of the local hotfix cache.
//   node datamine/extract.ts            all Forever builds + Classic baseline + local DBCache snapshot
//   node datamine/extract.ts --latest   only the latest Forever build (+ Classic + DBCache)
//   node datamine/extract.ts --local    no network: only snapshot the local DBCache (shipped tables come from the cache)
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { readDbCache, tableHotfixes } from './lib/dbcache.ts';
import { CLASSIC_PRODUCT, DATA, DBCACHE_FILE, FOREVER_PRODUCT, HOTFIX_DIR } from './lib/paths.ts';
import { fullVersion, getBuilds, getTable } from './lib/wago.ts';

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
  'ChrClasses', 'Map', 'DungeonEncounter', 'ItemNameDescription', 'Creature', 'ItemSearchName',
];
export const CLASSIC_TABLES = ['Item', 'ItemSparse', 'ItemEffect', 'ItemXItemEffect', 'SpellName', 'SpellEffect', 'Spell'];
/** Tables decoded out of DBCache.bin. */
export const HOTFIX_TABLES = [...ITEM_TABLES, ...LATEST_TABLES.filter((t) => t !== 'Map' && t !== 'ChrClasses')];

const args = new Set(process.argv.slice(2));

async function fetchBuild(build: string, tables: string[]) {
  const counts: string[] = [];
  for (const t of tables) {
    const rows = await getTable(t, build);
    counts.push(`${t}:${rows?.length ?? '-'}`);
  }
  console.log(build, counts.join(' '));
}

const BIN_DIR = path.join(DATA, 'dbcache');

/** Keep a copy of the client's hotfix cache, named <build>-<mtime>-<sha>. */
async function snapshotDbCache() {
  const bytes = await fs.readFile(DBCACHE_FILE);
  const sha = createHash('sha256').update(bytes).digest('hex').slice(0, 16);
  const stat = await fs.stat(DBCACHE_FILE);
  const cache = await readDbCache(DBCACHE_FILE);
  await fs.mkdir(BIN_DIR, { recursive: true });
  if ((await fs.readdir(BIN_DIR)).some((f) => f.endsWith(`-${sha}.bin`))) {
    console.log('DBCache unchanged since last snapshot', sha);
    return;
  }
  const name = `${cache.build}-${stat.mtime.toISOString().replace(/[:.]/g, '-')}-${sha}`;
  await fs.writeFile(path.join(BIN_DIR, `${name}.bin`), bytes);
  console.log('DBCache snapshot', name);
}

/**
 * Decode every kept copy that has no decoded snapshot yet. One that cannot be decoded completely (a new
 * client build whose table definitions are not here yet) is not written, so the next run tries it again.
 * Returns how many are still waiting.
 */
async function decodeSnapshots(): Promise<number> {
  await fs.mkdir(HOTFIX_DIR, { recursive: true });
  const done = new Set(await fs.readdir(HOTFIX_DIR));
  const builds = await getBuilds(FOREVER_PRODUCT);
  let waiting = 0;
  for (const f of (await fs.readdir(BIN_DIR)).filter((x) => x.endsWith('.bin')).sort()) {
    const name = f.slice(0, -'.bin'.length);
    if (done.has(`${name}.json`)) continue;
    const m = /^(\d+)-(\d{4}-\d\d-\d\d)T(\d\d)-(\d\d)-(\d\d)-(\d{3})Z-([0-9a-f]+)$/.exec(name);
    if (!m) continue;
    const build = fullVersion(builds, m[1]);
    const tables: Record<string, unknown> = {};
    try {
      const cache = await readDbCache(path.join(BIN_DIR, f));
      for (const t of HOTFIX_TABLES) tables[t] = await tableHotfixes(cache, t, build);
    } catch (e) {
      console.warn(`! Hotfix snapshot ${name} could not be decoded yet: ${(e as Error).message}`);
      waiting++;
      continue;
    }
    const capturedAt = `${m[2]}T${m[3]}:${m[4]}:${m[5]}.${m[6]}Z`;
    const file = path.join(HOTFIX_DIR, `${name}.json`);
    await fs.writeFile(`${file}.tmp`, JSON.stringify({ build, capturedAt, sha: m[7], tables }));
    await fs.rename(`${file}.tmp`, file);
    console.log('decoded', name);
  }
  return waiting;
}

if (args.has('--local')) {
  // Daily mode: the shipped tables only change with a client patch, so reuse what is cached and read the client.
  const builds = await getBuilds(FOREVER_PRODUCT);
  const client = fullVersion(builds, (await readDbCache(DBCACHE_FILE)).build);
  if (!builds.some((b) => b.version === client)) {
    console.warn(`! The client is on build ${client} but the cached tables only go up to ${builds.at(-1)?.version}. Run a full \`pnpm update-db\` to fetch the new build.`);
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
// Offline, a new build simply waits for the next full update. A full update has just fetched everything
// there is, so stop here rather than build a database without the client's newest hotfixes.
if ((await decodeSnapshots()) && !args.has('--local')) process.exit(1);
