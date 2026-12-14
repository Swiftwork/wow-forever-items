import { For, Show } from 'solid-js';
import type { Filters, Group } from '../lib/filters';
import { KINDS } from '../lib/filters';
import { daysAgo, fmtDate, iconUrl, orderedStats, qualityColor, slotLabel, statChip } from '../lib/format';
import type { Facets, ItemSummary } from '../lib/types';
import ItemTooltip from './ItemTooltip';

interface ResultsProps {
  groups: Group[];
  facets: Facets;
  filters: Filters;
  onSort: (sort: string) => void;
  onHover: (item: ItemSummary | null, e?: MouseEvent) => void;
}

const sourceLabel = (i: ItemSummary, facets: Facets) => {
  const raid = facets.raids.find((r) => r.key === i.raid)?.name;
  const boss = facets.bosses.find((b) => b.key === i.boss)?.name;
  return [raid, boss ?? (i.kind !== 'boss' ? KINDS[i.kind] : null)].filter(Boolean).join(' · ') || KINDS[i.kind] || '—';
};

export function ItemLink(props: { item: ItemSummary; onHover?: ResultsProps['onHover'] }) {
  return (
    <a
      class="item-link"
      href={`/item/${props.item.id}`}
      style={{ color: qualityColor(props.item.quality) }}
      onMouseEnter={(e) => props.onHover?.(props.item, e)}
      onMouseMove={(e) => props.onHover?.(props.item, e)}
      onMouseLeave={() => props.onHover?.(null)}
    >
      <img class="icon" src={iconUrl(props.item.icon, 'small')} alt="" loading="lazy" width="18" height="18" />
      {props.item.name}
    </a>
  );
}

/** Dot after an item name when its latest change is recent; hover or focus shows what changed and when. */
export function RecentDot(props: { item: ItemSummary }) {
  return (
    <Show when={props.item.recent}>
      {(r) => (
        <span
          class="recent-dot"
          tabindex="0"
          role="img"
          aria-label={`${r().text}, ${daysAgo(r().at)}`}
          data-tip={`${r().text} · ${daysAgo(r().at)}`}
        />
      )}
    </Show>
  );
}

function Badges(props: { item: ItemSummary }) {
  return (
    <span class="badges">
      <Show when={props.item.status === 'stats_hidden'}>
        <span class="badge hidden" title="Item exists in the client but its stats are not hotfixed in yet">
          hidden
        </span>
      </Show>
      <Show when={props.item.revisionCount > 0}>
        <span class="badge rev" title={`Changed ${props.item.revisionCount}× (last ${fmtDate(props.item.lastChanged)})`}>
          {props.item.revisionCount} rev
        </span>
      </Show>
      <Show when={props.item.origin !== 'new'}>
        <span class="badge classic" title={props.item.origin === 'classic' ? 'Unchanged Classic item' : 'Classic item reworked for Forever'}>
          {props.item.origin === 'classic' ? 'classic' : 'reworked'}
        </span>
      </Show>
      <Show when={!props.item.confirmed && props.item.status !== 'stats_hidden'}>
        <span class="badge unconfirmed" title="No source has confirmed this drops yet">
          unconfirmed
        </span>
      </Show>
    </span>
  );
}

function Table(props: { items: ItemSummary[] } & Omit<ResultsProps, 'groups'>) {
  const statSort = () => (props.filters.sort.startsWith('stat:') ? props.filters.sort.slice(5) : null);
  const Th = (p: { sort: string; label: string; class?: string }) => (
    <th class={[p.class, { sorted: props.filters.sort === p.sort }]} onClick={() => props.onSort(p.sort)}>
      {p.label}
      <Show when={props.filters.sort === p.sort}>{props.filters.dir === 'asc' ? ' ▲' : ' ▼'}</Show>
    </th>
  );
  return (
    <table class="items">
      <thead>
        <tr>
          <Th sort="name" label="Item" />
          <Th sort="ilvl" label="iLvl" class="num" />
          <Th sort="slot" label="Slot" />
          <Th sort="source" label="Source" />
          <Show when={statSort()}>
            <Th sort={props.filters.sort} label={props.facets.stats.find((d) => d.key === statSort())?.short ?? ''} class="num" />
          </Show>
          <th>Stats</th>
          {/* The cell shows DPS for weapons and armor otherwise, so each half of the header sorts by its own value. */}
          <th class={['num', { sorted: props.filters.sort === 'armor' || props.filters.sort === 'dps' }]}>
            <span onClick={() => props.onSort('armor')}>Armor</span>
            {' / '}
            <span onClick={() => props.onSort('dps')}>DPS</span>
            <Show when={props.filters.sort === 'armor' || props.filters.sort === 'dps'}>{props.filters.dir === 'asc' ? ' ▲' : ' ▼'}</Show>
          </th>
          <Th sort="revisions" label="Notes" />
        </tr>
      </thead>
      <tbody>
        <For each={props.items}>
          {(i) => (
            <tr>
              <td>
                <span class="item-name">
                  <ItemLink item={i} onHover={props.onHover} />
                  <RecentDot item={i} />
                </span>
              </td>
              <td class="num">{i.ilvl ?? '?'}</td>
              <td class="dim">{slotLabel(i)}</td>
              <td class="dim">{sourceLabel(i, props.facets)}</td>
              <Show when={statSort()}>
                <td class="num">{i.stats[statSort()!] ?? ''}</td>
              </Show>
              <td>
                <span class="stat-chips">
                  <For each={orderedStats(i, props.facets.stats)}>
                    {([k, v]) => (
                      <span
                        class={{ 'stat-chip': true, hl: props.filters.stats.includes(k) }}
                        data-group={props.facets.stats.find((d) => d.key === k)?.group}
                      >
                        {statChip(k, v, props.facets.stats.find((d) => d.key === k))}
                      </span>
                    )}
                  </For>
                  <Show when={i.hasUse}>
                    <span class="stat-chip effect">Use</span>
                  </Show>
                  <Show when={i.hasProc}>
                    <span class="stat-chip effect">Proc</span>
                  </Show>
                  <Show when={i.hasEquip}>
                    <span class="stat-chip effect">Equip</span>
                  </Show>
                </span>
              </td>
              <td class="num dim">{i.dps != null ? `${i.dps.toFixed(1)} dps` : i.armor || ''}</td>
              <td>
                <Badges item={i} />
              </td>
            </tr>
          )}
        </For>
      </tbody>
    </table>
  );
}

function Cards(props: { items: ItemSummary[] } & Omit<ResultsProps, 'groups'>) {
  return (
    <div class="cards">
      <For each={props.items}>
        {(i) => (
          <a class="card" href={`/item/${i.id}`}>
            <img class="card-icon" src={iconUrl(i.icon, 'large')} alt="" loading="lazy" width="40" height="40" />
            <ItemTooltip item={i} defs={props.facets.stats} compact />
            <div class="card-foot">
              <span class="dim">{sourceLabel(i, props.facets)}</span>
              <RecentDot item={i} />
              <Badges item={i} />
            </div>
          </a>
        )}
      </For>
    </div>
  );
}

function GroupView(props: { group: Group; depth: number } & Omit<ResultsProps, 'groups'>) {
  const body = () =>
    props.filters.view === 'cards' ? (
      <Cards items={props.group.items} facets={props.facets} filters={props.filters} onSort={props.onSort} onHover={props.onHover} />
    ) : (
      <Table items={props.group.items} facets={props.facets} filters={props.filters} onSort={props.onSort} onHover={props.onHover} />
    );
  return (
    <section class={`group depth-${props.depth}`}>
      <Show when={props.group.label}>
        <details open>
          <summary class={`group-head h${props.depth}`}>
            {props.group.label} <span class="count">{props.group.items.length}</span>
          </summary>
          <Show when={props.group.children.length} fallback={body()}>
            <For each={props.group.children}>
              {(c) => (
                <GroupView group={c} depth={props.depth + 1} facets={props.facets} filters={props.filters} onSort={props.onSort} onHover={props.onHover} />
              )}
            </For>
          </Show>
        </details>
      </Show>
      <Show when={!props.group.label}>{body()}</Show>
    </section>
  );
}

export default function Results(props: ResultsProps) {
  return (
    <div class="results">
      <For each={props.groups} fallback={<p class="empty-state">No items match these filters.</p>}>
        {(g) => <GroupView group={g} depth={1} facets={props.facets} filters={props.filters} onSort={props.onSort} onHover={props.onHover} />}
      </For>
    </div>
  );
}
