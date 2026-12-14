// Read-only access to the SQLite file built by `pnpm ingest`. The catalog is reloaded when the file
// changes on disk, so dropping a fresh items.db next to a running container is enough. The file is
// only open while a query runs, so ingest/sync can always rename a new one over it.
import 'server-only';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { env } from 'virtual:solid-env/server';
import { fieldLabel } from '../lib/format';
import type { Catalog, FieldChange, ItemDetail, ItemSummary, RecentChange, Revision, SourceRow, StatDef } from '../lib/types';

/** Items whose latest change is within this many days of today get the "recently changed" dot. */
export const RECENT_DAYS = 7;

const dbPath = () => path.resolve(env.DB_PATH);
const today = () => Math.floor(Date.now() / 864e5);

let cache: { mtime: number; day: number; catalog: Catalog } | null = null;
/** mtime of a file that failed to load, so it is not retried on every request. */
let failedMtime: number | null = null;

function withDb<T>(fn: (db: DatabaseSync) => T): T {
  const db = new DatabaseSync(dbPath(), { readOnly: true });
  try {
    return fn(db);
  } finally {
    db.close();
  }
}

function open(): Catalog {
  let mtime: number;
  try {
    mtime = fs.statSync(dbPath()).mtimeMs;
  } catch (e) {
    // The file is briefly missing while a sync swaps it in: keep serving what is loaded.
    if (cache) return cache.catalog;
    throw e;
  }
  const day = today();
  // Same file on the same day: nothing to do. A new day only moves the "recently changed" window.
  if (cache && cache.mtime === mtime && cache.day === day) return cache.catalog;
  if (cache && mtime === failedMtime && cache.day === day) return cache.catalog;
  try {
    const catalog = withDb(loadCatalog);
    cache = { mtime, day, catalog };
    failedMtime = null;
  } catch (e) {
    if (!cache) throw e;
    // A bad file leaves the last good catalog serving until a newer file arrives.
    failedMtime = mtime;
    cache = { ...cache, day };
    console.error(`Could not load ${dbPath()}; still serving the previous data.`, e);
  }
  return cache.catalog;
}

type Rec = Record<string, unknown>;
const csv = (s: unknown) => String(s ?? '').split(',').filter(Boolean);

function toSummary(r: Rec, stats: Record<string, number>, effects: ItemSummary['effects'], sites: string[], recent: RecentChange | null): ItemSummary {
  return {
    id: Number(r.id),
    name: String(r.name),
    quality: Number(r.quality ?? 4),
    ilvl: r.ilvl == null ? null : Number(r.ilvl),
    reqLevel: r.req_level == null ? null : Number(r.req_level),
    invType: Number(r.inv_type ?? 0),
    slot: (r.slot as string) ?? null,
    itemType: String(r.item_type ?? 'Other'),
    armorType: (r.armor_type as string) ?? null,
    weaponType: (r.weapon_type as string) ?? null,
    bonding: r.bonding == null ? null : Number(r.bonding),
    unique: !!r.unique_equipped,
    classes: csv(r.usable_classes),
    setId: r.item_set == null ? null : Number(r.item_set),
    setName: (r.set_name as string) ?? null,
    armor: r.armor == null ? null : Number(r.armor),
    dps: r.dps == null ? null : Number(r.dps),
    minDmg: r.min_dmg == null ? null : Number(r.min_dmg),
    maxDmg: r.max_dmg == null ? null : Number(r.max_dmg),
    speed: r.speed == null ? null : Number(r.speed),
    icon: (r.icon as string) ?? null,
    status: r.status === 'stats_hidden' ? 'stats_hidden' : 'stats_known',
    confirmed: !!r.confirmed,
    origin: (r.origin as ItemSummary['origin']) ?? 'new',
    primaryStat: (r.primary_stat as string) ?? null,
    raid: (r.raid as ItemSummary['raid']) ?? null,
    boss: (r.boss as string) ?? null,
    kind: String(r.kind ?? 'unsourced'),
    hasUse: !!r.has_use,
    hasProc: !!r.has_proc,
    hasEquip: !!r.has_equip,
    creature: csv(r.creature_bonus),
    conditional: !!r.conditional,
    revisionCount: Number(r.revision_count ?? 0),
    lastChanged: (r.last_changed as string) ?? null,
    recent,
    firstSeenBuild: (r.first_seen_build as string) ?? null,
    description: (r.description as string) ?? null,
    stats,
    effects,
    sites,
  };
}

function loadCatalog(db: DatabaseSync): Catalog {
  const stats = new Map<number, Record<string, number>>();
  for (const r of db.prepare('SELECT item_id, stat, value FROM item_stats').all() as Rec[]) {
    const m = stats.get(Number(r.item_id)) ?? {};
    m[String(r.stat)] = Number(r.value);
    stats.set(Number(r.item_id), m);
  }
  const effects = new Map<number, ItemSummary['effects']>();
  for (const r of db.prepare('SELECT item_id, trigger, text FROM item_effects ORDER BY item_id, ord').all() as Rec[]) {
    const list = effects.get(Number(r.item_id)) ?? [];
    list.push({ trigger: String(r.trigger), text: String(r.text) });
    effects.set(Number(r.item_id), list);
  }
  const sites = new Map<number, Set<string>>();
  for (const r of db.prepare('SELECT item_id, site FROM item_sources').all() as Rec[]) {
    const s = sites.get(Number(r.item_id)) ?? new Set();
    s.add(String(r.site));
    sites.set(Number(r.item_id), s);
  }
  const meta: Record<string, string> = {};
  for (const r of db.prepare('SELECT key, value FROM meta').all() as Rec[]) meta[String(r.key)] = String(r.value);
  const statDefs = (db.prepare('SELECT * FROM stat_defs ORDER BY ord').all() as Rec[]).map((r) => ({
    key: String(r.key), id: Number(r.id), label: String(r.label), short: String(r.short), group: String(r.grp), unit: (r.unit as string) ?? null,
  }));
  const recent = recentChanges(db, new Date().toISOString(), statDefs);
  const items = (db.prepare('SELECT * FROM items').all() as Rec[]).map((r) =>
    toSummary(r, stats.get(Number(r.id)) ?? {}, effects.get(Number(r.id)) ?? [], [...(sites.get(Number(r.id)) ?? [])], recent.get(Number(r.id)) ?? null),
  );
  return {
    items,
    facets: {
      raids: (db.prepare('SELECT key, name, ord FROM raids ORDER BY ord').all() as Rec[]).map((r) => ({
        key: r.key as Catalog['facets']['raids'][number]['key'], name: String(r.name), order: Number(r.ord),
      })),
      bosses: (db.prepare('SELECT key, raid, name, ord FROM bosses ORDER BY raid, ord').all() as Rec[]).map((r) => ({
        key: String(r.key), raid: r.raid as Catalog['facets']['raids'][number]['key'], name: String(r.name), order: Number(r.ord),
      })),
      stats: statDefs,
      meta,
    },
  };
}

/**
 * Each item's latest event (values changed, stats revealed, or first seen), kept only when it is within
 * RECENT_DAYS of `asOf`. The server passes its clock (refreshed daily), not meta.built_at: sync skips
 * unchanged rebuilds, so built_at on the server can be weeks old while the data is current.
 * The result ships with the catalog, so the client never recomputes it.
 */
export function recentChanges(db: DatabaseSync, asOf: string | undefined, defs: StatDef[]): Map<number, RecentChange> {
  const out = new Map<number, RecentChange>();
  const ref = asOf ? Date.parse(asOf) : NaN;
  if (Number.isNaN(ref)) return out;
  const since = ref - RECENT_DAYS * 864e5;
  const rows = db.prepare('SELECT item_id, seq, observed_at, state_json IS NOT NULL AS has_state, changes_json FROM item_revisions ORDER BY item_id, seq').all() as Rec[];
  let prevId = -1;
  let prevState = false;
  for (const r of rows) {
    const id = Number(r.item_id);
    const first = id !== prevId;
    const hasState = !!r.has_state;
    const changes = JSON.parse(String(r.changes_json ?? '[]')) as FieldChange[];
    let ev: Omit<RecentChange, 'at'> | null = null;
    if (first) ev = { kind: 'added', text: hasState ? 'New in the client' : 'New in the client (stats hidden)' };
    else if (changes.length) {
      const labels = [...new Set(changes.map((c) => fieldLabel(c.field, defs).label))];
      ev = { kind: 'changed', text: `Changed: ${labels.slice(0, 4).join(', ')}${labels.length > 4 ? ` +${labels.length - 4} more` : ''}` };
    } else if (hasState && !prevState) ev = { kind: 'revealed', text: 'Stats revealed' };
    const at = r.observed_at ? String(r.observed_at) : null;
    if (ev && at) {
      const t = Date.parse(at.endsWith('Z') || at.includes('+') ? at : `${at}Z`);
      if (t >= since && t <= ref + 864e5) out.set(id, { at, ...ev });
      else out.delete(id);
    }
    prevId = id;
    prevState = hasState;
  }
  return out;
}

export function getCatalog(): Catalog {
  return open();
}

export function getItemDetail(id: number): ItemDetail | null {
  const catalog = open();
  return withDb((db) => itemDetail(db, catalog, id));
}

function itemDetail(db: DatabaseSync, catalog: Catalog, id: number): ItemDetail | null {
  const item = catalog.items.find((i) => i.id === id);
  if (!item) return null;
  const revisions: Revision[] = (db.prepare('SELECT * FROM item_revisions WHERE item_id = ? ORDER BY seq').all(id) as Rec[]).map((r) => ({
    seq: Number(r.seq),
    origin: r.origin as Revision['origin'],
    build: String(r.build ?? ''),
    pushId: r.push_id == null ? null : Number(r.push_id),
    observedAt: (r.observed_at as string) ?? null,
    label: String(r.label),
    state: r.state_json ? JSON.parse(String(r.state_json)) : null,
    changes: JSON.parse(String(r.changes_json ?? '[]')),
  }));
  const sources = db.prepare('SELECT site, raid, boss, kind, status, url, note, name FROM item_sources WHERE item_id = ?').all(id) as unknown as SourceRow[];
  const conflicts = db.prepare('SELECT field, detail FROM conflicts WHERE item_id = ?').all(id) as unknown as ItemDetail['conflicts'];
  const effects = db.prepare('SELECT trigger, text, spell_id AS spellId, source FROM item_effects WHERE item_id = ? ORDER BY ord').all(id) as unknown as ItemDetail['effects'];
  const raw = db.prepare('SELECT tooltip_json FROM items WHERE id = ?').get(id) as Rec | undefined;
  let set: ItemDetail['set'] = null;
  if (item.setId) {
    const s = db.prepare('SELECT * FROM item_sets WHERE id = ?').get(item.setId) as Rec | undefined;
    if (s) {
      const ids = JSON.parse(String(s.items_json)) as number[];
      set = {
        id: item.setId,
        name: String(s.name),
        items: ids.map((sid) => {
          const it = catalog.items.find((x) => x.id === sid);
          return { id: sid, name: it?.name ?? `Item ${sid}`, quality: it?.quality ?? 4, inRaid: !!it };
        }),
        bonuses: (JSON.parse(String(s.bonuses_json)) as { threshold: number; text: string }[]).map((b) => ({ threshold: b.threshold, text: b.text })),
      };
    }
  }
  return {
    item,
    revisions,
    sources,
    conflicts,
    set,
    tooltipLines: raw?.tooltip_json ? (JSON.parse(String(raw.tooltip_json)).lines as string[]) : null,
    effects,
  };
}
