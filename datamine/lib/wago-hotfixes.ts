// wago.tools hotfix log: every hotfix entry wago has collected for the wowf product, searched per
// record. search_text is "<locale> <push> <record> <build> <table>", so "<id> 7" finds the record
// in every 7xxxx build (and "<id> 6" the 6xxxx ones); results are filtered to the exact record.
import fs from 'node:fs/promises';
import path from 'node:path';
import { get } from './net.ts';
import { DATA } from './paths.ts';

export interface WagoHotfix {
  id: number; // wago row id
  push_id: number;
  record_id: number;
  status: number;
  build: number;
  table_name: string;
  data: unknown[] | null;
  created_at: string;
  region_id: number;
  locale: string;
}

const DIR = path.join(DATA, 'wago-hotfixes');
const TABLES = new Set(['ItemSparse', 'Item', 'ItemSearchName']);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function page(search: string, n: number) {
  const url = `https://wago.tools/hotfixes?product=wowf&search=${encodeURIComponent(search)}&page=${n}`;
  for (let attempt = 0; ; attempt++) {
    const res = await get(url, { 'user-agent': 'wow-forever-raid-items datamine (personal project)' });
    if (res.ok) {
      const html = await res.text();
      const m = /data-page="([^"]+)"/.exec(html);
      if (!m) throw new Error('wago hotfixes: no page data');
      const json = JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&#039;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>'));
      return json.props.hotfixes as { data: WagoHotfix[]; last_page: number };
    }
    if (attempt >= 4) throw new Error(`wago hotfixes ${search}: HTTP ${res.status}`);
    await sleep(3000 * 2 ** attempt);
  }
}

/**
 * All item-table hotfix entries for one item ID, cached in data/wago-hotfixes/<id>.json.
 * Pages come newest first, so a refresh stops at the first entry it already has.
 */
export async function itemHotfixHistory(itemId: number, { refresh = true, maxPages = 60 } = {}): Promise<WagoHotfix[]> {
  const file = path.join(DIR, `${itemId}.json`);
  const cached: WagoHotfix[] = JSON.parse(await fs.readFile(file, 'utf8').catch(() => '[]'));
  if (cached.length && !refresh) return cached;
  const known = new Set(cached.map((h) => h.id));
  const fresh: WagoHotfix[] = [];
  for (const prefix of ['7', '6']) {
    for (let n = 1; n <= maxPages; n++) {
      const p = await page(`${itemId} ${prefix}`, n);
      await sleep(350);
      let hitKnown = false;
      for (const h of p.data) {
        if (known.has(h.id)) hitKnown = true;
        else if (h.record_id === itemId && TABLES.has(h.table_name)) fresh.push(h);
      }
      if (hitKnown || n >= p.last_page) break;
    }
  }
  const all = [...cached, ...fresh].sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id - b.id);
  await fs.mkdir(DIR, { recursive: true });
  await fs.writeFile(file, JSON.stringify(all));
  return all;
}
