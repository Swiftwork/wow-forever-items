// Web step: scrape every source into data/web/claims.json and print a per-site summary.
import fs from 'node:fs/promises';
import path from 'node:path';
import { WEB_CACHE } from '../datamine/lib/paths.ts';
import { scrapeCoachcarry } from './sources/coachcarry.ts';
import type { Claim } from './sources/common.ts';
import { scrapeMethod } from './sources/method.ts';
import { scrapeRankedboost } from './sources/rankedboost.ts';
import { scrapeTimesaver } from './sources/timesaver.ts';
import { scrapeWarcraftmaps } from './sources/warcraftmaps.ts';

export const SCRAPERS: Record<string, () => Promise<Claim[]>> = {
  method: scrapeMethod,
  warcraftmaps: scrapeWarcraftmaps,
  timesaver: scrapeTimesaver,
  rankedboost: scrapeRankedboost,
  coachcarry: scrapeCoachcarry,
};

export async function scrapeAll(): Promise<Claim[]> {
  const all: Claim[] = [];
  for (const [site, fn] of Object.entries(SCRAPERS)) {
    try {
      const claims = await fn();
      all.push(...claims);
      const by = (k: (c: Claim) => string) => {
        const m = new Map<string, number>();
        for (const c of claims) m.set(k(c), (m.get(k(c)) ?? 0) + 1);
        return [...m].map(([a, n]) => `${a}:${n}`).join(' ');
      };
      const noBoss = claims.filter((c) => c.kind === 'boss' && !c.boss).length;
      console.log(`${site.padEnd(13)} ${String(claims.length).padStart(4)} | ${by((c) => c.raid ?? '-')} | ${by((c) => c.kind)} | boss-unresolved:${noBoss}`);
    } catch (e) {
      console.warn(`${site}: FAILED ${(e as Error).message}`);
    }
  }
  await fs.mkdir(WEB_CACHE, { recursive: true });
  await fs.writeFile(path.join(WEB_CACHE, 'claims.json'), JSON.stringify(all, null, 1));
  return all;
}

if (import.meta.url === `file://${process.argv[1]?.replaceAll('\\', '/').replace(/^([A-Z]):/, '/$1:')}` || process.argv[1]?.endsWith('scrape.ts')) {
  await scrapeAll();
}
