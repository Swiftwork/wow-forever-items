// One command for the whole refresh: datamine → scrape → hotfix history → build items.db → sync to the share.
//   pnpm update-db [--local] [--no-sync] [--skip-scrape] [--skip-history] [--force-sync]
//   --local  no network: read the game client's hotfix cache and rebuild from cached web/wago data (the daily task)
// Each step must succeed before the next one runs, so a failed run never touches the server's database.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { DATA, DBCACHE_FILE, ROOT } from '../datamine/lib/paths.ts';

const args = new Set(process.argv.slice(2));
const sync = !args.has('--no-sync');
const local = args.has('--local');
const syncDir = process.env.SYNC_DIR;

const fail = (msg: string): never => {
  console.error(`\n✗ ${msg}`);
  process.exit(1);
};

// ---- preflight: fail in seconds, not after the slow steps ----
if (sync) {
  if (!syncDir) fail('SYNC_DIR is not set. Add SYNC_DIR=Z:\\ to .env, or run with --no-sync.');
  if (!fs.existsSync(syncDir!)) fail(`${syncDir} is not reachable. Connect the network drive, or run with --no-sync.`);
}
if (!fs.existsSync(DBCACHE_FILE)) fail(`No hotfix cache at ${DBCACHE_FILE}. Is WOW_DIR right?`);
const cacheAgeH = (Date.now() - fs.statSync(DBCACHE_FILE).mtimeMs) / 3.6e6;
if (cacheAgeH > 24) {
  console.warn(`! The game's hotfix cache is ${Math.round(cacheAgeH / 24)} day(s) old. Log in to WoW Forever first to pick up new hotfixes.`);
}

// One run at a time (a scheduled task and a manual run would fight over data/). A lock left by a
// crashed run is stale once its pid is gone or it is older than any real run, since Windows reuses
// pids and another program may now hold the old one.
const lock = path.join(DATA, 'update.lock');
const LOCK_MAX_AGE_H = 6;
fs.mkdirSync(DATA, { recursive: true });
try {
  fs.writeFileSync(lock, String(process.pid), { flag: 'wx' });
} catch {
  const pid = Number(fs.readFileSync(lock, 'utf8'));
  const ageH = (Date.now() - fs.statSync(lock).mtimeMs) / 3.6e6;
  let alive = false;
  try {
    process.kill(pid, 0);
    alive = true;
  } catch {}
  if (alive && ageH < LOCK_MAX_AGE_H) fail(`Another update is running (pid ${pid}). If it is not, delete ${lock}.`);
  if (alive) console.warn(`! Ignoring a ${Math.round(ageH)}h-old lock from pid ${pid}; it is from a run that did not finish.`);
  fs.writeFileSync(lock, String(process.pid));
}
process.on('exit', () => fs.rmSync(lock, { force: true }));

// ---- steps ----
const steps: { name: string; script: string; args?: string[]; skip?: boolean }[] = [
  local
    ? { name: 'Datamine (local hotfix cache)', script: 'datamine/extract.ts', args: ['--local'] }
    : { name: 'Datamine (client builds + local hotfix cache)', script: 'datamine/extract.ts' },
  { name: 'Scrape loot lists', script: 'ingest/scrape.ts', skip: local || args.has('--skip-scrape') },
  { name: 'Hotfix history from wago.tools', script: 'ingest/history.ts', skip: local || args.has('--skip-history') },
  { name: 'Build items.db', script: 'ingest/build.ts', args: local ? ['--offline'] : [] },
  { name: `Sync to ${syncDir}`, script: 'ingest/sync.ts', args: [syncDir ?? '', ...(args.has('--force-sync') ? ['--force'] : [])], skip: !sync },
];

const times: string[] = [];
const started = Date.now();
for (const [i, s] of steps.entries()) {
  const tag = `[${i + 1}/${steps.length}] ${s.name}`;
  if (s.skip) {
    console.log(`\n${tag}: skipped`);
    times.push(`${s.name}: skipped`);
    continue;
  }
  console.log(`\n${tag}`);
  const t0 = Date.now();
  const r = spawnSync(process.execPath, ['--no-warnings', path.join(ROOT, s.script), ...(s.args ?? [])], {
    cwd: ROOT,
    stdio: 'inherit',
    env: process.env,
  });
  const secs = Math.round((Date.now() - t0) / 1000);
  times.push(`${s.name}: ${secs}s`);
  if (r.status !== 0) fail(`${s.name} failed (exit ${r.status ?? r.signal}). Later steps were not run${sync ? ', and the server was not touched' : ''}.`);
}

console.log(`\n✓ Done in ${Math.round((Date.now() - started) / 60000)} min`);
for (const t of times) console.log(`  ${t}`);
