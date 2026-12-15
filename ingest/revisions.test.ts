import { describe, expect, it } from 'vitest';
import type { WagoHotfix } from '../datamine/lib/wago-hotfixes.ts';
import { wagoPushes } from './revisions.ts';

const e = (push_id: number, build: number, created_at: string, locale: string, data: unknown[] | null): WagoHotfix => ({
  id: 0, record_id: 1, region_id: 1, table_name: 'ItemSparse', push_id, build, created_at, locale, data, status: data ? 1 : 3,
});

describe('wagoPushes', () => {
  const out = wagoPushes(
    [
      e(10, 70938, '2026-11-16 20:13:16', 'enUS', null), // hidden at first
      e(10, 71346, '2026-12-10 03:21:17', 'esMX', ['viejo']),
      e(10, 71346, '2026-12-10 05:00:00', 'enUS', ['old']),
      e(10, 71427, '2026-12-14 19:24:14', 'enUS', ['new']), // re-sent with other values
    ],
    'ItemSparse',
  );

  it('dates data by when it was first seen, not by the hidden push', () => {
    expect(out[0]).toMatchObject({ build: 71346, created_at: '2026-12-10 03:21:17', data: ['old'] });
  });

  it('keeps a re-send to a later build as its own event', () => {
    expect(out.map((x) => [x.build, x.data])).toEqual([[71346, ['old']], [71427, ['new']]]);
  });
});
