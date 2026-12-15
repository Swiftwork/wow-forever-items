// Filter / group / sort model. Pure functions over ItemSummary, encoded in the URL query string.
import type { Facets, ItemSummary } from './types';

export interface Filters {
  q: string;
  raid: string[];
  boss: string[];
  kind: string[];
  slot: string[];
  armor: string[];
  weapon: string[];
  type: string[];
  quality: string[];
  ilvlMin: number | null;
  ilvlMax: number | null;
  cls: string;
  stats: string[];
  statMode: 'all' | 'any';
  mins: Record<string, number>;
  eff: string[];
  vs: string[];
  status: string[];
  origin: string[];
  rev: '' | 'revised' | 'unchanged';
  g1: GroupKey;
  g2: GroupKey;
  sort: string;
  dir: 'asc' | 'desc';
  view: 'table' | 'cards';
}

export type GroupKey =
  | '' | 'raid' | 'boss' | 'kind' | 'slot' | 'armor' | 'weapon' | 'type' | 'quality' | 'ilvl' | 'set' | 'primary' | 'status' | 'origin';

/** Items whose latest change is within this many days of today get the "recently changed" dot. */
export const RECENT_DAYS = 5;

export const GROUPS: { key: GroupKey; label: string }[] = [
  { key: '', label: 'None' },
  { key: 'raid', label: 'Raid' },
  { key: 'boss', label: 'Boss' },
  { key: 'kind', label: 'Source type' },
  { key: 'slot', label: 'Slot' },
  { key: 'armor', label: 'Armor type' },
  { key: 'weapon', label: 'Weapon type' },
  { key: 'type', label: 'Item type' },
  { key: 'quality', label: 'Quality' },
  { key: 'ilvl', label: 'Item level' },
  { key: 'set', label: 'Item set' },
  { key: 'primary', label: 'Primary stat' },
  { key: 'status', label: 'Data status' },
  { key: 'origin', label: 'New vs Classic' },
];

export const SORTS: { key: string; label: string }[] = [
  { key: 'ilvl', label: 'Item level' },
  { key: 'name', label: 'Name' },
  { key: 'slot', label: 'Slot' },
  { key: 'quality', label: 'Quality' },
  { key: 'dps', label: 'Weapon DPS' },
  { key: 'armor', label: 'Armor' },
  { key: 'revisions', label: 'Revisions' },
  { key: 'changed', label: 'Last changed' },
  { key: 'source', label: 'Raid & boss order' },
];

export const DEFAULTS: Filters = {
  q: '', raid: [], boss: [], kind: [], slot: [], armor: [], weapon: [], type: [], quality: [],
  ilvlMin: null, ilvlMax: null, cls: '', stats: [], statMode: 'all', mins: {}, eff: [], vs: [],
  status: [], origin: [], rev: '', g1: 'raid', g2: 'boss', sort: 'ilvl', dir: 'desc', view: 'table',
};

const list = (s: string | undefined) => (s ? s.split(',').filter(Boolean) : []);
const numOrNull = (s: string | undefined) => (s && !Number.isNaN(Number(s)) ? Number(s) : null);

export function parseFilters(sp: Partial<Record<string, string | string[]>>): Filters {
  const g = (k: string) => {
    const v = sp[k];
    return Array.isArray(v) ? v[0] : v;
  };
  const mins: Record<string, number> = {};
  for (const pair of list(g('min'))) {
    const [k, v] = pair.split(':');
    if (k && !Number.isNaN(Number(v))) mins[k] = Number(v);
  }
  const has = (k: string) => g(k) !== undefined;
  return {
    q: g('q') ?? '',
    raid: list(g('raid')),
    boss: list(g('boss')),
    kind: list(g('kind')),
    slot: list(g('slot')),
    armor: list(g('armor')),
    weapon: list(g('weapon')),
    type: list(g('type')),
    quality: list(g('quality')),
    ilvlMin: numOrNull(g('ilvlMin')),
    ilvlMax: numOrNull(g('ilvlMax')),
    cls: g('cls') ?? '',
    stats: list(g('stats')),
    statMode: g('smode') === 'any' ? 'any' : 'all',
    mins,
    eff: list(g('eff')),
    vs: list(g('vs')),
    status: list(g('status')),
    origin: list(g('origin')),
    rev: g('rev') === 'revised' || g('rev') === 'unchanged' ? (g('rev') as Filters['rev']) : '',
    g1: (has('g1') ? g('g1') : DEFAULTS.g1) as GroupKey,
    g2: (has('g2') ? g('g2') : DEFAULTS.g2) as GroupKey,
    sort: g('sort') || DEFAULTS.sort,
    dir: g('dir') === 'asc' ? 'asc' : g('dir') === 'desc' ? 'desc' : DEFAULTS.dir,
    view: g('view') === 'cards' ? 'cards' : 'table',
  };
}

/** Filters → URL params; defaults become '' so the router drops them. */
export function toParams(f: Partial<Filters>): Record<string, string> {
  const out: Record<string, string> = {};
  const set = (k: string, v: string, def = '') => (out[k] = v === def ? '' : v);
  if ('q' in f) set('q', f.q ?? '');
  for (const k of ['raid', 'boss', 'kind', 'slot', 'armor', 'weapon', 'type', 'quality', 'stats', 'eff', 'vs', 'status', 'origin'] as const) {
    if (k in f) set(k, (f[k] ?? []).join(','));
  }
  if ('ilvlMin' in f) set('ilvlMin', f.ilvlMin == null ? '' : String(f.ilvlMin));
  if ('ilvlMax' in f) set('ilvlMax', f.ilvlMax == null ? '' : String(f.ilvlMax));
  if ('cls' in f) set('cls', f.cls ?? '');
  if ('statMode' in f) set('smode', f.statMode ?? 'all', 'all');
  if ('mins' in f) set('min', Object.entries(f.mins ?? {}).filter(([, v]) => v > 0).map(([k, v]) => `${k}:${v}`).join(','));
  if ('rev' in f) set('rev', f.rev ?? '');
  if ('g1' in f) out.g1 = f.g1 === DEFAULTS.g1 ? '' : f.g1 || 'none';
  if ('g2' in f) out.g2 = f.g2 === DEFAULTS.g2 ? '' : f.g2 || 'none';
  if ('sort' in f) set('sort', f.sort ?? '', DEFAULTS.sort);
  if ('dir' in f) set('dir', f.dir ?? '', DEFAULTS.dir);
  if ('view' in f) set('view', f.view ?? '', 'table');
  return out;
}

export const normGroup = (g: string): GroupKey => (g === 'none' ? '' : (g as GroupKey));

// ---------- filtering ----------

export type FacetKey = 'raid' | 'boss' | 'kind' | 'slot' | 'armor' | 'weapon' | 'type' | 'quality' | 'stats' | 'eff' | 'vs' | 'status' | 'origin';

export const EFFECTS: { key: string; label: string; test: (i: ItemSummary) => boolean }[] = [
  { key: 'use', label: 'On use', test: (i) => i.hasUse },
  { key: 'proc', label: 'Chance on hit / proc', test: (i) => i.hasProc },
  { key: 'equip', label: 'Equip effect (spell)', test: (i) => i.hasEquip },
  { key: 'conditional', label: 'Zone/terrain bonus', test: (i) => i.conditional },
  { key: 'set', label: 'Part of a set', test: (i) => !!i.setId },
  { key: 'unique', label: 'Unique-Equipped', test: (i) => i.unique },
];

export const STATUSES: { key: string; label: string; test: (i: ItemSummary) => boolean }[] = [
  { key: 'known', label: 'Stats in client', test: (i) => i.status === 'stats_known' },
  { key: 'hidden', label: 'Stats hidden (datamined)', test: (i) => i.status === 'stats_hidden' },
  { key: 'confirmed', label: 'Seen dropping', test: (i) => i.confirmed },
  { key: 'unconfirmed', label: 'Not seen dropping yet', test: (i) => !i.confirmed },
  { key: 'recent', label: `Changed in the last ${RECENT_DAYS} days`, test: (i) => !!i.recent },
];

export const ORIGINS: { key: string; label: string }[] = [
  { key: 'new', label: 'New in Forever' },
  { key: 'reworked_classic', label: 'Reworked Classic item' },
  { key: 'classic', label: 'Unchanged Classic item' },
];

export const KINDS: Record<string, string> = {
  boss: 'Boss drop', trash: 'Trash drop', token: 'Tier token', tier: 'Tier set piece', quest: 'Quest reward / starter', unsourced: 'Source unconfirmed',
};

export const CREATURES = ['humanoid', 'elemental', 'demon', 'undead', 'dragonkin', 'giant', 'beast', 'mechanical'];

export const QUALITY_NAMES = ['Poor', 'Common', 'Uncommon', 'Rare', 'Epic', 'Legendary', 'Artifact', 'Heirloom'];

/** Value of a facet for an item (one item can have several, e.g. stats). */
export function facetValues(i: ItemSummary, k: FacetKey): string[] {
  switch (k) {
    case 'raid': return [i.raid ?? 'none'];
    case 'boss': return [i.boss ?? (i.kind === 'trash' ? 'trash' : 'none')];
    case 'kind': return [i.kind];
    case 'slot': return [i.slot ?? 'None'];
    case 'armor': return i.armorType ? [i.armorType] : [];
    case 'weapon': return i.weaponType ? [i.weaponType] : [];
    case 'type': return [i.itemType];
    case 'quality': return [String(i.quality)];
    case 'stats': return Object.keys(i.stats);
    case 'eff': return EFFECTS.filter((e) => e.test(i)).map((e) => e.key);
    case 'vs': return i.creature;
    case 'status': return STATUSES.filter((s) => s.test(i)).map((s) => s.key);
    case 'origin': return [i.origin];
  }
}

function matchesFacet(i: ItemSummary, f: Filters, k: FacetKey): boolean {
  const sel = f[k] as string[];
  if (!sel.length) return true;
  const vals = facetValues(i, k);
  if (k === 'stats') return f.statMode === 'all' ? sel.every((s) => vals.includes(s)) : sel.some((s) => vals.includes(s));
  if (k === 'eff' || k === 'status') return sel.every((s) => vals.includes(s));
  return sel.some((s) => vals.includes(s));
}

export function matches(i: ItemSummary, f: Filters, skip?: FacetKey): boolean {
  if (f.q) {
    const words = f.q.toLowerCase().split(/\s+/).filter(Boolean);
    const hay = `${i.name} ${i.effects.map((e) => e.text).join(' ')} ${i.setName ?? ''} ${i.id}`.toLowerCase();
    if (!words.every((w) => hay.includes(w))) return false;
  }
  for (const k of ['raid', 'boss', 'kind', 'slot', 'armor', 'weapon', 'type', 'quality', 'stats', 'eff', 'vs', 'status', 'origin'] as FacetKey[]) {
    if (k !== skip && !matchesFacet(i, f, k)) return false;
  }
  if (f.ilvlMin != null && (i.ilvl ?? 0) < f.ilvlMin) return false;
  if (f.ilvlMax != null && (i.ilvl ?? 0) > f.ilvlMax) return false;
  if (f.cls && i.classes.length && !i.classes.includes(f.cls)) return false;
  for (const [k, v] of Object.entries(f.mins)) if ((i.stats[k] ?? 0) < v) return false;
  if (f.rev === 'revised' && !i.revisionCount) return false;
  if (f.rev === 'unchanged' && i.revisionCount) return false;
  return true;
}

/** Count per facet value among items passing every OTHER filter (classic faceted search). */
export function facetCounts(items: ItemSummary[], f: Filters, k: FacetKey): Map<string, number> {
  const out = new Map<string, number>();
  for (const i of items) {
    if (!matches(i, f, k)) continue;
    for (const v of new Set(facetValues(i, k))) out.set(v, (out.get(v) ?? 0) + 1);
  }
  return out;
}

// ---------- grouping & sorting ----------

const SLOT_ORDER = [
  'Head', 'Neck', 'Shoulder', 'Back', 'Chest', 'Shirt', 'Tabard', 'Wrist', 'Hands', 'Waist', 'Legs', 'Feet', 'Finger', 'Trinket',
  'Two-Hand', 'One-Hand', 'Main Hand', 'Off Hand', 'Held In Off-hand', 'Ranged', 'Thrown', 'Relic', 'Bag', 'Non-equip', 'None',
];
export const slotRank = (s: string | null) => {
  const i = SLOT_ORDER.indexOf(s ?? 'None');
  return i < 0 ? 99 : i;
};
const ARMOR_ORDER = ['Plate', 'Mail', 'Leather', 'Cloth', 'Shield', 'Libram', 'Idol', 'Totem', 'Miscellaneous'];
const PRIMARY_LABEL: Record<string, string> = { str: 'Strength', agi: 'Agility', int: 'Intellect', spi: 'Spirit', sta: 'Stamina only', sp: 'Spell power only', defense: 'Defense' };

export interface GroupKeyInfo {
  key: string;
  label: string;
  rank: number;
}

export function groupOf(i: ItemSummary, g: GroupKey, facets: Facets): GroupKeyInfo {
  switch (g) {
    case 'raid': {
      const r = facets.raids.find((x) => x.key === i.raid);
      return r ? { key: r.key, label: r.name, rank: r.order } : { key: 'none', label: i.kind === 'tier' ? 'Tier sets (from tokens)' : 'Source unconfirmed', rank: i.kind === 'tier' ? 90 : 99 };
    }
    case 'boss': {
      const b = facets.bosses.find((x) => x.key === i.boss);
      if (b) {
        const raidRank = facets.raids.find((r) => r.key === b.raid)?.order ?? 9;
        return { key: b.key, label: b.name, rank: raidRank * 100 + b.order };
      }
      const raidRank = facets.raids.find((r) => r.key === i.raid)?.order ?? 9;
      if (i.kind === 'trash') return { key: `trash-${i.raid}`, label: 'Trash', rank: raidRank * 100 + 80 };
      if (i.kind === 'token') return { key: `token-${i.raid}`, label: 'Tier tokens', rank: raidRank * 100 + 85 };
      if (i.kind === 'tier') return { key: 'tier', label: 'Tier set pieces', rank: 9000 };
      return { key: `none-${i.raid}`, label: i.raid ? 'Boss unknown' : 'Source unconfirmed', rank: raidRank * 100 + 90 };
    }
    case 'kind': return { key: i.kind, label: KINDS[i.kind] ?? i.kind, rank: Object.keys(KINDS).indexOf(i.kind) };
    case 'slot': return { key: i.slot ?? 'None', label: i.slot ?? 'None', rank: slotRank(i.slot) };
    case 'armor': {
      const a = i.armorType ?? (i.itemType === 'Weapon' ? 'Weapons' : 'Jewelry & other');
      const r = ARMOR_ORDER.indexOf(a);
      return { key: a, label: a, rank: r < 0 ? 50 : r };
    }
    case 'weapon': return { key: i.weaponType ?? 'Not a weapon', label: i.weaponType ?? 'Not a weapon', rank: i.weaponType ? 0 : 1 };
    case 'type': return { key: i.itemType, label: i.itemType, rank: ['Armor', 'Weapon', 'Token', 'Quest', 'Container', 'Other'].indexOf(i.itemType) };
    case 'quality': return { key: String(i.quality), label: QUALITY_NAMES[i.quality] ?? '?', rank: -i.quality };
    case 'ilvl': return { key: String(i.ilvl ?? 0), label: i.ilvl ? `Item level ${i.ilvl}` : 'Item level unknown', rank: -(i.ilvl ?? 0) };
    case 'set': return { key: i.setName ?? 'none', label: i.setName ?? 'Not in a set', rank: i.setName ? 0 : 1 };
    case 'primary': {
      const k = i.primaryStat ?? 'none';
      return { key: k, label: PRIMARY_LABEL[k] ?? 'No primary stat', rank: Object.keys(PRIMARY_LABEL).indexOf(k) + (k === 'none' ? 99 : 0) };
    }
    case 'status':
      return i.status === 'stats_hidden'
        ? { key: 'hidden', label: 'Stats hidden (datamined)', rank: 2 }
        : i.confirmed ? { key: 'confirmed', label: 'Seen dropping', rank: 0 } : { key: 'known', label: 'Stats in client, not seen dropping', rank: 1 };
    case 'origin': return { key: i.origin, label: ORIGINS.find((o) => o.key === i.origin)?.label ?? i.origin, rank: ORIGINS.findIndex((o) => o.key === i.origin) };
    default: return { key: 'all', label: 'All items', rank: 0 };
  }
}

export function sortValue(i: ItemSummary, sort: string, facets: Facets): number | string {
  if (sort.startsWith('stat:')) return i.stats[sort.slice(5)] ?? -Infinity;
  switch (sort) {
    case 'name': return i.name.toLowerCase();
    case 'slot': return slotRank(i.slot);
    case 'quality': return i.quality;
    case 'dps': return i.dps ?? -Infinity;
    case 'armor': return i.armor ?? -Infinity;
    case 'revisions': return i.revisionCount;
    case 'changed': return i.lastChanged ?? '';
    case 'source': return groupOf(i, 'boss', facets).rank;
    default: return i.ilvl ?? -Infinity;
  }
}

export function sortItems(items: ItemSummary[], f: Filters, facets: Facets): ItemSummary[] {
  const dir = f.dir === 'asc' ? 1 : -1;
  return [...items].sort((a, b) => {
    const va = sortValue(a, f.sort, facets);
    const vb = sortValue(b, f.sort, facets);
    if (va < vb) return -dir;
    if (va > vb) return dir;
    return a.name.localeCompare(b.name);
  });
}

export interface Group {
  key: string;
  label: string;
  items: ItemSummary[];
  children: Group[];
}

export function groupItems(items: ItemSummary[], f: Filters, facets: Facets): Group[] {
  const sorted = sortItems(items, f, facets);
  const level = (list: ItemSummary[], keys: GroupKey[], prefix: string): Group[] => {
    const [g, ...rest] = keys;
    if (!g) return [{ key: `${prefix}all`, label: '', items: list, children: [] }];
    const buckets = new Map<string, { info: GroupKeyInfo; items: ItemSummary[] }>();
    for (const i of list) {
      const info = groupOf(i, g, facets);
      const b = buckets.get(info.key) ?? { info, items: [] };
      b.items.push(i);
      buckets.set(info.key, b);
    }
    return [...buckets.values()]
      .sort((a, b) => a.info.rank - b.info.rank || a.info.label.localeCompare(b.info.label))
      .map((b) => ({
        key: `${prefix}${b.info.key}`,
        label: b.info.label,
        items: b.items,
        children: rest.length && rest[0] ? level(b.items, rest, `${prefix}${b.info.key}/`) : [],
      }));
  };
  // A second level only under a first one, and never the same key twice (old URLs can carry either).
  const keys = (f.g1 ? [f.g1, f.g2 !== f.g1 ? f.g2 : ''] : []).filter(Boolean) as GroupKey[];
  return level(sorted, keys, '');
}

// ---------- presets ----------

export const PRESETS: { key: string; label: string; params: Partial<Filters> }[] = [
  { key: 'healer', label: 'Healer (Int / Healing / MP5)', params: { stats: ['healing', 'sp', 'mp5'], statMode: 'any', g1: 'slot', g2: '' } },
  { key: 'caster', label: 'Caster DPS (Spell power / Hit / Crit)', params: { stats: ['sp', 'spell_damage', 'fire_damage', 'frost_damage', 'shadow_damage', 'arcane_damage', 'nature_damage'], statMode: 'any', g1: 'slot', g2: '' } },
  { key: 'agi', label: 'Agility leather & mail', params: { stats: ['agi'], armor: ['Leather', 'Mail'], g1: 'slot', g2: 'armor' } },
  { key: 'str', label: 'Strength plate', params: { stats: ['str'], armor: ['Plate'], g1: 'slot', g2: '' } },
  { key: 'tank', label: 'Tank (Defense / Dodge / Parry / Block)', params: { stats: ['defense', 'dodge', 'parry', 'block', 'block_value'], statMode: 'any', g1: 'slot', g2: '' } },
  { key: 'weapons', label: 'All weapons by type', params: { type: ['Weapon'], g1: 'weapon', g2: '', sort: 'dps' } },
  { key: 'changed', label: 'Changed by hotfixes', params: { rev: 'revised', g1: 'raid', g2: '', sort: 'changed' } },
  { key: 'hidden', label: 'Datamined, stats hidden', params: { status: ['hidden'], g1: 'raid', g2: 'boss' } },
];
