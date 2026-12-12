// rankedboost.com: one <tr> per item with data-wfi-item (item ID), data-wfi-f-src="boss-<slug>",
// and "was X now Y" cells comparing Classic with Forever.
import { findBoss } from '../bosses.ts';
import { cachedGet, decodeEntities, stripTags, type Claim } from './common.ts';

const URL = 'https://rankedboost.com/world-of-warcraft/forever/raids/loot/';

export async function scrapeRankedboost(): Promise<Claim[]> {
  const html = await cachedGet('rankedboost', 'raids-loot.html', URL);
  const claims: Claim[] = [];
  const seen = new Set<string>();
  for (const m of html.matchAll(/<tr class="wfi-lt__r"([^>]*)>([\s\S]*?)<\/tr>/g)) {
    const attrs = m[1];
    const body = m[2];
    const id = Number(/data-wfi-item="(\d+)"/.exec(body)?.[1] ?? /data-wfi-ico="(\d+)"/.exec(body)?.[1]);
    const src = /data-wfi-f-src="([^"]*)"/.exec(attrs)?.[1] ?? '';
    const name = decodeEntities(/data-sk-n="([^"]*)"/.exec(attrs)?.[1] ?? '');
    const key = `${id}|${src}`;
    if (!id || seen.has(key)) continue;
    seen.add(key);
    const boss = src.startsWith('boss-') ? findBoss(src.slice(5)) : null;
    const trash = /trash/.test(src);
    const changes = [...body.matchAll(/<td class="wfi-lt__([a-z]+)"[^>]*>((?:(?!<\/td>)[\s\S])*wfi-was(?:(?!<\/td>)[\s\S])*)<\/td>/g)].map((c) =>
      stripTags(c[2]).replace(/\s+/g, ' '),
    );
    const realName = stripTags(/data-wfi-item="\d+"[^>]*>([^<]*)</.exec(body)?.[1] ?? name);
    claims.push({
      site: 'rankedboost',
      url: URL,
      itemId: id,
      name: realName,
      raid: boss?.raid ?? null,
      boss: boss?.key ?? null,
      kind: /token/i.test(body) && /tier/i.test(body) ? 'token' : trash ? 'trash' : boss ? 'boss' : 'unsourced',
      status: /confirmed/i.test(attrs) ? ['confirmed'] : [],
      ilvl: Number(/data-sk-il="(\d+)"/.exec(attrs)?.[1]) || undefined,
      note: changes.length ? `Classic → Forever: ${changes.join('; ')}` : undefined,
    });
  }
  return claims;
}
