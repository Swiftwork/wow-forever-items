// Display helpers: WoW-style tooltip lines, quality and class colours.
import type { ItemSummary, StatDef } from './types';

export const QUALITY_COLORS = ['#9d9d9d', '#ffffff', '#1eff00', '#0070dd', '#a335ee', '#ff8000', '#e6cc80', '#00ccff'];
export const qualityColor = (q: number) => QUALITY_COLORS[q] ?? '#ffffff';

export const CLASSES: { key: string; name: string; color: string }[] = [
  { key: 'warrior', name: 'Warrior', color: '#c69b6d' },
  { key: 'paladin', name: 'Paladin', color: '#f48cba' },
  { key: 'hunter', name: 'Hunter', color: '#aad372' },
  { key: 'rogue', name: 'Rogue', color: '#fff468' },
  { key: 'priest', name: 'Priest', color: '#ffffff' },
  { key: 'shaman', name: 'Shaman', color: '#0070dd' },
  { key: 'mage', name: 'Mage', color: '#3fc7eb' },
  { key: 'warlock', name: 'Warlock', color: '#8788ee' },
  { key: 'druid', name: 'Druid', color: '#ff7c0a' },
];

export const BONDING: Record<number, string> = {
  1: 'Binds when picked up',
  2: 'Binds when equipped',
  3: 'Binds when used',
  4: 'Quest Item',
};

export const iconUrl = (icon: string | null, size: 'small' | 'medium' | 'large' = 'medium') =>
  `https://wow.zamimg.com/images/wow/icons/${size}/${icon || 'inv_misc_questionmark'}.jpg`;

export const wowheadUrl = (id: number) => `https://www.wowhead.com/forever/item=${id}`;

const CREATURE_PLURAL: Record<string, string> = {
  humanoid: 'Humanoids', elemental: 'Elementals', demon: 'Demons', undead: 'Undead',
  dragonkin: 'Dragonkin', giant: 'Giants', beast: 'Beasts', mechanical: 'Mechanicals',
};
const SCHOOL: Record<string, string> = {
  holy_damage: 'Holy', fire_damage: 'Fire', nature_damage: 'Nature', frost_damage: 'Frost', shadow_damage: 'Shadow', arcane_damage: 'Arcane',
};
const SKILL: Record<string, string> = { skill_mace: 'Maces', skill_axe: 'Axes', skill_dagger: 'Daggers', skill_sword: 'Swords' };

const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(n * 10 === Math.round(n * 10) ? 1 : 2));

/** One stat as a WoW tooltip line. `white` lines sit under the armor line; the rest are green Equip lines. */
export function statLine(key: string, value: number, def?: StatDef): { text: string; white: boolean } {
  const v = fmt(value);
  if (def?.group === 'primary' || def?.group === 'resistance' || key === 'bonus_armor') {
    return { text: `+${v} ${key === 'bonus_armor' ? 'Armor' : def?.label ?? key}`, white: true };
  }
  const eq = (t: string) => ({ text: `Equip: ${t}`, white: false });
  if (SCHOOL[key]) return eq(`Increases damage done by ${SCHOOL[key]} spells and effects by up to ${v}.`);
  if (SKILL[key]) return eq(`Increased ${SKILL[key]} +${v}.`);
  if (key.startsWith('ap_')) return eq(`+${v} Attack Power when fighting ${CREATURE_PLURAL[key.slice(3)] ?? key.slice(3)}.`);
  if (key.startsWith('sd_')) return eq(`Increases damage done to ${CREATURE_PLURAL[key.slice(3)] ?? key.slice(3)} by magical spells and effects by up to ${v}.`);
  switch (key) {
    case 'defense': return eq(`Increased Defense +${v}.`);
    case 'dodge': return eq(`Increases your chance to dodge an attack by ${v}%.`);
    case 'parry': return eq(`Increases your chance to parry an attack by ${v}%.`);
    case 'block': return eq(`Increases your chance to block attacks with a shield by ${v}%.`);
    case 'block_value': return eq(`Increases the block value of your shield by ${v}.`);
    case 'hp5': return eq(`Restores ${v} health per 5 sec.`);
    case 'ap': return eq(`+${v} Attack Power.`);
    case 'rap': return eq(`+${v} ranged Attack Power.`);
    case 'hit': return eq(`Improves your chance to hit by ${v}%.`);
    case 'crit': return eq(`Improves your chance to get a critical strike by ${v}%.`);
    case 'haste': return eq(`Increases your attack and casting speed by ${v}%.`);
    case 'expertise': return eq(`Reduces the chance for your attacks to be dodged or parried by ${v}%.`);
    case 'spell_hit': return eq(`Improves your chance to hit with spells by ${v}%.`);
    case 'spell_crit': return eq(`Improves your chance to get a critical strike with spells by ${v}%.`);
    case 'sp': return eq(`Increases damage and healing done by magical spells and effects by up to ${v}.`);
    case 'healing': return eq(`Increases healing done by spells and effects by up to ${v}.`);
    case 'spell_damage': return eq(`Increases damage done by magical spells and effects by up to ${v}.`);
    case 'mp5': return eq(`Restores ${v} mana per 5 sec.`);
    case 'spell_pen': return eq(`Decreases the magical resistances of your spell targets by ${v}.`);
  }
  return eq(`${def?.label ?? key} +${v}${def?.unit ?? ''}`);
}

/** Compact chip text, e.g. "23 Str" or "1% Crit". */
export function statChip(key: string, value: number, def?: StatDef) {
  return `${fmt(value)}${def?.unit ?? ''} ${def?.short ?? key}`;
}

/** Stats in display order: white lines first, then the rest, each following the stat_defs order. */
export function orderedStats(item: Pick<ItemSummary, 'stats'>, defs: StatDef[]) {
  const order = new Map(defs.map((d, i) => [d.key, i]));
  return Object.entries(item.stats).sort(([a], [b]) => (order.get(a) ?? 999) - (order.get(b) ?? 999));
}

export function slotLabel(i: Pick<ItemSummary, 'slot' | 'armorType' | 'weaponType'>) {
  return [i.slot, i.weaponType ?? i.armorType].filter((x) => x && x !== 'Miscellaneous' && x !== 'Non-equip').join(' · ');
}

export const SITE_NAMES: Record<string, string> = {
  method: 'Method', warcraftmaps: 'Warcraftmaps', timesaver: 'Timesaver', rankedboost: 'RankedBoost', coachcarry: 'CoachCarry', wowhead: 'Wowhead', client: 'Game client',
};

/** "today", "yesterday" or "N days ago" for a revision timestamp (stored as UTC without a zone). */
export function daysAgo(iso: string, now = Date.now()) {
  const t = Date.parse(/[zZ]|[+-]\d\d:?\d\d$/.test(iso) ? iso : `${iso}Z`);
  if (Number.isNaN(t)) return iso;
  // Calendar days in the viewer's time zone: something from yesterday evening is "yesterday", not "today".
  const day = (ms: number) => new Date(ms).setHours(0, 0, 0, 0);
  const days = Math.max(0, Math.round((day(now) - day(t)) / 864e5));
  return days === 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`;
}

export function fmtDate(iso: string | null) {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toISOString().slice(0, 10);
}

export const FIELD_LABELS: Record<string, string> = {
  name: 'Name', quality: 'Quality', ilvl: 'Item level', reqLevel: 'Required level', invType: 'Slot', classId: 'Class', subclassId: 'Subclass',
  bonding: 'Binding', allowableClass: 'Class restriction', itemSet: 'Item set', unique: 'Unique', armor: 'Armor', weapon: 'Weapon damage',
  effects: 'Effects', description: 'Flavor text',
};

const TRIGGER_NAMES: Record<string, string> = { '0': 'Use', '1': 'Equip', '2': 'Chance on hit', '4': 'Soulstone', '5': 'Use (no delay)', '6': 'Learn' };

/** Human label for a revision field such as `stat.mp5`, `effect.1.23212` or `weapon.dps`. */
export function fieldLabel(field: string, defs: StatDef[]): { label: string; spellId: number | null } {
  const [head, a, b] = field.split('.');
  if ((head === 'stat' || head === 'stats') && a) return { label: defs.find((d) => d.key === a)?.label ?? a, spellId: null };
  if (head === 'alloc' && a) return { label: `${defs.find((d) => d.key === a)?.label ?? a} (budget %)`, spellId: null };
  if (head === 'effect' && b) return { label: `${TRIGGER_NAMES[a] ?? `Trigger ${a}`} spell ${b}`, spellId: Number(b) };
  if (head === 'weapon' && a) return { label: `Weapon ${a}`, spellId: null };
  return { label: FIELD_LABELS[field] ?? field, spellId: null };
}

export function fmtValue(v: unknown): string {
  if (v === 'yes') return 'present';
  if (v == null || v === '') return '—';
  if (Array.isArray(v)) return v.map(fmtValue).join('; ') || '—';
  if (typeof v === 'object') {
    const o = v as Record<string, unknown>;
    if ('min' in o && 'max' in o) return `${o.min}–${o.max} @ ${o.speed} (${o.dps} dps)`;
    if ('text' in o) return String(o.text);
    return JSON.stringify(v);
  }
  if (typeof v === 'boolean') return v ? 'Yes' : 'No';
  return String(v);
}
