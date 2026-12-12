import { Title } from '@solidjs/meta';
import { useParams, type RouteDefinition } from '@solidjs/router';
import { For, Show, createMemo } from 'solid-js';
import ItemTooltip from '../../components/ItemTooltip';
import { KINDS, ORIGINS } from '../../lib/filters';
import { SITE_NAMES, fieldLabel, fmtDate, fmtValue, iconUrl, qualityColor, statChip, wowheadUrl } from '../../lib/format';
import { getItem, getItems } from '../../lib/items';

export const route = {
  preload: ({ params }) => {
    void getItem(Number(params.id));
    void getItems();
  },
} satisfies RouteDefinition;

const ORIGIN_LABEL: Record<string, string> = {
  classic: 'Classic Era',
  build: 'Client build',
  hotfix: 'Hotfix push',
  local: 'Hotfix (local cache)',
};

export default function ItemPage() {
  const params = useParams();
  const detail = createMemo(() => getItem(Number(params.id)));
  const catalog = createMemo(() => getItems());
  const defs = () => catalog().facets.stats;
  const raidName = (k: string | null) => catalog().facets.raids.find((r) => r.key === k)?.name ?? k ?? '—';
  const bossName = (k: string | null) => catalog().facets.bosses.find((b) => b.key === k)?.name ?? k ?? '—';

  // Newest first. Rows with no field changes still matter: a null state is the bare record (stats hidden),
  // the first non-null state after it is the moment the stats went live.
  const timeline = createMemo(() => {
    const revs = detail()?.revisions ?? [];
    const out = revs.map((r, i) => {
      const prev = i > 0 ? revs[i - 1] : null;
      let note = '';
      let reveal: string[] | null = null;
      if (!r.state) note = 'Item record added to the client. Stats hidden.';
      else if (!r.changes.length && (!prev || !prev.state)) {
        note = i === 0 ? 'Earliest version with stats.' : 'Stats revealed.';
        const st = r.state as { ilvl?: number; stats?: Record<string, number> };
        reveal = [
          ...(st.ilvl ? [`iLvl ${st.ilvl}`] : []),
          ...Object.entries(st.stats ?? {}).map(([k, v]) => statChip(k, v, defs().find((x) => x.key === k))),
        ];
      } else if (!r.changes.length) note = 'Seen again, unchanged.';
      return { ...r, note, reveal };
    });
    return out.reverse();
  });

  return (
    <main class="item-page">
      <p class="crumbs">
        <a href="/">← All raid items</a>
      </p>
      <Show when={detail()} fallback={<h1>Item {params.id} is not in the raid item list.</h1>}>
        {(d) => (
          <>
            <Title>{d().item.name} - WoW Forever Raid Items</Title>
            <div class="item-hero">
              <img class="hero-icon" src={iconUrl(d().item.icon, 'large')} alt="" width="56" height="56" />
              <div>
                <h1 style={{ color: qualityColor(d().item.quality) }}>{d().item.name}</h1>
                <div class="hero-facts">
                  <span>ID {d().item.id}</span>
                  <span>{raidName(d().item.raid)}</span>
                  <Show when={d().item.boss}>
                    <span>{bossName(d().item.boss)}</span>
                  </Show>
                  <span>{KINDS[d().item.kind] ?? d().item.kind}</span>
                  <span>{ORIGINS.find((o) => o.key === d().item.origin)?.label}</span>
                  <Show when={d().item.firstSeenBuild}>
                    <span>First in client {d().item.firstSeenBuild}</span>
                  </Show>
                  <a href={wowheadUrl(d().item.id)} target="_blank" rel="noreferrer">
                    Wowhead ↗
                  </a>
                </div>
              </div>
            </div>

            <div class="item-grid">
              <div>
                <ItemTooltip item={d().item} defs={defs()} />

                <Show when={d().set}>
                  {(s) => (
                    <section class="panel">
                      <h2>{s().name}</h2>
                      <ul class="plain">
                        <For each={s().items}>
                          {(it) => (
                            <li>
                              <Show when={it.inRaid} fallback={<span class="dim">{it.name}</span>}>
                                <a href={`/item/${it.id}`} style={{ color: qualityColor(it.quality) }}>
                                  {it.name}
                                </a>
                              </Show>
                            </li>
                          )}
                        </For>
                      </ul>
                      <For each={s().bonuses}>
                        {(b) => (
                          <div class="tt-green">
                            ({b.threshold}) Set: {b.text}
                          </div>
                        )}
                      </For>
                    </section>
                  )}
                </Show>

                <Show when={d().tooltipLines}>
                  {(lines) => (
                    <details class="panel">
                      <summary>Wowhead's tooltip, for comparison</summary>
                      <For each={lines()}>{(l) => <div class="dim">{l}</div>}</For>
                    </details>
                  )}
                </Show>
              </div>

              <div>
                <section class="panel">
                  <h2>Revision history</h2>
                  <Show
                    when={d().revisions.length}
                    fallback={<p class="dim">No changes recorded across the Classic original, {catalog().facets.meta.builds_scanned} client builds and the hotfix history.</p>}
                  >
                    <ol class="timeline">
                      <For each={timeline()}>
                        {(r) => (
                          <li class={`rev origin-${r.origin}`}>
                            <div class="rev-head">
                              <span class="badge">{ORIGIN_LABEL[r.origin] ?? r.origin}</span>
                              <b>{r.label}</b>
                              <Show when={r.observedAt}>
                                <span class="dim">{fmtDate(r.observedAt)}</span>
                              </Show>
                            </div>
                            <Show when={r.note}>
                              <p class="dim">{r.note}</p>
                            </Show>
                            <Show when={r.reveal}>
                              <span class="stat-chips">
                                <For each={r.reveal!}>{(t) => <span class="stat-chip">{t}</span>}</For>
                              </span>
                            </Show>
                            <Show when={r.changes.length}>
                              <table class="diff">
                                <tbody>
                                  <For each={r.changes}>
                                    {(c) => {
                                      const fl = () => fieldLabel(c.field, defs());
                                      return (
                                        <tr>
                                          <th>
                                            <Show when={fl().spellId} fallback={fl().label}>
                                              <a href={`https://www.wowhead.com/forever/spell=${fl().spellId}`} target="_blank" rel="noreferrer">
                                                {fl().label}
                                              </a>
                                            </Show>
                                          </th>
                                          <td class="from">{fmtValue(c.from)}</td>
                                          <td class="arrow">→</td>
                                          <td class="to">{fmtValue(c.to)}</td>
                                        </tr>
                                      );
                                    }}
                                  </For>
                                </tbody>
                              </table>
                            </Show>
                          </li>
                        )}
                      </For>
                    </ol>
                  </Show>
                </section>

                <Show when={d().effects.length}>
                  <section class="panel">
                    <h2>Effects</h2>
                    <ul class="plain">
                      <For each={d().effects}>
                        {(e) => (
                          <li>
                            <span class="tt-green">{e.text}</span>{' '}
                            <span class="dim">
                              ({e.source}
                              <Show when={e.spellId}>
                                ,{' '}
                                <a href={`https://www.wowhead.com/forever/spell=${e.spellId}`} target="_blank" rel="noreferrer">
                                  spell {e.spellId}
                                </a>
                              </Show>
                              )
                            </span>
                          </li>
                        )}
                      </For>
                    </ul>
                  </section>
                </Show>

                <section class="panel">
                  <h2>Sources</h2>
                  <Show when={d().sources.length} fallback={<p class="dim">No website lists this item yet. It was found in the game client.</p>}>
                    <table class="sources">
                      <thead>
                        <tr>
                          <th>Site</th>
                          <th>Raid</th>
                          <th>Boss</th>
                          <th>Type</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        <For each={d().sources}>
                          {(s) => (
                            <tr>
                              <td>
                                <a href={s.url} target="_blank" rel="noreferrer">
                                  {SITE_NAMES[s.site] ?? s.site}
                                </a>
                              </td>
                              <td>{raidName(s.raid)}</td>
                              <td>{s.boss ? bossName(s.boss) : '—'}</td>
                              <td>{KINDS[s.kind] ?? s.kind}</td>
                              <td class="dim">
                                {s.status}
                                <Show when={s.note}> · {s.note}</Show>
                              </td>
                            </tr>
                          )}
                        </For>
                      </tbody>
                    </table>
                  </Show>
                  <Show when={d().conflicts.length}>
                    <h3>Where sources disagree</h3>
                    <ul class="plain conflicts">
                      <For each={d().conflicts}>
                        {(c) => (
                          <li>
                            <b>{c.field}</b>: {c.detail}
                          </li>
                        )}
                      </For>
                    </ul>
                  </Show>
                </section>
              </div>
            </div>
          </>
        )}
      </Show>
    </main>
  );
}
