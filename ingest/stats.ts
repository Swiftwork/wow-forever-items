// Item math for the Forever client (retail-style data): stat allocations × RandPropPoints budget,
// armor/weapon damage from the ItemArmor*/ItemDamage* curves, plus Classic Era's absolute values
// mapped onto the same stat keys so both can be diffed.
import type { Row } from '../datamine/lib/csv.ts';

export type StatGroup = 'primary' | 'defense' | 'physical' | 'caster' | 'resistance' | 'creature' | 'skill';

export interface StatDef {
  id: number;
  key: string;
  label: string;
  short: string;
  group: StatGroup;
  /** rating needed for 1% at level 60; values are stored as percent when set */
  ratingPerPct?: number;
  unit?: '%';
}

const S = (id: number, key: string, label: string, short: string, group: StatGroup, ratingPerPct?: number): StatDef => ({
  id, key, label, short, group, ...(ratingPerPct ? { ratingPerPct, unit: '%' as const } : {}),
});

/** Forever item stat IDs (ItemSparse.StatModifier_bonusStat), labelled from Wowhead's Forever tooltips. */
export const STATS: StatDef[] = [
  S(3, 'agi', 'Agility', 'Agi', 'primary'),
  S(4, 'str', 'Strength', 'Str', 'primary'),
  S(5, 'int', 'Intellect', 'Int', 'primary'),
  S(6, 'spi', 'Spirit', 'Spi', 'primary'),
  S(7, 'sta', 'Stamina', 'Sta', 'primary'),
  S(50, 'bonus_armor', 'Bonus Armor', 'Armor+', 'defense'),
  S(12, 'defense', 'Defense', 'Def', 'defense'),
  S(13, 'dodge', 'Dodge', 'Dodge', 'defense', 12),
  S(14, 'parry', 'Parry', 'Parry', 'defense', 15),
  S(15, 'block', 'Block chance', 'Block', 'defense', 5),
  S(48, 'block_value', 'Block Value', 'BV', 'defense'),
  S(46, 'hp5', 'Health per 5 sec', 'HP5', 'defense'),
  S(38, 'ap', 'Attack Power', 'AP', 'physical'),
  S(39, 'rap', 'Ranged Attack Power', 'RAP', 'physical'),
  S(31, 'hit', 'Hit', 'Hit', 'physical', 10),
  S(32, 'crit', 'Critical Strike', 'Crit', 'physical', 14),
  S(36, 'haste', 'Attack & Casting Speed', 'Haste', 'physical', 10),
  S(37, 'expertise', 'Dodge/Parry reduction', 'Exp', 'physical', 10),
  // Classic-only: 1.x granted these as % equip spells; Forever folds them into hit/crit
  { id: 18, key: 'spell_hit', label: 'Spell Hit', short: 'SpHit', group: 'caster', unit: '%' },
  { id: 21, key: 'spell_crit', label: 'Spell Critical', short: 'SpCrit', group: 'caster', unit: '%' },
  S(45, 'sp', 'Spell Power (damage & healing)', 'SP', 'caster'),
  S(41, 'healing', 'Healing Power', 'Heal', 'caster'),
  S(42, 'spell_damage', 'Spell Damage', 'SpDmg', 'caster'),
  S(84, 'holy_damage', 'Holy Spell Damage', 'Holy', 'caster'),
  S(85, 'fire_damage', 'Fire Spell Damage', 'Fire', 'caster'),
  S(86, 'nature_damage', 'Nature Spell Damage', 'Nature', 'caster'),
  S(87, 'frost_damage', 'Frost Spell Damage', 'Frost', 'caster'),
  S(88, 'shadow_damage', 'Shadow Spell Damage', 'Shadow', 'caster'),
  S(89, 'arcane_damage', 'Arcane Spell Damage', 'Arcane', 'caster'),
  S(43, 'mp5', 'Mana per 5 sec', 'MP5', 'caster'),
  S(47, 'spell_pen', 'Spell Penetration', 'Pen', 'caster'),
  S(51, 'fire_res', 'Fire Resistance', 'FR', 'resistance'),
  S(52, 'frost_res', 'Frost Resistance', 'FrR', 'resistance'),
  S(53, 'holy_res', 'Holy Resistance', 'HR', 'resistance'),
  S(54, 'shadow_res', 'Shadow Resistance', 'SR', 'resistance'),
  S(55, 'nature_res', 'Nature Resistance', 'NR', 'resistance'),
  S(56, 'arcane_res', 'Arcane Resistance', 'AR', 'resistance'),
  S(124, 'all_res', 'All Resistances', 'AllRes', 'resistance'),
  S(125, 'ap_humanoid', 'Attack Power vs Humanoids', 'AP·Hum', 'creature'),
  S(126, 'ap_elemental', 'Attack Power vs Elementals', 'AP·Elem', 'creature'),
  S(127, 'ap_demon', 'Attack Power vs Demons', 'AP·Dem', 'creature'),
  S(128, 'ap_undead', 'Attack Power vs Undead', 'AP·Und', 'creature'),
  S(129, 'ap_dragonkin', 'Attack Power vs Dragonkin', 'AP·Drg', 'creature'),
  S(130, 'ap_giant', 'Attack Power vs Giants', 'AP·Gnt', 'creature'),
  S(131, 'ap_beast', 'Attack Power vs Beasts', 'AP·Bst', 'creature'),
  S(132, 'ap_mechanical', 'Attack Power vs Mechanicals', 'AP·Mech', 'creature'),
  S(133, 'sd_humanoid', 'Spell Damage vs Humanoids', 'SD·Hum', 'creature'),
  S(134, 'sd_elemental', 'Spell Damage vs Elementals', 'SD·Elem', 'creature'),
  S(135, 'sd_demon', 'Spell Damage vs Demons', 'SD·Dem', 'creature'),
  S(136, 'sd_undead', 'Spell Damage vs Undead', 'SD·Und', 'creature'),
  S(137, 'sd_dragonkin', 'Spell Damage vs Dragonkin', 'SD·Drg', 'creature'),
  S(138, 'sd_giant', 'Spell Damage vs Giants', 'SD·Gnt', 'creature'),
  S(139, 'sd_beast', 'Spell Damage vs Beasts', 'SD·Bst', 'creature'),
  S(100, 'skill_mace', 'Mace Skill', 'Mace', 'skill'),
  S(101, 'skill_axe', 'Axe Skill', 'Axe', 'skill'),
  S(102, 'skill_dagger', 'Dagger Skill', 'Dagger', 'skill'),
  S(103, 'skill_sword', 'Sword Skill', 'Sword', 'skill'),
];
export const STAT_BY_ID = new Map(STATS.map((s) => [s.id, s]));
export const STAT_BY_KEY = new Map(STATS.map((s) => [s.key, s]));

export const INVENTORY_TYPES: Record<number, string> = {
  0: 'Non-equip', 1: 'Head', 2: 'Neck', 3: 'Shoulder', 4: 'Shirt', 5: 'Chest', 6: 'Waist', 7: 'Legs', 8: 'Feet',
  9: 'Wrist', 10: 'Hands', 11: 'Finger', 12: 'Trinket', 13: 'One-Hand', 14: 'Off Hand', 15: 'Ranged', 16: 'Back',
  17: 'Two-Hand', 18: 'Bag', 19: 'Tabard', 20: 'Chest', 21: 'Main Hand', 22: 'Off Hand', 23: 'Held In Off-hand',
  24: 'Ammo', 25: 'Thrown', 26: 'Ranged', 27: 'Quiver', 28: 'Relic',
};
export const WEAPON_TYPES: Record<number, string> = {
  0: 'Axe', 1: 'Axe', 2: 'Bow', 3: 'Gun', 4: 'Mace', 5: 'Mace', 6: 'Polearm', 7: 'Sword', 8: 'Sword', 10: 'Staff',
  13: 'Fist Weapon', 14: 'Miscellaneous', 15: 'Dagger', 16: 'Thrown', 17: 'Spear', 18: 'Crossbow', 19: 'Wand', 20: 'Fishing Pole',
};
export const ARMOR_TYPES: Record<number, string> = {
  0: 'Miscellaneous', 1: 'Cloth', 2: 'Leather', 3: 'Mail', 4: 'Plate', 6: 'Shield', 7: 'Libram', 8: 'Idol', 9: 'Totem',
};
export const QUALITIES = ['Poor', 'Common', 'Uncommon', 'Rare', 'Epic', 'Legendary', 'Artifact', 'Heirloom'];
export const CLASSES: Record<number, string> = {
  1: 'Warrior', 2: 'Paladin', 3: 'Hunter', 4: 'Rogue', 5: 'Priest', 7: 'Shaman', 8: 'Mage', 9: 'Warlock', 11: 'Druid',
};
export const BONDING = ['', 'Binds when picked up', 'Binds when equipped', 'Binds when used', 'Quest item', 'Quest item'];

/** Per-build lookup tables (shipped CSV with hotfixes applied). */
export interface BudgetTables {
  rpp: Map<number, Row>;
  armorTotal: Map<number, Row>;
  armorQuality: Map<number, Row>;
  armorLocation: Map<number, Row>;
  armorShield: Map<number, Row>;
  damage: Record<string, Map<number, Row>>;
}

export interface WeaponStats {
  min: number;
  max: number;
  speed: number;
  dps: number;
}

export interface ItemEffectRef {
  spellId: number;
  trigger: number; // 0 use, 1 equip, 2 chance on hit, ...
  charges: number;
  cooldownMs: number;
}

/** A normalised, diffable view of one item at one point in time. */
export interface ItemState {
  name: string;
  quality: number;
  ilvl: number;
  reqLevel: number;
  invType: number;
  classId: number;
  subclassId: number;
  bonding: number;
  allowableClass: number;
  itemSet: number;
  unique: boolean;
  stats: Record<string, number>;
  /** the raw allocations behind computed stats (Forever only) */
  alloc: Record<string, number>;
  armor: number;
  weapon: WeaponStats | null;
  effects: ItemEffectRef[];
  description: string;
}

const qualityKey = (q: number) => (q >= 4 ? 'Epic' : q === 3 ? 'Superior' : 'Good');

export function slotBudgetIndex(invType: number): number {
  if ([1, 4, 5, 7, 17, 20].includes(invType)) return 0;
  if ([3, 6, 8, 10, 12].includes(invType)) return 1;
  if ([2, 9, 11, 14, 16, 23].includes(invType)) return 2;
  if ([13, 21, 22].includes(invType)) return 3;
  return 4;
}

const num = (r: Row | undefined, k: string) => (r ? Number(r[k] ?? 0) || 0 : 0);
const round1 = (x: number) => Math.round(x * 10) / 10;

export function budgetFor(t: BudgetTables, ilvl: number, quality: number, invType: number): number {
  const row = t.rpp.get(ilvl);
  const k = `${qualityKey(quality)}F_${slotBudgetIndex(invType)}`;
  return row?.[k] !== undefined ? num(row, k) : num(row, `${qualityKey(quality)}_${slotBudgetIndex(invType)}`);
}

/** Display value for a stat amount: rating stats become percent. */
export function displayValue(def: StatDef | undefined, amount: number): number {
  return def?.ratingPerPct ? round1(amount / def.ratingPerPct) : amount;
}

const CASTER_WEAPON = 0x200; // Flags[1]

function damageTable(classId: number, subclass: number, invType: number, flags1: number): string | null {
  if (classId !== 2) return null;
  if (subclass === 19) return 'ItemDamageWand';
  if (subclass === 16 || invType === 25) return 'ItemDamageThrown';
  if ([2, 3, 18].includes(subclass)) return 'ItemDamageRanged';
  const caster = (flags1 & CASTER_WEAPON) !== 0;
  if (invType === 17) return caster ? 'ItemDamageTwoHandCaster' : 'ItemDamageTwoHand';
  return caster ? 'ItemDamageOneHandCaster' : 'ItemDamageOneHand';
}

export function weaponFromDps(dps: number, delayMs: number, variance: number): WeaponStats {
  const speed = delayMs / 1000;
  const avg = dps * speed;
  const min = Math.floor(avg * (1 - variance / 2));
  const max = Math.floor(avg * (1 + variance / 2) + 0.5);
  return { min, max, speed, dps: speed ? Math.round(((min + max) / 2 / speed) * 100) / 100 : 0 };
}

const ARMOR_COL: Record<number, string> = { 1: 'Cloth', 2: 'Leather', 3: 'Mail', 4: 'Plate' };
const LOC_COL: Record<number, string> = { 1: 'Clothmodifier', 2: 'Leathermodifier', 3: 'Chainmodifier', 4: 'Platemodifier' };

export function computeArmor(t: BudgetTables, classId: number, subclass: number, invType: number, ilvl: number, quality: number): number {
  if (classId !== 4) return 0;
  if (subclass === 6) return Math.round(num(t.armorShield.get(ilvl), `Quality_${quality}`));
  const col = ARMOR_COL[subclass];
  if (!col) return 0;
  const total = [...t.armorTotal.values()].find((r) => num(r, 'ItemLevel') === ilvl) ?? t.armorTotal.get(ilvl);
  const loc = t.armorLocation.get(invType === 20 ? 5 : invType);
  const q = num(t.armorQuality.get(ilvl), `Qualitymod_${quality}`);
  return Math.round(num(total, col) * num(loc, LOC_COL[subclass]) * q);
}

/** Forever ItemSparse (+ Item) → state, using one build's budget tables. */
export function foreverState(sparse: Row, item: Row | undefined, effects: ItemEffectRef[], t: BudgetTables): ItemState {
  const ilvl = num(sparse, 'ItemLevel');
  const quality = num(sparse, 'OverallQualityID');
  const invType = num(sparse, 'InventoryType') || num(item, 'InventoryType');
  const classId = num(item, 'ClassID');
  const subclassId = num(item, 'SubclassID');
  const budget = budgetFor(t, ilvl, quality, invType);
  const stats: Record<string, number> = {};
  const alloc: Record<string, number> = {};
  for (let k = 0; k < 10; k++) {
    const id = num(sparse, `StatModifier_bonusStat_${k}`);
    const a = num(sparse, `StatPercentEditor_${k}`);
    if (id < 0 || !a) continue;
    const def = STAT_BY_ID.get(id);
    const key = def?.key ?? `stat_${id}`;
    const amount = Math.round((a * budget) / 10000);
    stats[key] = (stats[key] ?? 0) + displayValue(def, amount);
    alloc[key] = (alloc[key] ?? 0) + a;
  }
  let weapon: WeaponStats | null = null;
  const dmgTable = damageTable(classId, subclassId, invType, num(sparse, 'Flags_1'));
  const delay = num(sparse, 'ItemDelay');
  if (dmgTable && delay) {
    const dps = num([...(t.damage[dmgTable]?.values() ?? [])].find((r) => num(r, 'ItemLevel') === ilvl), `Quality_${quality}`);
    if (dps) weapon = weaponFromDps(dps, delay, num(sparse, 'DmgVariance'));
  }
  return {
    name: sparse.Display_lang ?? '',
    quality,
    ilvl,
    reqLevel: num(sparse, 'RequiredLevel'),
    invType,
    classId,
    subclassId,
    bonding: num(sparse, 'Bonding'),
    allowableClass: num(sparse, 'AllowableClass'),
    itemSet: num(sparse, 'ItemSet'),
    // Forever marks Unique-Equipped through an ItemLimitCategory rather than MaxCount
    unique: num(sparse, 'MaxCount') === 1 || num(sparse, 'LimitCategory') > 0,
    stats,
    alloc,
    armor: computeArmor(t, classId, subclassId, invType, ilvl, quality),
    weapon,
    effects,
    description: sparse.Description_lang ?? '',
  };
}

// ---- Classic Era (absolute values) ----

/** Classic item stat IDs that exist in Classic ItemSparse.StatModifier_bonusStat. */
const CLASSIC_STAT: Record<number, string> = { 3: 'agi', 4: 'str', 5: 'int', 6: 'spi', 7: 'sta', 0: 'mana', 1: 'health' };
const CLASSIC_RES = ['', 'holy_res', 'fire_res', 'nature_res', 'frost_res', 'shadow_res', 'arcane_res'];
const SCHOOL_DMG: Record<number, string> = { 2: 'holy_damage', 4: 'fire_damage', 8: 'nature_damage', 16: 'frost_damage', 32: 'shadow_damage', 64: 'arcane_damage' };
const CREATURE: Record<number, string> = { 1: 'beast', 2: 'dragonkin', 3: 'demon', 4: 'elemental', 5: 'giant', 6: 'undead', 7: 'humanoid', 9: 'mechanical' };

/** Map one Classic equip spell's aura effects onto stat keys (the 1.x way of granting SP/hit/crit/...). */
export function classicSpellStats(effects: Row[]): Record<string, number> {
  const out: Record<string, number> = {};
  const add = (k: string, v: number) => (out[k] = (out[k] ?? 0) + v);
  // Classic: shown value = EffectBasePoints + EffectDieSides (a 1-sided die)
  const value = (e: Row) => num(e, 'EffectBasePoints') + Math.max(1, num(e, 'EffectDieSides'));
  const healing = effects.find((e) => num(e, 'EffectAura') === 135);
  for (const e of effects) {
    const aura = num(e, 'EffectAura');
    const v = value(e);
    const misc = num(e, 'EffectMiscValue_0');
    switch (aura) {
      case 13: // mod damage done
        if ((misc & 126) === 126) add(healing && value(healing) === v ? 'sp' : 'spell_damage', v);
        else if (SCHOOL_DMG[misc]) add(SCHOOL_DMG[misc], v);
        break;
      case 135:
        if (!out.sp) add('healing', v);
        break;
      case 99: add('ap', v); break;
      case 124: add('rap', v); break;
      case 85: add('mp5', v); break;
      case 84: add('hp5', v); break;
      case 52: add('crit', v); break;
      case 57: add('crit', 0); add('spell_crit', v); break;
      case 54: add('hit', v); break;
      case 55: add('spell_hit', v); break;
      case 49: add('dodge', v); break;
      case 47: add('parry', v); break;
      case 51: add('block', v); break;
      case 158: add('block_value', v); break;
      case 30: if (misc === 95) add('defense', v); break;
      case 123: add('spell_pen', -v); break;
      case 102: case 131: {
        const type = Object.entries(CREATURE).find(([bit]) => misc & (1 << (Number(bit) - 1)))?.[1];
        if (type) add(`ap_${type}`, v);
        break;
      }
    }
  }
  for (const k of Object.keys(out)) if (!out[k]) delete out[k];
  return out;
}

export function classicState(sparse: Row, item: Row | undefined, equipStats: Record<string, number>, effects: ItemEffectRef[]): ItemState {
  const stats: Record<string, number> = {};
  for (let k = 0; k < 10; k++) {
    const key = CLASSIC_STAT[num(sparse, `StatModifier_bonusStat_${k}`)];
    const v = num(sparse, `StatModifier_bonusAmount_${k}`);
    if (key && v) stats[key] = (stats[key] ?? 0) + v;
  }
  for (let r = 1; r < 7; r++) {
    const v = num(sparse, `Resistances_${r}`);
    if (v) stats[CLASSIC_RES[r]] = v;
  }
  for (const [k, v] of Object.entries(equipStats)) stats[k] = (stats[k] ?? 0) + v;
  const delay = num(sparse, 'ItemDelay');
  const min = num(sparse, 'MinDamage_0');
  const max = num(sparse, 'MaxDamage_0');
  return {
    name: sparse.Display_lang ?? '',
    quality: num(sparse, 'OverallQualityID'),
    ilvl: num(sparse, 'ItemLevel'),
    reqLevel: num(sparse, 'RequiredLevel'),
    invType: num(sparse, 'InventoryType'),
    classId: num(item, 'ClassID'),
    subclassId: num(item, 'SubclassID'),
    bonding: num(sparse, 'Bonding'),
    allowableClass: num(sparse, 'AllowableClass'),
    itemSet: num(sparse, 'ItemSet'),
    unique: num(sparse, 'MaxCount') === 1,
    stats,
    alloc: {},
    armor: num(sparse, 'Resistances_0'),
    weapon: delay && max ? { min, max, speed: delay / 1000, dps: Math.round(((min + max) / 2 / (delay / 1000)) * 100) / 100 } : null,
    effects,
    description: sparse.Description_lang ?? '',
  };
}

// ---- diffs ----

export interface FieldChange {
  field: string;
  from: unknown;
  to: unknown;
}

const flat = (s: ItemState): Record<string, unknown> => {
  const o: Record<string, unknown> = {
    name: s.name, quality: s.quality, ilvl: s.ilvl, reqLevel: s.reqLevel, invType: s.invType,
    bonding: s.bonding, allowableClass: s.allowableClass, itemSet: s.itemSet, unique: s.unique,
    armor: s.armor, description: s.description,
  };
  for (const [k, v] of Object.entries(s.stats)) o[`stat.${k}`] = v;
  if (s.weapon) {
    o['weapon.damage'] = `${s.weapon.min}-${s.weapon.max}`;
    o['weapon.speed'] = s.weapon.speed;
    o['weapon.dps'] = s.weapon.dps;
  }
  s.effects.forEach((e) => (o[`effect.${e.trigger}.${e.spellId}`] = e.cooldownMs ? `cd ${e.cooldownMs / 1000}s` : 'yes'));
  return o;
};

/** Field-level changes from a to b, ignoring locale-only name differences when asked. */
export function diffStates(a: ItemState | null, b: ItemState, { ignoreName = false } = {}): FieldChange[] {
  if (!a) return [];
  const fa = flat(a);
  const fb = flat(b);
  const keys = new Set([...Object.keys(fa), ...Object.keys(fb)]);
  const out: FieldChange[] = [];
  for (const k of keys) {
    if (ignoreName && (k === 'name' || k === 'description')) continue;
    if (JSON.stringify(fa[k]) !== JSON.stringify(fb[k])) out.push({ field: k, from: fa[k] ?? null, to: fb[k] ?? null });
  }
  return out.sort((x, y) => x.field.localeCompare(y.field));
}
