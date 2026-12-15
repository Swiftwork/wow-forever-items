// WoWDBDefs (.dbd) parser: column types + per-build layouts.
// Spec: https://github.com/wowdev/WoWDBDefs/blob/master/README.md
import fs from 'node:fs/promises';
import path from 'node:path';
import { get, OFFLINE } from './net.ts';
import { DBD_CACHE } from './paths.ts';

export type BaseType = 'int' | 'float' | 'string' | 'locstring';

export interface DefField {
  name: string;
  type: BaseType;
  /** bits for ints (8/16/32/64); 32 for floats; 0 for strings */
  size: number;
  signed: boolean;
  arrayLength: number; // 0 = scalar
  isId: boolean;
  isInline: boolean;
  isRelation: boolean;
}

export interface BuildDef {
  builds: string[];
  ranges: [string, string][];
  layouts: string[];
  fields: DefField[];
}

export interface Dbd {
  table: string;
  columns: Map<string, BaseType>;
  defs: BuildDef[];
}

const DBD_URL = 'https://raw.githubusercontent.com/wowdev/WoWDBDefs/master/definitions';

export async function loadDbd(table: string, { refresh = false } = {}): Promise<Dbd> {
  const file = path.join(DBD_CACHE, `${table}.dbd`);
  let text: string | undefined;
  if (!refresh) text = await fs.readFile(file, 'utf8').catch(() => undefined);
  if (!text) {
    const res = await get(`${DBD_URL}/${table}.dbd`);
    if (!res.ok) throw new Error(`DBD ${table}: HTTP ${res.status}`);
    text = await res.text();
    await fs.mkdir(DBD_CACHE, { recursive: true });
    await fs.writeFile(file, text);
  }
  return parseDbd(table, text);
}

export function parseDbd(table: string, text: string): Dbd {
  const lines = text.replace(/\r/g, '').split('\n');
  const columns = new Map<string, BaseType>();
  const defs: BuildDef[] = [];
  let i = 0;
  if (lines[0]?.trim() === 'COLUMNS') {
    i = 1;
    for (; i < lines.length && lines[i].trim() !== ''; i++) {
      const m = /^(int|float|string|locstring)(?:<[^>]*>)?\s+([A-Za-z0-9_]+)\??/.exec(lines[i].trim());
      if (m) columns.set(m[2], m[1] as BaseType);
    }
  }
  let cur: BuildDef | null = null;
  for (; i < lines.length; i++) {
    const line = lines[i].split('//')[0].trim();
    if (!line) {
      if (cur) defs.push(cur);
      cur = null;
      continue;
    }
    cur ??= { builds: [], ranges: [], layouts: [], fields: [] };
    if (line.startsWith('BUILD ')) {
      for (const b of line.slice(6).split(',').map((s) => s.trim())) {
        const r = b.split('-');
        if (r.length === 2) cur.ranges.push([r[0], r[1]]);
        else cur.builds.push(b);
      }
    } else if (line.startsWith('LAYOUT ')) {
      cur.layouts.push(...line.slice(7).split(',').map((s) => s.trim()));
    } else if (line.startsWith('COMMENT')) {
      // ignore
    } else {
      const m = /^(?:\$([^$]*)\$)?([A-Za-z0-9_]+)(?:<(u?)(\d+)>)?(?:\[(\d+)\])?/.exec(line);
      if (!m) continue;
      const ann = (m[1] ?? '').split(',');
      const name = m[2];
      const type = columns.get(name) ?? 'int';
      cur.fields.push({
        name,
        type,
        size: type === 'int' ? Number(m[4] ?? 32) : type === 'float' ? 32 : 0,
        signed: type === 'int' ? m[3] !== 'u' : true,
        arrayLength: m[5] ? Number(m[5]) : 0,
        isId: ann.includes('id'),
        isInline: !ann.includes('noninline'),
        isRelation: ann.includes('relation'),
      });
    }
  }
  if (cur) defs.push(cur);
  return { table, columns, defs };
}

function cmpVersion(a: string, b: string): number {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let k = 0; k < 4; k++) if ((pa[k] ?? 0) !== (pb[k] ?? 0)) return (pa[k] ?? 0) - (pb[k] ?? 0);
  return 0;
}

export function defForBuild(dbd: Dbd, build: string): BuildDef {
  const hit = dbd.defs.find(
    (d) =>
      d.builds.includes(build) ||
      d.ranges.some(([lo, hi]) => cmpVersion(build, lo) >= 0 && cmpVersion(build, hi) <= 0),
  );
  if (!hit) throw new Error(`${dbd.table}: no definition for build ${build}`);
  return hit;
}

const refreshed = new Set<string>();

/** The table's layout for a build. A cached definition that predates the build is fetched again (once per run). */
export async function loadDef(table: string, build: string): Promise<BuildDef> {
  try {
    return defForBuild(await loadDbd(table), build);
  } catch (e) {
    if (OFFLINE || refreshed.has(table)) throw e;
    refreshed.add(table);
    return defForBuild(await loadDbd(table, { refresh: true }), build);
  }
}

/** Expanded CSV-style column names for a def, in file order (arrays → Name_0..n). */
export function expandedColumns(def: BuildDef, { includeNonInlineId = true } = {}): string[] {
  const out: string[] = [];
  for (const f of def.fields) {
    if (f.isId && !f.isInline && !includeNonInlineId) continue;
    const base = f.type === 'locstring' && !f.name.endsWith('_lang') ? `${f.name}_lang` : f.name;
    if (f.arrayLength) for (let k = 0; k < f.arrayLength; k++) out.push(`${base}_${k}`);
    else out.push(base);
  }
  return out;
}
