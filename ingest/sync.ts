// Copies data/items.db to the server's share (e.g. a mapped network drive) without the running
// container ever seeing a half-written file: copy to items.db.new, check it, then rename over items.db.
//   node ingest/sync.ts [targetDir]      (or set SYNC_DIR in .env)
//   --force   copy even if the server already has this exact database, or many items lost their stats
// The database it replaces is kept in <share>/backups for SYNC_BACKUP_DAYS days (default 7; 0 = forever).
// Nothing is copied when the data is unchanged (the build timestamp alone does not count).
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { DB_FILE } from '../datamine/lib/paths.ts';
import { replaceFile } from './replace.ts';

const args = process.argv.slice(2);
const force = args.includes('--force');
const dir = args.find((a) => !a.startsWith('--')) ?? process.env.SYNC_DIR;
if (!dir) {
  console.error('No target. Set SYNC_DIR in .env (e.g. SYNC_DIR=Z:\\) or run: pnpm sync Z:\\');
  process.exit(1);
}
if (!fs.existsSync(dir)) {
  console.error(`Target ${dir} is not reachable. Is the network drive connected?`);
  process.exit(1);
}

/** Refuse to ship a database the app cannot use. */
function check(file: string) {
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    const ok = (db.prepare('PRAGMA quick_check').get() as { quick_check: string }).quick_check;
    if (ok !== 'ok') throw new Error(`integrity check failed: ${ok}`);
    const items = Number((db.prepare('SELECT count(*) n FROM items').get() as { n: number }).n);
    if (!items) throw new Error('no items');
    const meta = Object.fromEntries((db.prepare('SELECT key, value FROM meta').all() as { key: string; value: string }[]).map((r) => [r.key, r.value]));
    return { items, meta };
  } finally {
    db.close();
  }
}

const sha = (file: string) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');

/** Hash of the data itself, ignoring the build timestamp, so an unchanged rebuild is not a new version. */
function contentHash(file: string): string {
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    const h = crypto.createHash('sha256');
    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all() as { name: string }[];
    for (const { name } of tables) {
      h.update(`\n#${name}\n`);
      const rows = (db.prepare(`SELECT * FROM "${name}"`).all() as Record<string, unknown>[])
        .filter((row) => !(name === 'meta' && row.key === 'built_at'))
        .map((row) => JSON.stringify(Object.values(row)))
        .sort(); // insertion order is not part of the data
      for (const r of rows) h.update(r + '\n');
    }
    return h.digest('hex');
  } finally {
    db.close();
  }
}

/** Items whose stats are known. */
function knownItems(file: string): Set<number> {
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    return new Set((db.prepare("SELECT id FROM items WHERE status = 'stats_known'").all() as { id: number }[]).map((r) => r.id));
  } finally {
    db.close();
  }
}
const MAX_LOST_SHARE = 0.05;

const src = path.resolve(DB_FILE);
if (!fs.existsSync(src)) {
  console.error(`${src} does not exist. Run pnpm ingest first.`);
  process.exit(1);
}
const info = check(src);
const hash = sha(src);
const target = path.join(dir, 'items.db');
const tmp = path.join(dir, 'items.db.new');

if (!force && fs.existsSync(target)) {
  let same = false;
  try {
    same = contentHash(target) === contentHash(src);
  } catch {
    // unreadable server copy: replace it
  }
  if (same) {
    console.log(`Server already has this data (${info.items} items). Nothing to do.`);
    process.exit(0);
  }
}

// A broken build usually shows up as items losing their stats. Patches do not do that to many at once.
if (!force && fs.existsSync(target)) {
  let before: Set<number> | null = null;
  try {
    before = knownItems(target);
  } catch {
    // unreadable server copy: replace it
  }
  if (before) {
    const now = knownItems(src);
    const lost = [...before].filter((id) => !now.has(id));
    if (lost.length > MAX_LOST_SHARE * before.size) {
      console.error(
        `Not synced: ${lost.length} of the ${before.size} items with known stats on the server have none in the new database (e.g. ${lost.slice(0, 5).join(', ')}). ` +
          'The server is untouched. If this is right, sync with --force (update-db: --force-sync).',
      );
      process.exit(1);
    }
  }
}

fs.copyFileSync(src, tmp);
if (sha(tmp) !== hash) {
  fs.rmSync(tmp, { force: true });
  console.error('Copy on the share does not match the local file; aborted, server untouched.');
  process.exit(1);
}
check(tmp);

// Keep the database being replaced in <share>/backups, named after when it was built. Backups are only
// made when the data changed. SYNC_BACKUP_DAYS (default 7, 0 = keep all) limits them by age,
// but the newest MIN_BACKUPS always stay.
const MIN_BACKUPS = 3;
const days = Number(process.env.SYNC_BACKUP_DAYS ?? 7);
if (fs.existsSync(target)) {
  const backups = path.join(dir, 'backups');
  fs.mkdirSync(backups, { recursive: true });
  let builtAt = '';
  try {
    builtAt = check(target).meta.built_at ?? '';
  } catch {
    builtAt = 'unreadable';
  }
  const label = (builtAt || fs.statSync(target).mtime.toISOString()).replace(/[:.]/g, '-');
  const backup = path.join(backups, `items-${label}.db`);
  if (!fs.existsSync(backup)) fs.copyFileSync(target, backup);
  let removed = 0;
  if (days > 0) {
    const cutoff = Date.now() - days * 86_400_000;
    const files = fs.readdirSync(backups).filter((f) => /^items-.*\.db$/.test(f)).sort().reverse();
    for (const f of files.slice(MIN_BACKUPS)) {
      if (fs.statSync(path.join(backups, f)).mtimeMs < cutoff) {
        fs.rmSync(path.join(backups, f));
        removed++;
      }
    }
  }
  console.log(`Backed up the previous database to ${backup}${removed ? ` (removed ${removed} backup(s) older than ${days} days)` : ''}.`);
}

replaceFile(tmp, target);
console.log(
  `Synced ${info.items} items to ${target} (client ${info.meta.forever_build}, hotfixes ${info.meta.hotfix_snapshot?.slice(0, 10)}, built ${info.meta.built_at}).`,
);
console.log('The running container picks it up on the next page load.');
