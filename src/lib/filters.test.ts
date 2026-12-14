import { describe, expect, it } from 'vitest';
import { DEFAULTS, facetCounts, groupItems, matches, parseFilters, toParams, type Filters } from './filters';
import type { Facets, ItemSummary } from './types';

const item = (p: Partial<ItemSummary>): ItemSummary => ({
  id: 1, name: 'Item', quality: 4, ilvl: 65, reqLevel: 60, invType: 1, slot: 'Head', itemType: 'Armor', armorType: 'Leather',
  weaponType: null, bonding: 1, unique: false, classes: [], setId: null, setName: null, armor: 100, dps: null, minDmg: null,
  maxDmg: null, speed: null, icon: null, status: 'stats_known', confirmed: true, origin: 'new', primaryStat: null, raid: 'hyjal',
  boss: 'bandalar', kind: 'boss', hasUse: false, hasProc: false, hasEquip: false, creature: [], conditional: false,
  revisionCount: 0, lastChanged: null, recent: null, firstSeenBuild: null, description: null, stats: {}, effects: [], sites: [], ...p,
});

const facets: Facets = {
  raids: [{ key: 'hyjal', name: 'Hyjal Summit', order: 1 }, { key: 'onyxia', name: "Onyxia's Lair", order: 3 }],
  bosses: [{ key: 'bandalar', raid: 'hyjal', name: 'Bandalar', order: 1 }, { key: 'onyxia', raid: 'onyxia', name: 'Onyxia', order: 1 }],
  stats: [],
  meta: {},
};

const items = [
  item({ id: 1, name: 'Agi Helm', stats: { agi: 20, sta: 10 }, ilvl: 75 }),
  item({ id: 2, name: 'Healer Robe', slot: 'Chest', armorType: 'Cloth', stats: { int: 15, healing: 40 }, classes: ['priest', 'mage'] }),
  item({ id: 3, name: 'Plate Legs', slot: 'Legs', armorType: 'Plate', stats: { str: 20, sta: 20 }, raid: 'onyxia', boss: 'onyxia', revisionCount: 2 }),
  item({ id: 4, name: 'Mystery Ring', slot: 'Finger', armorType: 'Miscellaneous', status: 'stats_hidden', raid: null, boss: null, kind: 'unsourced' }),
];

const f = (p: Partial<Filters>): Filters => ({ ...DEFAULTS, ...p });

describe('URL encoding', () => {
  it('round-trips through query params and drops defaults', () => {
    const want = f({ q: 'helm', stats: ['agi', 'sta'], statMode: 'any', mins: { agi: 15 }, armor: ['Leather'], g1: 'slot', g2: '', sort: 'stat:agi', dir: 'asc', ilvlMin: 70 });
    const params = toParams(want);
    expect(params.view).toBe('');
    const clean = Object.fromEntries(Object.entries(params).filter(([, v]) => v !== ''));
    const back = parseFilters(clean);
    expect({ ...back, g2: back.g2 === ('none' as never) ? '' : back.g2 }).toEqual(want);
  });
});

describe('matching', () => {
  it('ANDs or ORs stat chips, with minimums', () => {
    const ids = (p: Partial<Filters>) => items.filter((i) => matches(i, f(p))).map((i) => i.id);
    expect(ids({ stats: ['agi', 'sta'] })).toEqual([1]);
    expect(ids({ stats: ['agi', 'str'], statMode: 'any' })).toEqual([1, 3]);
    expect(ids({ stats: ['sta'], mins: { sta: 15 } })).toEqual([3]);
  });

  it('filters by armor type, class, raid, revisions and search', () => {
    const ids = (p: Partial<Filters>) => items.filter((i) => matches(i, f(p))).map((i) => i.id);
    expect(ids({ armor: ['Cloth', 'Plate'] })).toEqual([2, 3]);
    expect(ids({ cls: 'priest' })).toEqual([1, 2, 3, 4]); // empty class list = everyone
    expect(ids({ cls: 'warrior' })).toEqual([1, 3, 4]);
    expect(ids({ raid: ['none'] })).toEqual([4]);
    expect(ids({ rev: 'revised' })).toEqual([3]);
    expect(ids({ status: ['hidden'] })).toEqual([4]);
    expect(ids({ q: 'robe' })).toEqual([2]);
  });

  it('counts facets ignoring their own selection', () => {
    const counts = facetCounts(items, f({ armor: ['Plate'], raid: ['hyjal'] }), 'armor');
    expect(counts.get('Leather')).toBe(1);
    expect(counts.get('Cloth')).toBe(1);
    expect(counts.get('Plate')).toBeUndefined();
  });
});

describe('grouping', () => {
  it('groups two levels deep in raid order and sorts inside groups', () => {
    const groups = groupItems(items, f({ g1: 'raid', g2: 'slot', sort: 'ilvl', dir: 'desc' }), facets);
    expect(groups.map((g) => g.label)).toEqual(['Hyjal Summit', "Onyxia's Lair", 'Source unconfirmed']);
    expect(groups[0].children.map((c) => c.label)).toEqual(['Head', 'Chest']);
  });

  it('can group by armor type with plate first', () => {
    const groups = groupItems(items, f({ g1: 'armor', g2: '' }), facets);
    expect(groups.map((g) => g.label)).toEqual(['Plate', 'Leather', 'Cloth', 'Miscellaneous']);
  });

  it('ignores the second level under None and never repeats a level', () => {
    const none = groupItems(items, f({ g1: '', g2: 'boss' }), facets);
    expect(none).toHaveLength(1);
    expect(none[0].items).toHaveLength(items.length);
    const twice = groupItems(items, f({ g1: 'raid', g2: 'raid' }), facets);
    expect(twice.every((g) => g.children.length === 0)).toBe(true);
  });
});
