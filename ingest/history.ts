// Pull wago.tools' hotfix log for every raid item (slow; cached + incremental).
//   node ingest/history.ts [--cached]   (default: fetch new entries for every item; --cached: only items never fetched)
import { itemHotfixHistory } from '../datamine/lib/wago-hotfixes.ts';
import { loadCurrent } from './current.ts';
import { computeUniverse, loadClaims } from './universe.ts';

const refresh = !process.argv.includes('--cached');
const cur = await loadCurrent();
const uni = computeUniverse(await loadClaims(), cur.t.ItemSparse, cur.t.ItemSearchName, cur.t.Item);
const ids = [...uni.ids].sort((a, b) => b - a); // new IDs first: cheap, few false positives
console.log(`history for ${ids.length} items (claimed ${uni.claimed.size}, quest ${uni.questRewards.size}, unsourced ${uni.unsourced.size})`);
let n = 0;
for (const id of ids) {
  try {
    const h = await itemHotfixHistory(id, { refresh });
    n++;
    if (n % 25 === 0 || h.length > 50) console.log(`${n}/${ids.length} ${id}: ${h.length} entries`);
  } catch (e) {
    console.warn(`${id}: ${(e as Error).message}`);
  }
}
console.log('done');
