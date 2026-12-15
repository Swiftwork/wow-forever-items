// An item's history: Classic original → each Forever build's shipped data → every hotfix push
// wago.tools logged → local DBCache snapshots. Consecutive identical states collapse into one.
import type { Row } from '../datamine/lib/csv.ts';
import { loadDef } from '../datamine/lib/dbd.ts';
import type { WagoHotfix } from '../datamine/lib/wago-hotfixes.ts';
import { diffStates, type FieldChange, type ItemState } from './stats.ts';

export type Origin = 'classic' | 'build' | 'hotfix' | 'local';

export interface RevisionEvent {
  origin: Origin;
  build: string;
  pushId: number | null;
  at: string; // ISO; '' sorts first (Classic)
  label: string;
  state: ItemState | null; // null = item record without stats (hidden)
}

export interface Revision extends RevisionEvent {
  seq: number;
  changes: FieldChange[];
}

/** wago hotfix rows are positional arrays in DBD order ({value,Count} for arrays). */
export async function wagoRowToRow(table: string, build: string, data: unknown[]): Promise<Row> {
  const def = await loadDef(table, build);
  const row: Row = {};
  let i = 0;
  for (const f of def.fields) {
    const v = data[i++];
    const base = f.type === 'locstring' && !f.name.endsWith('_lang') ? `${f.name}_lang` : f.name;
    // floats: same 7-significant-digit form the local DBCache decoder produces
    const fmt = (x: unknown) => (f.type === 'float' ? String(+Math.fround(Number(x ?? 0)).toPrecision(7)) : String(x ?? (f.type === 'int' ? 0 : '')));
    if (f.arrayLength) {
      // wago serialises arrays either as plain JSON arrays or as {value:[...],Count}
      const arr = Array.isArray(v) ? v : ((v as { value?: unknown[] })?.value ?? []);
      for (let k = 0; k < f.arrayLength; k++) row[`${base}_${k}`] = fmt(arr[k] ?? 0);
    } else row[base] = fmt(v);
  }
  return row;
}

/**
 * One entry per push and client build, dated by when its data was first seen. wago logs a push once per
 * locale and again for every build it is re-sent to, and a push can start out without data (hidden) and
 * carry it, or different values, in a later build: those are separate events, not the push's first date.
 */
export function wagoPushes(entries: WagoHotfix[], table: string): WagoHotfix[] {
  const groups = new Map<string, WagoHotfix[]>();
  for (const e of entries) {
    if (e.table_name !== table || e.status !== 1 || !e.data) continue;
    const key = `${e.push_id}|${e.build}`;
    groups.set(key, [...(groups.get(key) ?? []), e]);
  }
  const out: WagoHotfix[] = [];
  for (const list of groups.values()) {
    const byDate = list.sort((x, y) => x.created_at.localeCompare(y.created_at));
    // prefer an enUS copy for its English strings
    out.push({ ...(byDate.find((e) => e.locale === 'enUS') ?? byDate[0]), created_at: byDate[0].created_at });
  }
  return out.sort((x, y) => x.created_at.localeCompare(y.created_at) || x.build - y.build || x.push_id - y.push_id);
}

const hasStats = (s: ItemState | null) => !!s;

/** Collapse events into revisions, computing field-level changes against the previous kept state. */
export function collapse(events: RevisionEvent[], englishName: string): Revision[] {
  const sorted = [...events].sort((a, b) => a.at.localeCompare(b.at) || ORDER[a.origin] - ORDER[b.origin]);
  const out: Revision[] = [];
  let prev: ItemState | null = null;
  let prevHad = false;
  for (const ev of sorted) {
    // wago copies may carry another locale's strings: keep names English
    if (ev.state && ev.origin === 'hotfix') ev.state = { ...ev.state, name: englishName || ev.state.name };
    if (!ev.state) {
      if (!out.length) out.push({ ...ev, seq: 0, changes: [] }); // first appearance without stats
      continue;
    }
    const changes = diffStates(prev, ev.state);
    if (prevHad && !changes.length) continue;
    out.push({ ...ev, seq: out.length, changes });
    prev = ev.state;
    prevHad = hasStats(ev.state);
  }
  return out;
}

const ORDER: Record<Origin, number> = { classic: 0, build: 1, hotfix: 2, local: 3 };
