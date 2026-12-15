// Ingest: datamined tables + hotfixes + web claims + Wowhead tooltips + wago hotfix log → SQLite.
//   node ingest/build.ts [--scrape] [--offline]
//   --scrape   refresh web sources first (otherwise data/web/claims.json is reused)
//   --offline  never hit the network for Wowhead tooltips (use cache only)
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { Row } from '../datamine/lib/csv.ts';
import { DATA, DB_FILE, ROOT } from '../datamine/lib/paths.ts';
import { fullVersion, getTable } from '../datamine/lib/wago.ts';
import type { WagoHotfix } from '../datamine/lib/wago-hotfixes.ts';
import { BOSSES, RAIDS } from './bosses.ts';
import { classKey, usableClasses } from './classes.ts';
import { loadCurrent } from './current.ts';
import { budgetTables, builds, byId, effectIndex, hotfixSnapshots, tableAt } from './data.ts';
import { RAID_QUESTS } from './quests.ts';
import { replaceFile } from './replace.ts';
import { collapse, wagoPushes, wagoRowToRow, type RevisionEvent } from './revisions.ts';
import { scrapeAll } from './scrape.ts';
import type { Claim, RaidKey, SourceKind } from './sources/common.ts';
import { wowheadTooltip, type WowheadTooltip } from './sources/wowhead.ts';
import { effectsBySpell, renderSpell, TRIGGERS, type SpellTables } from './spelltext.ts';
import {
  ARMOR_TYPES, BONDING, classicSpellStats, classicState, foreverState, INVENTORY_TYPES, STATS,
  WEAPON_TYPES, type BudgetTables, type ItemState,
} from './stats.ts';
import { computeUniverse, loadClaims } from './universe.ts';

const args = new Set(process.argv.slice(2));
const log = (...a: unknown[]) => console.log(...a);

// ---------- load ----------
const claims: Claim[] = args.has('--scrape') ? await scrapeAll() : await loadClaims();
const cur = await loadCurrent();
const { forever, classic } = await builds();
const snaps = await hotfixSnapshots();
log(`current ${cur.build}, hotfix snapshot ${cur.snapshot?.file ?? 'none'}, ${snaps.length} snapshot(s)`);

const uni = computeUniverse(claims, cur.t.ItemSparse, cur.t.ItemSearchName, cur.t.Item);
const ids = [...uni.ids].sort((a, b) => a - b);
log(`universe ${ids.length}: claimed ${uni.claimed.size}, quest ${uni.questRewards.size}, unsourced (tier sets) ${uni.unsourced.size}`);

const curEffects = effectIndex(cur.t.ItemXItemEffect, cur.t.ItemEffect);
const spellT: SpellTables = {
  Spell: cur.t.Spell, SpellEffect: cur.t.SpellEffect, SpellMisc: cur.t.SpellMisc,
  SpellDuration: cur.t.SpellDuration, SpellAuraOptions: cur.t.SpellAuraOptions,
};
const spellFx = effectsBySpell(cur.t.SpellEffect);

// Classic Era baseline
const cl = {
  sparse: byId(await getTable('ItemSparse', classic.version)),
  item: byId(await getTable('Item', classic.version)),
  effect: byId(await getTable('ItemEffect', classic.version)),
  spellEffect: byId(await getTable('SpellEffect', classic.version)),
};
const clEffects = effectIndex(new Map(), cl.effect);
const clSpellFx = effectsBySpell(cl.spellEffect);

// Wowhead tooltips (cached)
const wh = new Map<number, WowheadTooltip>();
for (const id of ids) wh.set(id, await wowheadTooltip(id, args.has('--offline') ? Infinity : 72));
log(`wowhead tooltips: ${[...wh.values()].filter((t) => !t.missing).length}/${ids.length}`);

// ---------- per-build history (shipped data) ----------
const budgets = new Map<string, BudgetTables>();
const budgetAt = async (build: string) => {
  if (!budgets.has(build)) budgets.set(build, await budgetTables(build));
  return budgets.get(build)!;
};
const buildNum = (v: string) => Number(v.split('.').pop());
const nearestBuild = (n: number) => [...forever].reverse().find((b) => buildNum(b.version) <= n)?.version ?? forever[0].version;

/** Item rows and on-use/proc effects as shipped in one build, for states that only carry an ItemSparse row. */
const shipped = new Map<string, { item: Map<number, Row>; fx: ReturnType<typeof effectIndex> }>();
const shippedAt = async (build: string) => {
  if (!shipped.has(build)) {
    shipped.set(build, {
      item: byId(await getTable('Item', build)),
      fx: effectIndex(byId(await getTable('ItemXItemEffect', build)), byId(await getTable('ItemEffect', build))),
    });
  }
  return shipped.get(build)!;
};

const events = new Map<number, RevisionEvent[]>(ids.map((id) => [id, []]));
const firstSeen = new Map<number, string>();
for (const b of forever) {
  const sparse = byId(await getTable('ItemSparse', b.version));
  const { item, fx } = await shippedAt(b.version);
  const budget = await budgetAt(b.version);
  for (const id of ids) {
    const s = sparse.get(id);
    const it = item.get(id);
    if (it && !firstSeen.has(id)) firstSeen.set(id, b.version);
    if (!it && !s) continue;
    events.get(id)!.push({
      origin: 'build',
      build: b.version,
      pushId: null,
      at: b.created_at.replace(' ', 'T'),
      label: s ? `Build ${b.version}` : `Build ${b.version} (record only, stats hidden)`,
      state: s ? foreverState(s, it ?? cur.t.Item.get(id), fx.get(id) ?? [], budget) : null,
    });
  }
}
log('shipped build history done');

// ---------- Classic baseline ----------
for (const id of ids) {
  const s = cl.sparse.get(id);
  if (!s) continue;
  const fx = clEffects.get(id) ?? [];
  const equipStats: Record<string, number> = {};
  for (const e of fx.filter((x) => x.trigger === 1)) {
    for (const [k, v] of Object.entries(classicSpellStats(clSpellFx.get(e.spellId) ?? []))) equipStats[k] = (equipStats[k] ?? 0) + v;
  }
  events.get(id)!.push({
    origin: 'classic', build: classic.version, pushId: null, at: '', label: `Classic Era ${classic.version} (original)`,
    state: classicState(s, cl.item.get(id), equipStats, fx),
  });
}

// ---------- wago hotfix log ----------
const wagoDir = path.join(DATA, 'wago-hotfixes');
let wagoItems = 0;
for (const id of ids) {
  const file = path.join(wagoDir, `${id}.json`);
  if (!fs.existsSync(file)) continue;
  const entries: WagoHotfix[] = JSON.parse(await fsp.readFile(file, 'utf8'));
  if (entries.length) wagoItems++;
  for (const h of wagoPushes(entries, 'ItemSparse')) {
    if (h.status !== 1 || !h.data) continue;
    const version = fullVersion(forever, h.build);
    const known = forever.some((b) => b.version === version) ? version : nearestBuild(h.build);
    let row: Row;
    try {
      row = await wagoRowToRow('ItemSparse', known, h.data);
    } catch {
      continue;
    }
    // Only the ItemSparse row is in the log: pair it with the Item row and effects of the build it was
    // pushed against, not today's, so later effect changes are not credited to this hotfix.
    const at = await shippedAt(known);
    events.get(id)!.push({
      origin: 'hotfix', build: version, pushId: h.push_id, at: h.created_at.replace(' ', 'T'),
      label: `Hotfix ${h.push_id} (build ${h.build})`,
      state: foreverState(row, at.item.get(id) ?? cur.t.Item.get(id), at.fx.get(id) ?? [], await budgetAt(known)),
    });
  }
}
log(`wago hotfix history: ${wagoItems} items with entries`);

// ---------- local DBCache snapshots ----------
for (const snap of snaps) {
  const fixes = snap.tables.ItemSparse ?? [];
  const budget = await budgetTables(snap.build, snap);
  const effects = effectIndex(await tableAt('ItemXItemEffect', snap.build, snap), await tableAt('ItemEffect', snap.build, snap));
  for (const f of fixes) {
    if (!f.row || !events.has(f.recordId)) continue;
    events.get(f.recordId)!.push({
      origin: 'local', build: snap.build, pushId: f.pushId, at: snap.capturedAt,
      label: `Local hotfix cache ${snap.capturedAt.slice(0, 10)} (push ${f.pushId})`,
      state: foreverState(f.row, cur.t.Item.get(f.recordId), effects.get(f.recordId) ?? [], budget),
    });
  }
}

// ---------- assemble ----------
const claimsBy = new Map<number, Claim[]>();
for (const c of claims) if (c.itemId) claimsBy.set(c.itemId, [...(claimsBy.get(c.itemId) ?? []), c]);
const questOf = new Map<number, (typeof RAID_QUESTS)[number]>();
for (const q of RAID_QUESTS) for (const id of [...q.starter, ...q.rewards]) questOf.set(id, q);

const SITE_WEIGHT: Record<string, number> = { method: 3, coachcarry: 2, warcraftmaps: 2, rankedboost: 1, timesaver: 1 };

function consensus(list: Claim[]) {
  const votes = new Map<string, number>();
  for (const c of list) {
    if (!c.raid) continue;
    const k = `${c.raid}|${c.boss ?? ''}|${c.kind}`;
    votes.set(k, (votes.get(k) ?? 0) + (SITE_WEIGHT[c.site] ?? 1) + (c.boss ? 0.5 : 0));
  }
  const best = [...votes].sort((a, b) => b[1] - a[1])[0]?.[0];
  if (!best) return null;
  const [raid, boss, kind] = best.split('|');
  return { raid: raid as RaidKey, boss: boss || null, kind: kind as SourceKind };
}

const db = (() => {
  fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
  const tmp = `${DB_FILE}.tmp`;
  fs.rmSync(tmp, { force: true });
  const d = new DatabaseSync(tmp);
  d.exec(fs.readFileSync(path.join(ROOT, 'ingest', 'schema.sql'), 'utf8'));
  return { d, tmp };
})();
const d = db.d;
const ins = {
  item: d.prepare(`INSERT INTO items VALUES (${Array(41).fill('?').join(',')})`),
  stat: d.prepare('INSERT INTO item_stats VALUES (?,?,?)'),
  effect: d.prepare('INSERT INTO item_effects VALUES (?,?,?,?,?,?)'),
  source: d.prepare('INSERT INTO item_sources VALUES (?,?,?,?,?,?,?,?,?)'),
  rev: d.prepare('INSERT INTO item_revisions VALUES (?,?,?,?,?,?,?,?,?)'),
  conflict: d.prepare('INSERT INTO conflicts VALUES (?,?,?)'),
};

const PRIMARY = ['str', 'agi', 'int', 'spi'] as const;
const CREATURES = ['humanoid', 'elemental', 'demon', 'undead', 'dragonkin', 'giant', 'beast', 'mechanical'];
const report = { known: 0, hidden: 0, withRevisions: 0, mismatches: [] as string[] };

d.exec('BEGIN');
for (const id of ids) {
  const sparse = cur.t.ItemSparse.get(id);
  const search = cur.t.ItemSearchName.get(id);
  const item = cur.t.Item.get(id) ?? cl.item.get(id);
  const tip = wh.get(id)!;
  const itemClaims = claimsBy.get(id) ?? [];
  const state: ItemState | null = sparse ? foreverState(sparse, item, curEffects.get(id) ?? [], cur.budget) : null;
  const name = state?.name || search?.Display_lang || (!tip.missing ? tip.name : '') || itemClaims[0]?.name || `Item ${id}`;

  // source attribution
  const q = questOf.get(id);
  let cons = consensus(itemClaims);
  if (!cons && q) cons = { raid: q.raid, boss: q.boss, kind: 'quest' };
  if (!cons && uni.unsourced.has(id)) cons = { raid: null as unknown as RaidKey, boss: null, kind: 'tier' };
  if (cons && q && q.rewards.includes(id)) cons.kind = 'quest';
  const bossesClaimed = new Set(itemClaims.filter((c) => c.boss).map((c) => c.boss));
  if (bossesClaimed.size > 1) ins.conflict.run(id, 'boss', [...bossesClaimed].join(' vs '));
  const kindsClaimed = new Map<string, string[]>();
  for (const c of itemClaims) if (c.kind !== 'unsourced') kindsClaimed.set(c.kind, [...(kindsClaimed.get(c.kind) ?? []), c.site]);
  if (kindsClaimed.size > 1) {
    ins.conflict.run(id, 'source type', [...kindsClaimed].map(([k, sites]) => `${k} (${sites.join(', ')})`).join(' vs '));
  }

  for (const c of itemClaims) {
    ins.source.run(id, c.site, c.raid, c.boss, c.kind, c.status.join(','), c.url, c.note ?? null, c.name);
    if (c.name && name && c.name.toLowerCase() !== name.toLowerCase() && !/^Item \d+$/.test(name)) {
      ins.conflict.run(id, 'name', `${c.site}: "${c.name}" vs client "${name}"`);
    }
  }
  if (q) ins.source.run(id, 'quest', q.raid, q.boss, 'quest', '', '', `${q.quest}${q.note ? ` — ${q.note}` : ''}`, name);

  // type / slot labels
  const classId = Number(item?.ClassID ?? -1);
  const subclass = Number(item?.SubclassID ?? -1);
  const invType = state?.invType ?? Number(item?.InventoryType ?? 0);
  const itemType = classId === 2 ? 'Weapon' : classId === 4 ? 'Armor' : classId === 12 ? 'Quest' : classId === 1 ? 'Container' : /token|corrupted/i.test(name) || cons?.kind === 'token' ? 'Token' : 'Other';
  const armorType = classId === 4 && ![2, 11, 12, 16, 23].includes(invType) ? ARMOR_TYPES[subclass] ?? null : null;
  const weaponType = classId === 2 ? WEAPON_TYPES[subclass] ?? null : null;
  const allowable = Number(sparse?.AllowableClass ?? search?.AllowableClass ?? -1);
  const classes = itemType === 'Armor' || itemType === 'Weapon' ? usableClasses(classId, subclass, invType, allowable).map(classKey) : [];

  // effects: client spells, with Wowhead's rendered text where it has the same spell
  const effects: { trigger: string; text: string; spellId: number | null; source: string }[] = [];
  for (const e of state?.effects ?? []) {
    const whText = tip.effects.find((x) => x.spellId === e.spellId)?.text;
    const trig = TRIGGERS[e.trigger] ?? 'Use';
    const client = renderSpell(e.spellId, spellT, spellFx);
    const text = whText ?? (client ? `${trig}: ${client}` : `${trig}: spell ${e.spellId}`);
    effects.push({ trigger: trig, text, spellId: e.spellId, source: whText ? 'wowhead' : 'client' });
  }
  if (!state && !tip.missing) {
    for (const e of tip.effects.filter((x) => x.spellId)) effects.push({ trigger: e.trigger, text: e.text, spellId: e.spellId, source: 'wowhead' });
  }
  effects.forEach((e, i) => ins.effect.run(id, i, e.trigger, e.text, e.spellId, e.source));

  // stats: computed from the client; for hidden items fall back to Wowhead's revealed tooltip
  const stats: Record<string, number> = { ...(state?.stats ?? {}) };
  if (!state && !tip.missing) for (const s of tip.stats) {
    const def = STATS.find((x) => x.id === s.id);
    if (def && !stats[def.key]) stats[def.key] = def.unit === '%' ? s.value : s.value;
  }
  for (const [k, v] of Object.entries(stats)) ins.stat.run(id, k, v);
  if (state && !tip.missing) {
    // Wowhead prints the 41/42 pair as totals ("healing by up to X and damage by up to Y"), which
    // include plain spell power (45), so compare totals for those two.
    const whHas45 = tip.stats.some((s) => s.id === 45);
    const ours = (key: string) =>
      !whHas45 && (key === 'spell_damage' || key === 'healing') && stats[key] !== undefined ? stats[key] + (stats.sp ?? 0) : stats[key];
    for (const s of tip.stats) {
      const def = STATS.find((x) => x.id === s.id);
      if (def && !def.unit && ours(def.key) !== undefined && ours(def.key) !== s.value) {
        report.mismatches.push(`${id} ${name}: ${def.key} ours ${ours(def.key)} wowhead ${s.value}`);
        ins.conflict.run(id, 'wowhead', `${def.label}: client ${ours(def.key)}, Wowhead ${s.value}`);
      }
    }
    if (tip.ilvl && tip.ilvl !== state.ilvl) {
      report.mismatches.push(`${id} ${name}: ilvl ours ${state.ilvl} wowhead ${tip.ilvl}`);
      ins.conflict.run(id, 'wowhead', `Item level: client ${state.ilvl}, Wowhead ${tip.ilvl}`);
    }
  }

  // revisions
  const revs = collapse(events.get(id)!, name);
  revs.forEach((r) =>
    ins.rev.run(id, r.seq, r.origin, r.build, r.pushId, r.at || null, r.label, r.state ? JSON.stringify(r.state) : null, JSON.stringify(r.changes)),
  );
  const changedRevs = revs.filter((r) => r.changes.length);
  if (changedRevs.length) report.withRevisions++;
  const lastChanged = changedRevs.at(-1)?.at ?? null;

  const classicRow = cl.sparse.get(id);
  const origin = !classicRow ? 'new' : revs.some((r) => r.origin !== 'classic' && r.changes.length) ? 'reworked_classic' : 'classic';
  const primary = PRIMARY.map((k) => [k, stats[k] ?? 0] as const).sort((a, b) => b[1] - a[1])[0];
  const primaryStat = primary[1] > 0 ? primary[0] : stats.sp || stats.healing ? 'sp' : stats.sta ? 'sta' : stats.defense ? 'defense' : null;
  const effText = effects.map((e) => e.text).join(' ');
  const creature = new Set<string>();
  for (const c of CREATURES) {
    if (stats[`ap_${c}`] || stats[`sd_${c}`] || new RegExp(`against ${c}|to ${c}`, 'i').test(effText)) creature.add(c);
  }
  const confirmed = itemClaims.some((c) => c.status.includes('confirmed') || c.status.includes('revealed'));
  const setRow = state?.itemSet ? cur.t.ItemSet.get(state.itemSet) : undefined;
  if (state) report.known++;
  else report.hidden++;

  ins.item.run(
    id, name, state?.quality ?? Number(search?.OverallQualityID ?? (tip.missing ? 4 : tip.quality)),
    state?.ilvl ?? (Number(search?.ItemLevel) || tip.ilvl || itemClaims.find((c) => c.ilvl)?.ilvl || null),
    state?.reqLevel ?? (Number(search?.RequiredLevel) || null),
    invType, INVENTORY_TYPES[invType] ?? null, itemType, armorType, weaponType,
    state?.bonding ?? null, state?.unique ? 1 : 0, allowable, classes.length ? `,${classes.join(',')},` : '',
    state?.itemSet || null, setRow?.Name_lang ?? tip.setName ?? null,
    state?.armor || null, state?.weapon?.dps ?? null, state?.weapon?.min ?? null, state?.weapon?.max ?? null, state?.weapon?.speed ?? null,
    tip.icon || null, state ? 'stats_known' : 'stats_hidden', confirmed ? 1 : 0, origin, primaryStat,
    cons?.raid ?? null, cons?.boss ?? null, cons?.kind ?? 'unsourced',
    effects.some((e) => e.trigger === 'Use') ? 1 : 0,
    effects.some((e) => e.trigger === 'Chance on hit' || /chance (on|to)|when (you|struck)/i.test(e.text)) ? 1 : 0,
    effects.some((e) => e.trigger === 'Equip') ? 1 : 0,
    creature.size ? `,${[...creature].join(',')},` : '',
    /while in |areas\b|while (underwater|mounted)/i.test(effText) ? 1 : 0,
    changedRevs.length, lastChanged, firstSeen.get(id) ?? null,
    state?.description || null,
    [name, effText, setRow?.Name_lang ?? '', BONDING[state?.bonding ?? 0] ?? ''].join(' ').toLowerCase(),
    state ? JSON.stringify(state) : null,
    tip.missing ? null : JSON.stringify({ lines: tip.lines, icon: tip.icon }),
  );
}

// item sets referenced by the universe
const setIds = new Set(ids.map((id) => Number(cur.t.ItemSparse.get(id)?.ItemSet ?? 0)).filter(Boolean));
const setSpells = [...cur.t.ItemSetSpell.values()];
const insSet = d.prepare('INSERT INTO item_sets VALUES (?,?,?,?)');
for (const sid of setIds) {
  const s = cur.t.ItemSet.get(sid);
  if (!s) continue;
  const items = Object.keys(s).filter((k) => k.startsWith('ItemID_')).map((k) => Number(s[k])).filter(Boolean);
  const bonuses = setSpells
    .filter((x) => Number(x.ItemSetID) === sid)
    .map((x) => ({ threshold: Number(x.Threshold), spellId: Number(x.SpellID), text: renderSpell(Number(x.SpellID), spellT, spellFx) }))
    .sort((a, b) => a.threshold - b.threshold);
  insSet.run(sid, s.Name_lang, JSON.stringify(items), JSON.stringify(bonuses));
}

// reference tables
const insRaid = d.prepare('INSERT INTO raids VALUES (?,?,?)');
for (const r of RAIDS) insRaid.run(r.key, r.name, r.order);
const insBoss = d.prepare('INSERT INTO bosses VALUES (?,?,?,?,?)');
for (const b of BOSSES) insBoss.run(b.key, b.raid, b.name, b.order, b.encounterId);
const insStat = d.prepare('INSERT INTO stat_defs VALUES (?,?,?,?,?,?,?)');
STATS.forEach((s, i) => insStat.run(s.key, s.id, s.label, s.short, s.group, s.unit ?? null, i));
const meta = d.prepare('INSERT INTO meta VALUES (?,?)');
meta.run('built_at', new Date().toISOString());
meta.run('forever_build', cur.build);
meta.run('classic_build', classic.version);
meta.run('hotfix_snapshot', cur.snapshot?.capturedAt ?? '');
meta.run('builds_scanned', String(forever.length));
meta.run('sources', JSON.stringify([...new Set(claims.map((c) => c.site))]));
d.exec('COMMIT');
d.close();
// The app notices the new mtime and reloads.
replaceFile(db.tmp, DB_FILE);

log(`items: ${ids.length} (stats known ${report.known}, hidden ${report.hidden}); with revisions ${report.withRevisions}`);
log(`wowhead mismatches: ${report.mismatches.length}`);
for (const m of report.mismatches.slice(0, 40)) log('  ', m);
log(`wrote ${DB_FILE}`);
