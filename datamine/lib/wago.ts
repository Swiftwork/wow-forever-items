// wago.tools client: build list + per-build DB2 CSV exports (shipped data, cached on disk).
import fs from 'node:fs/promises';
import path from 'node:path';
import { csvToObjects, type Row } from './csv.ts';
import { loadDef } from './dbd.ts';
import { get } from './net.ts';
import { DATA, RAW } from './paths.ts';

export interface WagoBuild {
  product: string;
  version: string;
  created_at: string;
  build_config: string;
  cdn_config: string;
}

const UA = { 'user-agent': 'wow-forever-raid-items datamine (personal project)' };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function getBuilds(product: string, { refresh = false } = {}): Promise<WagoBuild[]> {
  const file = path.join(DATA, 'builds.json');
  let all: Record<string, WagoBuild[]> | undefined;
  if (!refresh) all = JSON.parse(await fs.readFile(file, 'utf8').catch(() => 'null')) ?? undefined;
  if (!all) {
    const res = await get('https://wago.tools/api/builds', UA);
    if (!res.ok) throw new Error(`wago builds: HTTP ${res.status}`);
    all = (await res.json()) as Record<string, WagoBuild[]>;
    await fs.mkdir(DATA, { recursive: true });
    await fs.writeFile(file, JSON.stringify(all));
  }
  return [...(all[product] ?? [])].sort((a, b) => a.created_at.localeCompare(b.created_at));
}

/**
 * Full version for a bare build number (all the client's hotfix cache and wago's hotfix log give).
 * A build wago has not listed yet is assumed to share the newest listed version's prefix.
 */
export function fullVersion(builds: Pick<WagoBuild, 'version'>[], build: number | string): string {
  const hit = builds.find((b) => b.version.endsWith(`.${build}`));
  return hit?.version ?? `${builds.at(-1)?.version.replace(/\.\d+$/, '') ?? '1.60.1'}.${build}`;
}

async function fetchWithRetry(url: string): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    const res = await get(url, UA);
    if (res.ok || res.status === 404 || res.status === 400 || attempt >= 4) return res;
    await sleep(1500 * 2 ** attempt);
  }
}

/** Raw CSV text for table@build, cached under data/raw/<build>/<table>.csv. null if wago has no such table. */
export async function getCsvText(table: string, build: string): Promise<string | null> {
  const file = path.join(RAW, build, `${table}.csv`);
  const cached = await fs.readFile(file, 'utf8').catch(() => undefined);
  if (cached !== undefined) return cached === '' ? null : cached;
  const res = await fetchWithRetry(`https://wago.tools/db2/${table}/csv?build=${build}`);
  await fs.mkdir(path.dirname(file), { recursive: true });
  if (!res.ok) {
    // 400/404: table not in this build
    if (res.status === 404 || res.status === 400) {
      await fs.writeFile(file, '');
      return null;
    }
    throw new Error(`wago ${table}@${build}: HTTP ${res.status}`);
  }
  const text = await res.text();
  await fs.writeFile(file, text);
  await sleep(250);
  return text;
}

const UNNAMED = /^Field_(\d+)_(\d+)_(\d+)_(\d+)_(\d{3})(?:_lang)?(?:_(\d+))?$/;

/**
 * Rows of table@build with DBD column names. wago exports columns it has no names for as
 * Field_<build>_<index>; those are renamed positionally from the build's DBD definition.
 */
export async function getTable(table: string, build: string): Promise<Row[] | null> {
  const text = await getCsvText(table, build);
  if (text === null) return null;
  const { header, rows } = csvToObjects(text);
  const buildTag = build.replaceAll('.', '_');
  const unnamed = header.filter((h) => UNNAMED.test(h) && h.startsWith(`Field_${buildTag}_`));
  if (!unnamed.length) return rows;

  const def = await loadDef(table, build);
  const fileFields = def.fields.filter((f) => f.isInline);
  const fileFieldsNoId = fileFields.filter((f) => !f.isId);
  const rename = new Map<string, string>();
  for (const h of unnamed) {
    const m = UNNAMED.exec(h)!;
    const idx = Number(m[5]);
    // wago indexes from the first non-ID file field when the ID is not inline
    const f = (header.includes('ID') ? fileFieldsNoId : fileFields)[idx];
    if (!f) continue;
    const base = f.type === 'locstring' && !f.name.endsWith('_lang') ? `${f.name}_lang` : f.name;
    rename.set(h, m[6] !== undefined ? `${base}_${m[6]}` : base);
  }
  return rows.map((r) => {
    const o: Row = {};
    for (const [k, v] of Object.entries(r)) o[rename.get(k) ?? k] = v;
    return o;
  });
}
