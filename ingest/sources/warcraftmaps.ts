// warcraftmaps.com: per-raid "bosser" sections; per-boss <details>; items as <li> with drop/stats flags
// and a tooltip taken from the Forever client.
import { findBoss } from '../bosses.ts';
import { cachedGet, raidFromText, stripTags, type Claim, type RaidKey } from './common.ts';

const URL = 'https://warcraftmaps.com/raids/loot';
const DROP: Record<string, string> = { client: 'client', classic: 'classic', wowhead: 'datamined', confirmed: 'confirmed' };

export async function scrapeWarcraftmaps(): Promise<Claim[]> {
  const html = await cachedGet('warcraftmaps', 'raids-loot.html', URL);
  const claims: Claim[] = [];
  // walk sections in document order
  const re =
    /id="([a-z-]+)-bosser"|<details class="raidloot_boss" id="loot-([^"]+)"><summary><h3>(?:<a[^>]*>)?([^<]*)|<li class="raidloot_vare"([^>]*)id="loot-(\d+)">([\s\S]*?)<\/li>/g;
  let raid: RaidKey | null = null;
  let heading = '';
  for (const m of html.matchAll(re)) {
    if (m[1]) {
      raid = raidFromText(m[1]);
      continue;
    }
    if (m[2]) {
      heading = stripTags(m[3] || m[2]);
      continue;
    }
    if (!raid) continue;
    const attrs = m[4];
    const body = m[6];
    const flags = [...body.matchAll(/data-s="([^"]+)"/g)].map((x) => x[1]);
    const drop = /data-drop="([^"]+)"/.exec(attrs)?.[1] ?? '';
    const status = new Set<string>(flags.map((f) => DROP[f] ?? f));
    if (DROP[drop]) status.add(DROP[drop]);
    const tooltip = [...body.matchAll(/<div class="tt-row">([\s\S]*?)<\/div>/g)].map((x) => stripTags(x[1].replace(/<\/span><span/g, '</span>\t<span')));
    const meta = stripTags(/raidloot_vareMeta">([^<]*)/.exec(body)?.[1] ?? '');
    const trash = /trash/i.test(heading);
    // Onyxia's Lair has no per-boss <details>, so it carries no heading of its own
    const boss = trash ? null : raid === 'onyxia' ? findBoss('Onyxia') : findBoss(heading, raid);
    const isQuest = /^Quest\b/.test(meta);
    claims.push({
      site: 'warcraftmaps',
      url: URL,
      itemId: Number(m[5]),
      name: stripTags(/raidloot_vareNavn[^>]*>([^<]*)/.exec(body)?.[1] ?? ''),
      raid,
      boss: boss?.key ?? null,
      kind: /token/i.test(meta + body.slice(0, 400)) ? 'token' : trash ? 'trash' : isQuest ? 'quest' : 'boss',
      status: [...status],
      ilvl: Number(/ilvl (\d+)/.exec(meta)?.[1]) || undefined,
      note: meta,
      tooltip,
    });
  }
  return claims;
}
