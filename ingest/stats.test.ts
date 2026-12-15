// Formula checks against items whose in-game tooltips are known. The data-backed suite needs
// `pnpm datamine` to have filled data/ (it is gitignored), so it is skipped on a clean checkout.
import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DATA } from '../datamine/lib/paths.ts';
import { diffStates, displayValue, STAT_BY_KEY, weaponFromDps, type ItemState } from './stats.ts';

describe('pure helpers', () => {
  it('turns ratings into percent at level 60', () => {
    expect(displayValue(STAT_BY_KEY.get('crit'), 14)).toBe(1);
    expect(displayValue(STAT_BY_KEY.get('hit'), 10)).toBe(1);
    expect(displayValue(STAT_BY_KEY.get('dodge'), 18)).toBe(1.5);
    expect(displayValue(STAT_BY_KEY.get('agi'), 23)).toBe(23);
  });

  it('derives weapon damage like the client (floor min, round max)', () => {
    const w = weaponFromDps(47.3333, 2600, 0.6);
    expect([w.min, w.max, w.speed]).toEqual([86, 160, 2.6]);
    expect(w.dps).toBeCloseTo(47.31, 2);
  });

  it('diffs flattened states field by field', () => {
    const base: ItemState = {
      name: 'Shard of the Scale', quality: 4, ilvl: 71, reqLevel: 60, invType: 12, classId: 4, subclassId: 0, bonding: 1,
      allowableClass: -1, itemSet: 241, unique: true, stats: { mp5: 16 }, alloc: {}, armor: 0, weapon: null,
      effects: [{ spellId: 23212, trigger: 1, charges: 0, cooldownMs: 0 }], description: '',
    } as ItemState;
    const next = { ...base, ilvl: 65, stats: { mp5: 10 }, effects: [{ spellId: 1305424, trigger: 1, charges: 0, cooldownMs: 0 }] } as ItemState;
    expect(diffStates(base, next)).toEqual([
      { field: 'effect.1.1305424', from: null, to: 'yes' },
      { field: 'effect.1.23212', from: 'yes', to: null },
      { field: 'ilvl', from: 71, to: 65 },
      { field: 'stat.mp5', from: 16, to: 10 },
    ]);
    expect(diffStates(null, next)).toEqual([]);
  });
});

// The expected values are in-game tooltips from this build; later patches rebalance the same items.
const BUILD = '1.60.1.71346';
const hasData = fs.existsSync(`${DATA}/hotfixes`) && fs.readdirSync(`${DATA}/hotfixes`).some((f) => f.startsWith(`${BUILD.split('.').pop()}-`));

describe.skipIf(!hasData)('against the datamined client', async () => {
  const { loadCurrent } = await import('./current.ts');
  const { effectIndex } = await import('./data.ts');
  const { foreverState } = await import('./stats.ts');
  const cur = await loadCurrent(BUILD);
  const fx = effectIndex(cur.t.ItemXItemEffect, cur.t.ItemEffect);
  const state = (id: number) => foreverState(cur.t.ItemSparse.get(id)!, cur.t.Item.get(id), fx.get(id) ?? [], cur.budget);

  it('Starbreaker Gauntlets 278496 matches the in-game tooltip', () => {
    const s = state(278496);
    expect(s.ilvl).toBe(75);
    expect(s.armor).toBe(298);
    expect(s.stats).toMatchObject({ str: 23, sta: 19, crit: 1, nature_damage: 19 });
  });

  it("Yjn'raathma 278224 has 86-160 damage at 2.60 speed", () => {
    const s = state(278224);
    expect(s.weapon).toMatchObject({ min: 86, max: 160, speed: 2.6 });
    expect(s.weapon!.dps).toBeCloseTo(47.31, 2);
  });

  it('Shard of the Scale 17064 is the reworked Forever version', () => {
    const s = state(17064);
    expect(s.ilvl).toBe(65);
    expect(s.stats.mp5).toBe(10);
    expect(s.effects.map((e) => e.spellId)).toContain(1305424);
  });
}, 120_000);
