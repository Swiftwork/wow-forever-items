// Wowhead Forever tooltip JSON (nether.wowhead.com/forever/tooltip/item/<id>): the client's own
// tooltip as Wowhead renders it. Used for icon names, stat-ID labels and as a check on our math.
import { cachedGet, decodeEntities, stripTags } from './common.ts';

export interface WowheadTooltip {
  id: number;
  name: string;
  quality: number;
  icon: string;
  ilvl: number | null;
  /** <!--statN-->+X Label and <!--rtgN-->X inside effect text */
  stats: { id: number; value: number; text: string }[];
  effects: { trigger: string; text: string; spellId: number | null }[];
  setName: string | null;
  lines: string[];
  missing: boolean;
}

export async function wowheadTooltip(id: number, maxAgeHours = 24): Promise<WowheadTooltip> {
  let json: { name?: string; quality?: number; icon?: string; tooltip?: string; error?: string };
  try {
    json = JSON.parse(await cachedGet('wowhead', `item-${id}.json`, `https://nether.wowhead.com/forever/tooltip/item/${id}`, maxAgeHours));
  } catch {
    json = { error: 'fetch failed' };
  }
  const html = json.tooltip ?? '';
  const stats: WowheadTooltip['stats'] = [];
  for (const m of html.matchAll(/<!--stat(\d+)-->([^<]*)/g)) {
    const v = /([+-]?\d+(?:\.\d+)?)/.exec(m[2]);
    stats.push({ id: Number(m[1]), value: v ? Number(v[1]) : 0, text: decodeEntities(m[2]).trim() });
  }
  const effects: WowheadTooltip['effects'] = [];
  // green lines: either plain spans (rating-style equips) or useText spans with a spell link
  for (const m of html.matchAll(/<span(?: id="useText\d+")? class="q2">([\s\S]*?)<\/span>(?=<br>|<\/td>|<!--)/g)) {
    const raw = m[1];
    const text = stripTags(raw).replace(/\s+/g, ' ');
    const trig = /^(Equip|Use|Chance on hit|Set)\s*:/i.exec(text);
    const rtg = [...raw.matchAll(/<!--rtg(\d+)-->(\d+(?:\.\d+)?)/g)];
    for (const r of rtg) stats.push({ id: Number(r[1]), value: Number(r[2]), text });
    effects.push({
      trigger: trig ? trig[1].replace(/^./, (c) => c.toUpperCase()) : rtg.length ? 'Equip' : 'Other',
      text,
      spellId: Number(/spell=(\d+)/.exec(raw)?.[1]) || null,
    });
  }
  const setName = /<a href="\/forever\/item-set=[^"]*"[^>]*>([^<]*)<\/a>/.exec(html)?.[1] ?? null;
  return {
    id,
    name: json.name ?? '',
    quality: json.quality ?? -1,
    icon: json.icon ?? '',
    ilvl: Number(/<!--ilvl-->(\d+)/.exec(html)?.[1]) || null,
    stats,
    effects: effects.filter((e) => !/^Set\b/i.test(e.trigger) && e.text),
    setName: setName ? decodeEntities(setName) : null,
    lines: stripTags(html.replace(/<\/(tr|table|div)>/g, '\n')).split('\n').map((s) => s.trim()).filter(Boolean),
    missing: !json.name,
  };
}
