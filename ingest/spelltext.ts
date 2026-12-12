// Render a spell's client description ($s1, $d, $o1, $h, ...) into tooltip text.
import type { Row } from '../datamine/lib/csv.ts';

export interface SpellTables {
  Spell: Map<number, Row>;
  SpellEffect: Map<number, Row>;
  SpellMisc: Map<number, Row>;
  SpellDuration: Map<number, Row>;
  SpellAuraOptions: Map<number, Row>;
}

export type EffectsBySpell = Map<number, Row[]>;

export function effectsBySpell(spellEffect: Map<number, Row>): EffectsBySpell {
  const out: EffectsBySpell = new Map();
  for (const e of spellEffect.values()) {
    const id = Number(e.SpellID);
    const list = out.get(id) ?? [];
    list.push(e);
    out.set(id, list);
  }
  for (const list of out.values()) list.sort((a, b) => Number(a.EffectIndex) - Number(b.EffectIndex));
  return out;
}

const fmtDur = (ms: number) =>
  ms <= 0 ? '' : ms >= 3600_000 ? `${+(ms / 3600_000).toFixed(1)} hrs` : ms >= 60_000 ? `${+(ms / 60_000).toFixed(1)} min` : `${+(ms / 1000).toFixed(1)} sec`;

export function renderSpell(spellId: number, t: SpellTables, effects: EffectsBySpell, depth = 0): string {
  const desc = t.Spell.get(spellId)?.Description_lang ?? '';
  const effectVal = (sid: number, idx: number) => {
    const e = (effects.get(sid) ?? []).find((x) => Number(x.EffectIndex) === idx - 1);
    if (!e) return 0;
    if (e.EffectBasePointsF !== undefined && Number(e.EffectBasePointsF)) return Math.abs(Number(e.EffectBasePointsF));
    return Math.abs(Number(e.EffectBasePoints ?? 0) + Math.max(1, Number(e.EffectDieSides ?? 1)));
  };
  const period = (sid: number, idx: number) =>
    Number((effects.get(sid) ?? []).find((x) => Number(x.EffectIndex) === idx - 1)?.EffectAuraPeriod ?? 0);
  const duration = (sid: number) => {
    const misc = [...t.SpellMisc.values()].find((m) => Number(m.SpellID) === sid);
    return Number(t.SpellDuration.get(Number(misc?.DurationIndex))?.Duration ?? 0);
  };
  const procChance = (sid: number) => {
    const o = [...t.SpellAuraOptions.values()].find((m) => Number(m.SpellID) === sid);
    return Number(o?.ProcChance ?? 0);
  };
  let lastNum = 0;
  const out = desc
    .replace(/\$\{([^}]*)\}/g, (_, expr: string) => expr.replace(/\$/g, ''))
    .replace(/\$\/(\d+);(\d*)([sSmMoO])(\d)/g, (_, div, sid, __, idx) => {
      lastNum = effectVal(Number(sid) || spellId, Number(idx)) / Number(div);
      return String(+lastNum.toFixed(1));
    })
    .replace(/\$(\d*)([sSmM])(\d)/g, (_, sid, __, idx) => String((lastNum = effectVal(Number(sid) || spellId, Number(idx)))))
    .replace(/\$(\d*)[oO](\d)/g, (_, sid, idx) => {
      const s = Number(sid) || spellId;
      const p = period(s, Number(idx));
      lastNum = p ? Math.round((effectVal(s, Number(idx)) * duration(s)) / p) : effectVal(s, Number(idx));
      return String(lastNum);
    })
    .replace(/\$(\d*)[tT](\d)/g, (_, sid, idx) => String(period(Number(sid) || spellId, Number(idx)) / 1000))
    .replace(/\$(\d*)[dD]/g, (_, sid) => fmtDur(duration(Number(sid) || spellId)))
    .replace(/\$(\d*)[hH]/g, (_, sid) => String(procChance(Number(sid) || spellId)))
    .replace(/\$[lL]([^:;]*):([^;]*);/g, (_, one, many) => (lastNum === 1 ? one : many))
    .replace(/\$\?[^[]*\[([^\]]*)\]\[([^\]]*)\]/g, '$1')
    .replace(/\$[a-zA-Z]+\d*/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return depth > 0 ? out : out;
}

export const TRIGGERS: Record<number, string> = { 0: 'Use', 1: 'Equip', 2: 'Chance on hit', 4: 'Use', 5: 'Use', 6: 'Use' };
