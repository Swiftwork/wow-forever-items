// timesaver.gg: a Next.js page whose RSC payload (self.__next_f.push) carries item JSON objects
// {id,name,quality,icon,lines,ilvl,slot,type,stats,effects,raid,boss,status,seen_logs,...}.
import { findBoss } from '../bosses.ts';
import { cachedGet, raidFromText, type Claim } from './common.ts';

const BASE = 'https://timesaver.gg/tools/wow-forever/bis/raids';
/** The index page holds the unsourced datamined epics; each raid has its own page. */
const PAGES: [string, string][] = [
  ['raids', BASE],
  ['hyjal-summit', `${BASE}/hyjal-summit`],
  ['barrow-deeps', `${BASE}/barrow-deeps`],
  ['onyxias-lair', `${BASE}/onyxias-lair`],
];

interface TsItem {
  id: number;
  name: string;
  ilvl?: number;
  slot?: string;
  type?: string;
  raid?: string | null;
  boss?: string | null;
  boss_source?: string | null;
  status?: string;
  token?: unknown;
  seen_logs?: number;
  lines?: [string, ...string[]][];
}

/** Concatenate the RSC string chunks into one text. */
function rscText(html: string): string {
  const parts: string[] = [];
  for (const m of html.matchAll(/self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g)) {
    try {
      parts.push(JSON.parse(m[1]) as string);
    } catch {
      /* skip malformed chunk */
    }
  }
  return parts.join('');
}

/** Pull every balanced {...} that starts with {"id":<n>,"name": out of the text. */
function extractItems(text: string): TsItem[] {
  const out: TsItem[] = [];
  const start = /\{"id":\d+,"name":/g;
  for (const m of text.matchAll(start)) {
    let depth = 0;
    let inStr = false;
    for (let i = m.index; i < text.length; i++) {
      const c = text[i];
      if (inStr) {
        if (c === '\\') i++;
        else if (c === '"') inStr = false;
      } else if (c === '"') inStr = true;
      else if (c === '{') depth++;
      else if (c === '}' && --depth === 0) {
        try {
          out.push(JSON.parse(text.slice(m.index, i + 1)) as TsItem);
        } catch {
          /* not an item object */
        }
        break;
      }
    }
  }
  return out;
}

export async function scrapeTimesaver(): Promise<Claim[]> {
  const seen = new Set<number>();
  const claims: Claim[] = [];
  for (const [key, URL] of PAGES) {
  const html = await cachedGet('timesaver', `${key}.html`, URL);
  const pageRaid = raidFromText(key);
  for (const it of extractItems(rscText(html))) {
    if (seen.has(it.id) || !it.name) continue;
    seen.add(it.id);
    const raid = (it.raid ? raidFromText(it.raid) : null) ?? pageRaid;
    const boss = it.boss ? findBoss(it.boss, raid) : null;
    const isTrash = /trash/i.test(it.boss ?? '');
    claims.push({
      site: 'timesaver',
      url: URL,
      itemId: it.id,
      name: it.name,
      raid: raid ?? boss?.raid ?? null,
      boss: boss?.key ?? null,
      kind: it.token ? 'token' : isTrash ? 'trash' : raid || boss ? 'boss' : 'unsourced',
      status: [it.status ?? '', (it.seen_logs ?? 0) > 0 ? 'confirmed' : ''].filter(Boolean),
      ilvl: it.ilvl,
      note: [it.slot, it.type, it.boss_source].filter(Boolean).join(' · '),
      tooltip: it.lines?.map((l) => l.slice(1).join('\t')),
    });
  }
  }
  return claims;
}
