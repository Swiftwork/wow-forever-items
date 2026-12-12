// method.gg: one table per boss (h3) under one h2 per raid; every row links a Wowhead item ID.
import { findBoss } from '../bosses.ts';
import { cachedGet, raidFromText, stripTags, type Claim, type RaidKey } from './common.ts';

const URL = 'https://www.method.gg/wow-forever/all-wow-forever-phase-1-raid-loot-hyjal-summit-the-barrow-deeps-and-onyxias-lair';

export async function scrapeMethod(): Promise<Claim[]> {
  const html = await cachedGet('method', 'raid-loot.html', URL);
  const claims: Claim[] = [];
  const re = /<h2 id="([^"]+)"[^>]*>|<h3 id="([^"]+)"[^>]*>([^<]*)<\/h3>|<tr>\s*<td><a href="https:\/\/www\.wowhead\.com\/forever\/item=(\d+)[^"]*"[^>]*>([^<]*)<\/a><\/td>\s*<td>([^<]*)<\/td>/g;
  let raid: RaidKey | null = null;
  let heading = '';
  for (const m of html.matchAll(re)) {
    if (m[1]) {
      raid = raidFromText(m[1]);
      continue;
    }
    if (m[2]) {
      heading = stripTags(m[3]).replace(/ Loot Table$/, '');
      continue;
    }
    if (!raid) continue;
    const type = stripTags(m[6]);
    const isTrash = /trash/i.test(heading);
    const boss = isTrash ? null : findBoss(heading, raid);
    claims.push({
      site: 'method',
      url: URL,
      itemId: Number(m[4]),
      name: stripTags(m[5]),
      raid,
      boss: boss?.key ?? null,
      kind: /token/i.test(type) ? 'token' : isTrash ? 'trash' : 'boss',
      status: [],
      note: type,
    });
  }
  return claims;
}
