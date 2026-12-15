// DB2 table hashes, from the WoWDBDefs manifest (cached).
import fs from 'node:fs/promises';
import path from 'node:path';
import { get } from './net.ts';
import { DBD_CACHE } from './paths.ts';

let manifest: Map<string, number> | undefined;
let reverse: Map<number, string> | undefined;

export async function loadTableHashes(): Promise<void> {
  if (manifest) return;
  const file = path.join(DBD_CACHE, 'manifest.json');
  let text = await fs.readFile(file, 'utf8').catch(() => undefined);
  if (!text) {
    const res = await get('https://raw.githubusercontent.com/wowdev/WoWDBDefs/master/manifest.json');
    if (!res.ok) throw new Error(`manifest: HTTP ${res.status}`);
    text = await res.text();
    await fs.mkdir(DBD_CACHE, { recursive: true });
    await fs.writeFile(file, text);
  }
  const list = JSON.parse(text) as { tableName: string; tableHash: string }[];
  manifest = new Map(list.map((t) => [t.tableName, parseInt(t.tableHash, 16) >>> 0]));
  reverse = new Map([...manifest].map(([k, v]) => [v, k]));
}

export function tableHash(table: string): number {
  const h = manifest?.get(table);
  if (h === undefined) throw new Error(`no table hash for ${table} (call loadTableHashes first)`);
  return h;
}

export function tableName(hash: number): string | undefined {
  return reverse?.get(hash);
}
