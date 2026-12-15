import fs from 'node:fs/promises';
import path from 'node:path';
import { get } from '../../datamine/lib/net.ts';
import { WEB_CACHE } from '../../datamine/lib/paths.ts';

export type RaidKey = 'hyjal' | 'barrow' | 'onyxia';
export type SourceKind = 'boss' | 'trash' | 'token' | 'tier' | 'quest' | 'unsourced';

/** One site's statement about one item. */
export interface Claim {
  site: string;
  url: string;
  itemId: number | null;
  name: string;
  raid: RaidKey | null;
  boss: string | null; // canonical boss key (see bosses.ts) or null
  kind: SourceKind;
  /** site-specific status words, normalised: confirmed | client | datamined | classic | hidden | revealed */
  status: string[];
  ilvl?: number;
  note?: string;
  tooltip?: string[];
}

export const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * GET with an on-disk cache (data/web/<site>/<key>), refreshed after maxAgeHours.
 * maxAgeHours = Infinity means cache only: a missing entry throws instead of fetching.
 */
export async function cachedGet(site: string, key: string, url: string, maxAgeHours = 12): Promise<string> {
  const file = path.join(WEB_CACHE, site, key.replace(/[^a-z0-9._-]+/gi, '_'));
  const st = await fs.stat(file).catch(() => null);
  if (st && Date.now() - st.mtimeMs < maxAgeHours * 3600_000) return fs.readFile(file, 'utf8');
  if (maxAgeHours === Infinity) throw new Error(`${url}: not cached (offline)`);
  for (let attempt = 0; ; attempt++) {
    const res = await get(url, { 'user-agent': UA, accept: 'text/html,application/json' });
    if (res.ok) {
      const text = await res.text();
      await fs.mkdir(path.dirname(file), { recursive: true });
      await fs.writeFile(file, text);
      await sleep(400);
      return text;
    }
    if (st) return fs.readFile(file, 'utf8'); // stale beats nothing
    if (attempt >= 3 || res.status === 404) throw new Error(`${url}: HTTP ${res.status}`);
    await sleep(2000 * 2 ** attempt);
  }
}

const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
export function decodeEntities(s: string): string {
  return s.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === '#') return String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1)));
    return ENT[e.toLowerCase()] ?? m;
  });
}

export const stripTags = (s: string) => decodeEntities(s.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '')).trim();

export const slug = (s: string) =>
  decodeEntities(s)
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

export function raidFromText(s: string): RaidKey | null {
  const t = s.toLowerCase();
  if (t.includes('hyjal')) return 'hyjal';
  if (t.includes('barrow')) return 'barrow';
  if (t.includes('onyxia')) return 'onyxia';
  return null;
}
