// Shapes shared by the server functions and the UI.

export type RaidKey = 'hyjal' | 'barrow' | 'onyxia';

export interface ItemSummary {
  id: number;
  name: string;
  quality: number;
  ilvl: number | null;
  reqLevel: number | null;
  invType: number;
  slot: string | null;
  itemType: string;
  armorType: string | null;
  weaponType: string | null;
  bonding: number | null;
  unique: boolean;
  classes: string[];
  setId: number | null;
  setName: string | null;
  armor: number | null;
  dps: number | null;
  minDmg: number | null;
  maxDmg: number | null;
  speed: number | null;
  icon: string | null;
  status: 'stats_known' | 'stats_hidden';
  confirmed: boolean;
  origin: 'new' | 'reworked_classic' | 'classic';
  primaryStat: string | null;
  raid: RaidKey | null;
  boss: string | null;
  kind: string;
  hasUse: boolean;
  hasProc: boolean;
  hasEquip: boolean;
  creature: string[];
  conditional: boolean;
  revisionCount: number;
  lastChanged: string | null;
  /** Latest change if it falls within RECENT_DAYS of the day the server loaded the catalog, else null. */
  recent: RecentChange | null;
  firstSeenBuild: string | null;
  description: string | null;
  stats: Record<string, number>;
  effects: { trigger: string; text: string }[];
  sites: string[];
}

export interface StatDef {
  key: string;
  id: number;
  label: string;
  short: string;
  group: string;
  unit: string | null;
}

export interface Facets {
  raids: { key: RaidKey; name: string; order: number }[];
  bosses: { key: string; raid: RaidKey; name: string; order: number }[];
  stats: StatDef[];
  meta: Record<string, string>;
}

export interface RecentChange {
  at: string;
  kind: 'changed' | 'revealed' | 'added';
  /** Human summary, e.g. "Stats revealed" or "Changed: Defense, Parry". */
  text: string;
}

export interface Catalog {
  items: ItemSummary[];
  facets: Facets;
}

export interface FieldChange {
  field: string;
  from: unknown;
  to: unknown;
}

export interface Revision {
  seq: number;
  origin: 'classic' | 'build' | 'hotfix' | 'local';
  build: string;
  pushId: number | null;
  observedAt: string | null;
  label: string;
  state: Record<string, unknown> | null;
  changes: FieldChange[];
}

export interface SourceRow {
  site: string;
  raid: string | null;
  boss: string | null;
  kind: string;
  status: string;
  url: string;
  note: string | null;
  name: string;
}

export interface ItemDetail {
  item: ItemSummary;
  revisions: Revision[];
  sources: SourceRow[];
  conflicts: { field: string; detail: string }[];
  set: { id: number; name: string; items: { id: number; name: string; quality: number; inRaid: boolean }[]; bonuses: { threshold: number; text: string }[] } | null;
  tooltipLines: string[] | null;
  effects: { trigger: string; text: string; spellId: number | null; source: string }[];
}
