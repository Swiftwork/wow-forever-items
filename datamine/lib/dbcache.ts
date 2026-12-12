// DBCache.bin (XFTH) reader. Entry layouts follow wowdev/DBCD (HTFXReader / HTFXStructs).
import fs from 'node:fs/promises';
import type { Row } from './csv.ts';
import { defForBuild, loadDbd, type DefField } from './dbd.ts';
import { loadTableHashes, tableHash } from './jenkins.ts';

const XFTH = 0x48544658;
export const RecordState = { NotSet: 0, Valid: 1, Delete: 2, Invalid: 3, NotPublic: 4 } as const;

export interface HotfixEntry {
  regionId: number;
  pushId: number;
  uniqueId: number;
  tableHash: number;
  recordId: number;
  state: number;
  data: Uint8Array;
}

export interface DbCache {
  version: number;
  build: number;
  entries: HotfixEntry[];
}

export async function readDbCache(file: string): Promise<DbCache> {
  const buf = await fs.readFile(file);
  return parseDbCache(new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength));
}

export function parseDbCache(bytes: Uint8Array): DbCache {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (dv.getUint32(0, true) !== XFTH) throw new Error('DBCache: bad magic');
  const version = dv.getInt32(4, true);
  const build = dv.getInt32(8, true);
  if (version < 9) throw new Error(`DBCache: version ${version} not supported (expected 9)`);
  let p = 12 + 32; // header + sha256
  const entries: HotfixEntry[] = [];
  while (p + 32 <= bytes.length) {
    if (dv.getUint32(p, true) !== XFTH) throw new Error(`DBCache: bad entry magic at ${p}`);
    const e = {
      regionId: dv.getInt32(p + 4, true),
      pushId: dv.getInt32(p + 8, true),
      uniqueId: dv.getInt32(p + 12, true),
      tableHash: dv.getUint32(p + 16, true),
      recordId: dv.getInt32(p + 20, true),
      state: bytes[p + 28],
    };
    const size = dv.getInt32(p + 24, true);
    p += 32;
    entries.push({ ...e, data: bytes.subarray(p, p + size) });
    p += size;
  }
  return { version, build, entries };
}

/** Decode a hotfix row with the table's DBD definition (non-inline ID comes from the entry). */
export function decodeRow(fields: DefField[], entry: HotfixEntry): Row {
  const dv = new DataView(entry.data.buffer, entry.data.byteOffset, entry.data.byteLength);
  const dec = new TextDecoder();
  const out: Row = { ID: String(entry.recordId) };
  let p = 0;
  const readOne = (f: DefField): string => {
    if (f.type === 'string' || f.type === 'locstring') {
      let end = p;
      while (end < entry.data.length && entry.data[end] !== 0) end++;
      const s = dec.decode(entry.data.subarray(p, end));
      p = end + 1;
      return s;
    }
    if (f.type === 'float') {
      const v = dv.getFloat32(p, true);
      p += 4;
      return String(Math.fround(v) === v ? +v.toPrecision(7) : v);
    }
    let v: number | bigint;
    switch (f.size) {
      case 8: v = f.signed ? dv.getInt8(p) : dv.getUint8(p); break;
      case 16: v = f.signed ? dv.getInt16(p, true) : dv.getUint16(p, true); break;
      case 64: v = f.signed ? dv.getBigInt64(p, true) : dv.getBigUint64(p, true); break;
      default: v = f.signed ? dv.getInt32(p, true) : dv.getUint32(p, true);
    }
    p += f.size / 8;
    return String(v);
  };
  for (const f of fields) {
    if (f.isId && !f.isInline) continue;
    const base = f.type === 'locstring' && !f.name.endsWith('_lang') ? `${f.name}_lang` : f.name;
    if (f.arrayLength) for (let k = 0; k < f.arrayLength; k++) out[`${base}_${k}`] = readOne(f);
    else out[base] = readOne(f);
  }
  if (p !== entry.data.length) {
    throw new Error(`decode ${entry.recordId}: consumed ${p} of ${entry.data.length} bytes`);
  }
  return out;
}

export interface TableHotfix {
  pushId: number;
  uniqueId: number;
  recordId: number;
  state: number;
  row: Row | null;
}

/** All hotfix entries for one table, ordered by push, decoded where valid. */
export async function tableHotfixes(cache: DbCache, table: string, build: string): Promise<TableHotfix[]> {
  await loadTableHashes();
  const h = tableHash(table);
  const own = cache.entries.filter((e) => e.tableHash === h);
  if (!own.length) return [];
  const def = defForBuild(await loadDbd(table), build);
  return own
    .sort((a, b) => a.pushId - b.pushId)
    .map((e) => ({
      pushId: e.pushId,
      uniqueId: e.uniqueId,
      recordId: e.recordId,
      state: e.state,
      row: e.state === RecordState.Valid && e.data.length > 0 ? decodeRow(def.fields, e) : null,
    }));
}

/** Apply hotfixes the way DBCD's DefaultProcessor does. */
export function applyHotfixes(base: Map<number, Row>, fixes: TableHotfix[]): Map<number, Row> {
  const out = new Map(base);
  for (const f of fixes) {
    if (f.row) out.set(f.recordId, f.row);
    else if (f.state !== RecordState.NotPublic) out.delete(f.recordId);
  }
  return out;
}
