PRAGMA journal_mode = DELETE;

CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT);

CREATE TABLE raids (key TEXT PRIMARY KEY, name TEXT NOT NULL, ord INTEGER);
CREATE TABLE bosses (key TEXT PRIMARY KEY, raid TEXT NOT NULL, name TEXT NOT NULL, ord INTEGER, encounter_id INTEGER);

CREATE TABLE stat_defs (key TEXT PRIMARY KEY, id INTEGER, label TEXT, short TEXT, grp TEXT, unit TEXT, ord INTEGER);

CREATE TABLE items (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  quality INTEGER,
  ilvl INTEGER,
  req_level INTEGER,
  inv_type INTEGER,
  slot TEXT,
  item_type TEXT,          -- Armor | Weapon | Token | Quest | Container | Other
  armor_type TEXT,         -- Cloth | Leather | Mail | Plate | Shield | Libram | Idol | Totem | NULL
  weapon_type TEXT,
  bonding INTEGER,
  unique_equipped INTEGER,
  allowable_class INTEGER,
  usable_classes TEXT,     -- ",warrior,paladin," (comma-wrapped for LIKE)
  item_set INTEGER,
  set_name TEXT,
  armor INTEGER,
  dps REAL, min_dmg INTEGER, max_dmg INTEGER, speed REAL,
  icon TEXT,
  status TEXT,             -- stats_known | stats_hidden
  confirmed INTEGER,       -- seen dropping / looted by players per at least one source
  origin TEXT,             -- new | reworked_classic | classic
  primary_stat TEXT,
  raid TEXT, boss TEXT, kind TEXT,
  has_use INTEGER, has_proc INTEGER, has_equip INTEGER,
  creature_bonus TEXT,     -- ",undead,demon,"
  conditional INTEGER,     -- bonus only in some zones/terrain ("while in Snowy areas")
  revision_count INTEGER,
  last_changed TEXT,
  first_seen_build TEXT,
  description TEXT,
  search TEXT,
  state_json TEXT,
  tooltip_json TEXT
);

CREATE TABLE item_stats (item_id INTEGER, stat TEXT, value REAL, PRIMARY KEY (item_id, stat));
CREATE INDEX item_stats_stat ON item_stats (stat, value);

CREATE TABLE item_effects (item_id INTEGER, ord INTEGER, trigger TEXT, text TEXT, spell_id INTEGER, source TEXT);
CREATE INDEX item_effects_item ON item_effects (item_id);

CREATE TABLE item_sources (item_id INTEGER, site TEXT, raid TEXT, boss TEXT, kind TEXT, status TEXT, url TEXT, note TEXT, name TEXT);
CREATE INDEX item_sources_item ON item_sources (item_id);

CREATE TABLE item_revisions (
  item_id INTEGER, seq INTEGER, origin TEXT, build TEXT, push_id INTEGER, observed_at TEXT, label TEXT,
  state_json TEXT, changes_json TEXT,
  PRIMARY KEY (item_id, seq)
);

CREATE TABLE item_sets (id INTEGER PRIMARY KEY, name TEXT, items_json TEXT, bonuses_json TEXT);

CREATE TABLE conflicts (item_id INTEGER, field TEXT, detail TEXT);
