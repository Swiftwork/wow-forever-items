// Canonical raid + boss list. Keys are slugs of the names the web sources use; the
// DungeonEncounter IDs come from the client's hotfixed DungeonEncounter rows (matched by
// name, or by elimination where the client name differs from the public one).
import type { RaidKey } from './sources/common.ts';
import { slug } from './sources/common.ts';

export interface Raid {
  key: RaidKey;
  name: string;
  mapId: number;
  order: number;
}

export interface Boss {
  key: string;
  raid: RaidKey;
  name: string;
  order: number;
  encounterId: number | null;
  aliases: string[];
}

export const RAIDS: Raid[] = [
  { key: 'hyjal', name: 'Hyjal Summit', mapId: 2981, order: 1 },
  { key: 'barrow', name: 'The Barrow Deeps', mapId: 3052, order: 2 },
  { key: 'onyxia', name: "Onyxia's Lair", mapId: 249, order: 3 },
];

const b = (raid: RaidKey, order: number, name: string, encounterId: number | null, aliases: string[] = []): Boss => ({
  key: slug(name),
  raid,
  name,
  order,
  encounterId,
  aliases: aliases.map(slug),
});

export const BOSSES: Boss[] = [
  b('hyjal', 1, 'Bandalar', 3337, ['Bandalar, Summit Guardian']),
  b('hyjal', 2, 'Ancient of Decay', 3344),
  b('hyjal', 3, 'Time-Lost Battalion', 3339),
  b('hyjal', 4, 'Sylvestris Dusksong', 3340, ['Sylvestris and Stormwraith', 'Sylvestris']),
  b('hyjal', 5, 'Old Gloomlurker', 3338),
  b('hyjal', 6, 'Gharalis the Abyssal', 3345, ['Gharalis']),
  b('hyjal', 7, 'Kathris the Haunted', 3346, ['Kathris']),
  b('hyjal', 8, 'Anara Chillwind', 3341, ['Priestess of the Eclipse']),
  b('hyjal', 9, 'Elder Minderel', 3342, ["The Restoration of Ala'ro"]),
  b('hyjal', 10, 'Tracker Stillwind', 3343),
  b('hyjal', 11, 'Council of Thorns', 3347),
  b('hyjal', 12, 'Nythus the Dreambound', 3348, ['Nythus']),
  b('hyjal', 13, 'The Wild King', 3349, ['Wild King']),
  b('barrow', 1, 'Chillhowl', 3491),
  b('barrow', 2, 'Elder Tangleclaw', 3486),
  b('barrow', 3, 'Khalith the Dreadspinner', null, ['Khalith']),
  b('barrow', 4, 'Well of Sorrow', null),
  b('barrow', 5, 'Amethrax', 3484),
  b('barrow', 6, "Del'lynar Songwood", null),
  b('barrow', 7, 'Ravus and Darlissa', null),
  b('barrow', 8, 'Sonya Darkhallow', 3490),
  b('barrow', 9, 'Umbrinoth', 3488, ['Umbranor']),
  b('onyxia', 1, 'Onyxia', 1084),
];

const byAlias = new Map<string, Boss>();
for (const boss of BOSSES) for (const a of [boss.key, ...boss.aliases]) byAlias.set(a, boss);

/** Resolve free text (a heading, a slug, a name) to a boss: exact alias first, then containment. */
export function findBoss(text: string, raid?: RaidKey | null): Boss | null {
  const s = slug(text);
  const exact = byAlias.get(s);
  if (exact && (!raid || exact.raid === raid)) return exact;
  let best: Boss | null = null;
  for (const [alias, boss] of byAlias) {
    if (raid && boss.raid !== raid) continue;
    if (s.includes(alias) && (!best || alias.length > best.key.length)) best = boss;
  }
  return best;
}
