// coachcarry.com: one blog post per raid; h2/h3 section per boss (or trash / tokens / legendary),
// item rows link Wowhead Forever item IDs.
import { findBoss } from '../bosses.ts';
import { cachedGet, stripTags, type Claim, type RaidKey } from './common.ts';

const PAGES: [RaidKey, string][] = [
  ['hyjal', 'https://coachcarry.com/blog/wow-forever-hyjal-summit-loot'],
  ['barrow', 'https://coachcarry.com/blog/wow-forever-barrow-deeps-loot'],
  ['onyxia', 'https://coachcarry.com/blog/wow-forever-onyxia-lair-loot'],
];

export async function scrapeCoachcarry(): Promise<Claim[]> {
  const claims: Claim[] = [];
  for (const [raid, url] of PAGES) {
    const html = await cachedGet('coachcarry', `${raid}.html`, url);
    let heading = '';
    const seen = new Set<number>();
    const re = /<h[23][^>]*>([\s\S]*?)<\/h[23]>|<a href="https:\/\/www\.wowhead\.com\/forever\/item=(\d+)[^"]*"[^>]*>([^<]*)<\/a>(?:<div[^>]*>([^<]*)<\/div>)?/g;
    for (const m of html.matchAll(re)) {
      if (m[1] !== undefined) {
        heading = stripTags(m[1]);
        continue;
      }
      const id = Number(m[2]);
      if (seen.has(id) || /question|related|sources|guide/i.test(heading)) continue;
      seen.add(id);
      const isTrash = /trash/i.test(heading);
      const isToken = /token|tier 1|sentinel/i.test(heading);
      const isQuest = /quest/i.test(heading) && raid === 'onyxia';
      const boss = raid === 'onyxia' ? findBoss('Onyxia') : isTrash || isToken ? null : findBoss(heading, raid);
      claims.push({
        site: 'coachcarry',
        url,
        itemId: id,
        name: stripTags(m[3]),
        raid,
        boss: boss?.key ?? null,
        kind: isToken ? 'token' : isTrash ? 'trash' : isQuest ? 'quest' : 'boss',
        status: [],
        note: [m[4] ? stripTags(m[4]) : '', /legendary/i.test(heading) ? 'Legendary' : ''].filter(Boolean).join(' · ') || undefined,
      });
    }
  }
  return claims;
}
