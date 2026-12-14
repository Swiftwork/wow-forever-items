import { Title } from '@solidjs/meta';
import { useSearchParams, type RouteDefinition } from '@solidjs/router';
import { For, Show, createMemo, createSignal } from 'solid-js';
import FilterPanel from '../components/FilterPanel';
import ItemTooltip from '../components/ItemTooltip';
import Results from '../components/Results';
import { GROUPS, SORTS, groupItems, matches, normGroup, parseFilters, toParams, type Filters, type GroupKey } from '../lib/filters';
import { fmtDate } from '../lib/format';
import { getItems } from '../lib/items';
import type { ItemSummary } from '../lib/types';

export const route = {
  preload: () => void getItems(),
} satisfies RouteDefinition;

export default function Browser() {
  const catalog = createMemo(() => getItems());
  const [search, setSearch] = useSearchParams();
  const filters = createMemo<Filters>(() => {
    const f = parseFilters(search as Record<string, string>);
    return { ...f, g1: normGroup(f.g1), g2: normGroup(f.g2) };
  });
  const filtered = createMemo(() => catalog().items.filter((i) => matches(i, filters())));
  const groups = createMemo(() => groupItems(filtered(), filters(), catalog().facets));

  const change = (patch: Partial<Filters>) => {
    setSearch(toParams(patch), { replace: Object.keys(patch).length === 1 && 'q' in patch });
  };
  const sortBy = (sort: string) => {
    const f = filters();
    if (f.sort === sort) change({ dir: f.dir === 'asc' ? 'desc' : 'asc' });
    else change({ sort, dir: sort === 'name' || sort === 'slot' || sort === 'source' ? 'asc' : 'desc' });
  };

  const [hover, setHover] = createSignal<{ item: ItemSummary; x: number; y: number } | null>(null);
  const onHover = (item: ItemSummary | null, e?: MouseEvent) => setHover(item && e ? { item, x: e.clientX, y: e.clientY } : null);
  const tipStyle = () => {
    const h = hover();
    if (!h) return {};
    const right = h.x > window.innerWidth - 380;
    const bottom = h.y > window.innerHeight - 320;
    return {
      left: right ? 'auto' : `${h.x + 18}px`,
      right: right ? `${window.innerWidth - h.x + 18}px` : 'auto',
      top: bottom ? 'auto' : `${h.y + 12}px`,
      bottom: bottom ? `${window.innerHeight - h.y + 12}px` : 'auto',
    };
  };

  const sortOptions = () => [
    ...SORTS,
    ...catalog()
      .facets.stats.filter((d) => catalog().items.some((i) => d.key in i.stats))
      .map((d) => ({ key: `stat:${d.key}`, label: `Stat: ${d.label}` })),
  ];
  const meta = () => catalog().facets.meta;

  return (
    <main class="browser">
      <Title>WoW Forever Raid Items</Title>
      <header class="page-head">
        <div>
          <h1>WoW Forever Raid Items</h1>
          <p class="sub">
            Hyjal Summit, Barrow Deeps and Onyxia's Lair. Every item from the game client, including ones whose stats are still
            hidden, with their full hotfix history.
          </p>
        </div>
        <div class="meta">
          <div>
            Client build <b>{meta().forever_build}</b>
          </div>
          <div>Hotfixes as of {fmtDate(meta().hotfix_snapshot)}</div>
          <div>Data built {fmtDate(meta().built_at)}</div>
        </div>
      </header>

      <div class="layout">
        <FilterPanel items={catalog().items} facets={catalog().facets} filters={filters()} onChange={change} />

        <section class="main">
          <div class="toolbar">
            <span class="result-count">
              <b>{filtered().length}</b> of {catalog().items.length} items
            </span>
            <label>
              Group by
              <select value={filters().g1} onChange={(e) => {
                  const g1 = e.currentTarget.value as GroupKey;
                  // "then" is hidden under None and cannot repeat the first level: clear it in both cases.
                  const g2 = !g1 || g1 === filters().g2 ? '' : filters().g2;
                  change({ g1, g2 });
                }}
              >
                <For each={GROUPS}>{(g) => <option value={g.key}>{g.label}</option>}</For>
              </select>
            </label>
            <Show when={filters().g1}>
              <label>
                then
                <select value={filters().g2} onChange={(e) => change({ g2: e.currentTarget.value as GroupKey })}>
                  <For each={GROUPS.filter((g) => g.key !== filters().g1)}>{(g) => <option value={g.key}>{g.label}</option>}</For>
                </select>
              </label>
            </Show>
            <label>
              Sort
              <select value={filters().sort} onChange={(e) => sortBy(e.currentTarget.value)}>
                <For each={sortOptions()}>{(s) => <option value={s.key}>{s.label}</option>}</For>
              </select>
            </label>
            <button
              type="button"
              class="icon-btn"
              title="Reverse sort order"
              onClick={() => change({ dir: filters().dir === 'asc' ? 'desc' : 'asc' })}
            >
              {filters().dir === 'asc' ? '▲ asc' : '▼ desc'}
            </button>
            <div class="seg view-toggle">
              <button type="button" class={{ on: filters().view === 'table' }} onClick={() => change({ view: 'table' })}>
                Table
              </button>
              <button type="button" class={{ on: filters().view === 'cards' }} onClick={() => change({ view: 'cards' })}>
                Cards
              </button>
            </div>
          </div>

          <Results groups={groups()} facets={catalog().facets} filters={filters()} onSort={sortBy} onHover={onHover} />
        </section>
      </div>

      <Show when={hover()}>
        {(h) => (
          <div class="hover-tip" style={tipStyle()}>
            <ItemTooltip item={h().item} defs={catalog().facets.stats} />
          </div>
        )}
      </Show>
    </main>
  );
}
