import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { daysAgo } from '../lib/format';
import type { StatDef } from '../lib/types';
import { recentChanges } from './catalog';

const defs: StatDef[] = [{ key: 'defense', id: 12, label: 'Defense', short: 'Def', group: 'defensive', unit: null }];

function db(rows: [id: number, seq: number, at: string, state: boolean, changes: string[]][]) {
  const d = new DatabaseSync(':memory:');
  d.exec('CREATE TABLE item_revisions (item_id INTEGER, seq INTEGER, observed_at TEXT, state_json TEXT, changes_json TEXT)');
  const ins = d.prepare('INSERT INTO item_revisions VALUES (?, ?, ?, ?, ?)');
  for (const [id, seq, at, state, changes] of rows) {
    ins.run(id, seq, at, state ? '{}' : null, JSON.stringify(changes.map((field) => ({ field, from: 1, to: 2 }))));
  }
  return d;
}

describe('recentChanges', () => {
  const asOf = '2026-12-14T07:00:00Z';
  const r = recentChanges(
    db([
      [1, 0, '2026-10-13T21:18:10', true, []], // old item, changed 2 days before asOf
      [1, 1, '2026-12-12T09:00:00', true, ['stat.defense', 'ilvl']],
      [2, 0, '2026-10-13T21:18:10', false, []], // stats revealed 3 days before
      [2, 1, '2026-12-11T07:20:17', true, []],
      [3, 0, '2026-10-13T21:18:10', true, []], // changed long ago, then re-seen unchanged recently
      [3, 1, '2026-11-01T00:00:00', true, ['stat.defense']],
      [3, 2, '2026-12-13T00:00:00', true, []],
      [4, 0, '2026-12-13T21:11:43', false, []], // new item, still hidden
      [5, 0, '2026-12-01T00:00:00', true, []], // added 13 days before: not recent
      [6, 0, '2026-12-08T07:00:00', true, []], // 6 days before: just outside the window
    ]),
    asOf,
    defs,
  );

  it('labels value changes, reveals and new items', () => {
    expect(r.get(1)).toMatchObject({ kind: 'changed', text: 'Changed: Defense, Item level' });
    expect(r.get(2)).toMatchObject({ kind: 'revealed', text: 'Stats revealed' });
    expect(r.get(4)).toMatchObject({ kind: 'added', text: 'New in the client (stats hidden)' });
  });

  it('ignores unchanged re-sends and anything older than 5 days', () => {
    expect(r.has(3)).toBe(false);
    expect(r.has(5)).toBe(false);
    expect(r.has(6)).toBe(false);
  });

  it('formats days ago', () => {
    const now = Date.parse(asOf);
    expect(daysAgo('2026-12-14T01:00:00', now)).toBe('today');
    expect(daysAgo('2026-12-13T01:00:00', now)).toBe('yesterday');
    expect(daysAgo('2026-12-11T07:20:17', now)).toBe('3 days ago');
  });
});
