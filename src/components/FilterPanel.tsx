import { For, Show, createMemo } from 'solid-js';
import {
  CREATURES, DEFAULTS, EFFECTS, KINDS, ORIGINS, PRESETS, QUALITY_NAMES, STATUSES, facetCounts, slotRank,
  type FacetKey, type Filters,
} from '../lib/filters';
import { CLASSES, qualityColor } from '../lib/format';
import type { Facets, ItemSummary } from '../lib/types';

interface Option {
  value: string;
  label: string;
  color?: string;
  indent?: boolean;
}

interface PanelProps {
  items: ItemSummary[];
  facets: Facets;
  filters: Filters;
  onChange: (patch: Partial<Filters>) => void;
}

const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

function FacetList(props: {
  title: string;
  facet: FacetKey;
  options: Option[];
  panel: PanelProps;
  hideEmpty?: boolean;
  open?: boolean;
  extra?: any;
}) {
  const counts = createMemo(() => facetCounts(props.panel.items, props.panel.filters, props.facet));
  const selected = () => props.panel.filters[props.facet] as string[];
  const visible = () => props.options.filter((o) => !props.hideEmpty || (counts().get(o.value) ?? 0) > 0 || selected().includes(o.value));
  return (
    <details class="facet" open={props.open || selected().length > 0}>
      <summary>
        {props.title}
        <Show when={selected().length}>
          <span class="facet-badge">{selected().length}</span>
          <button
            type="button"
            class="link-btn"
            onClick={(e) => {
              e.preventDefault();
              props.panel.onChange({ [props.facet]: [] } as Partial<Filters>);
            }}
          >
            clear
          </button>
        </Show>
      </summary>
      {props.extra}
      <ul class="facet-list">
        <For each={visible()}>
          {(o) => (
            <li class={{ indent: !!o.indent, empty: !(counts().get(o.value) ?? 0) }}>
              <label>
                <input
                  type="checkbox"
                  checked={selected().includes(o.value)}
                  onChange={() => props.panel.onChange({ [props.facet]: toggle(selected(), o.value) } as Partial<Filters>)}
                />
                <span style={o.color ? { color: o.color } : undefined}>{o.label}</span>
                <span class="count">{counts().get(o.value) ?? 0}</span>
              </label>
            </li>
          )}
        </For>
      </ul>
    </details>
  );
}

export default function FilterPanel(props: PanelProps) {
  const distinct = (pick: (i: ItemSummary) => string | null) =>
    [...new Set(props.items.map(pick).filter((x): x is string => !!x))];

  const raidOptions = () => [
    ...props.facets.raids.map((r) => ({ value: r.key, label: r.name })),
    { value: 'none', label: 'No raid (tier pieces, unconfirmed)' },
  ];
  const bossOptions = () => {
    const raids = props.filters.raid.length ? props.facets.raids.filter((r) => props.filters.raid.includes(r.key)) : props.facets.raids;
    const out: Option[] = [];
    for (const r of raids) {
      out.push(...props.facets.bosses.filter((b) => b.raid === r.key).map((b) => ({ value: b.key, label: b.name, indent: true })));
    }
    out.push({ value: 'trash', label: 'Trash' }, { value: 'none', label: 'Unknown / not a boss' });
    return out;
  };
  const slotOptions = () => distinct((i) => i.slot ?? 'None').sort((a, b) => slotRank(a) - slotRank(b)).map((s) => ({ value: s, label: s }));
  const armorOptions = () =>
    ['Cloth', 'Leather', 'Mail', 'Plate', 'Shield', 'Libram', 'Idol', 'Totem', 'Miscellaneous']
      .filter((a) => props.items.some((i) => i.armorType === a))
      .map((a) => ({ value: a, label: a === 'Miscellaneous' ? 'Misc. (rings, necks, trinkets…)' : a }));
  const weaponOptions = () => distinct((i) => i.weaponType).sort().map((w) => ({ value: w, label: w }));
  const typeOptions = () => distinct((i) => i.itemType).sort().map((t) => ({ value: t, label: t }));
  const qualityOptions = () =>
    [...new Set(props.items.map((i) => i.quality))].sort((a, b) => b - a).map((q) => ({ value: String(q), label: QUALITY_NAMES[q] ?? `Quality ${q}`, color: qualityColor(q) }));

  const statGroups = () => {
    const groups = new Map<string, Option[]>();
    for (const d of props.facets.stats) {
      if (!props.items.some((i) => d.key in i.stats)) continue;
      const list = groups.get(d.group) ?? [];
      list.push({ value: d.key, label: d.label });
      groups.set(d.group, list);
    }
    return [...groups.entries()];
  };
  const statCounts = createMemo(() => facetCounts(props.items, props.filters, 'stats'));
  const GROUP_NAMES: Record<string, string> = {
    primary: 'Primary', caster: 'Caster', physical: 'Physical', defense: 'Defensive', resistance: 'Resistances', creature: 'Vs creature type', skill: 'Weapon skill',
  };

  const ilvlRange = () => {
    const ls = props.items.map((i) => i.ilvl ?? 0).filter(Boolean);
    return ls.length ? [String(Math.min(...ls)), String(Math.max(...ls))] : ['min', 'max'];
  };

  return (
    <aside class="filters">
      <div class="filters-head">
        <input
          type="search"
          placeholder="Search names, effects, sets, IDs…"
          value={props.filters.q}
          onInput={(e) => props.onChange({ q: e.currentTarget.value })}
        />
        <button type="button" class="link-btn" onClick={() => props.onChange({ ...DEFAULTS })}>
          Reset all
        </button>
      </div>

      <details class="facet" open>
        <summary>Presets</summary>
        <div class="presets">
          <For each={PRESETS}>
            {(p) => (
              <button type="button" class="chip" onClick={() => props.onChange({ ...DEFAULTS, ...p.params })}>
                {p.label}
              </button>
            )}
          </For>
        </div>
      </details>

      <details class="facet" open>
        <summary>
          Has stat
          <Show when={props.filters.stats.length}>
            <span class="facet-badge">{props.filters.stats.length}</span>
            <button
              type="button"
              class="link-btn"
              onClick={(e) => {
                e.preventDefault();
                props.onChange({ stats: [], mins: {} });
              }}
            >
              clear
            </button>
          </Show>
        </summary>
        <div class="seg">
          <button type="button" class={{ on: props.filters.statMode === 'all' }} onClick={() => props.onChange({ statMode: 'all' })}>
            All of (AND)
          </button>
          <button type="button" class={{ on: props.filters.statMode === 'any' }} onClick={() => props.onChange({ statMode: 'any' })}>
            Any of (OR)
          </button>
        </div>
        <For each={statGroups()}>
          {([group, opts]) => (
            <div class="stat-group">
              <div class="stat-group-name">{GROUP_NAMES[group] ?? group}</div>
              <div class="chips">
                <For each={opts}>
                  {(o) => (
                    <button
                      type="button"
                      class={{ chip: true, on: props.filters.stats.includes(o.value), empty: !(statCounts().get(o.value) ?? 0) }}
                      onClick={() => {
                        const stats = toggle(props.filters.stats, o.value);
                        const mins = { ...props.filters.mins };
                        if (!stats.includes(o.value)) delete mins[o.value];
                        props.onChange({ stats, mins });
                      }}
                    >
                      {o.label} <span class="count">{statCounts().get(o.value) ?? 0}</span>
                    </button>
                  )}
                </For>
              </div>
            </div>
          )}
        </For>
        <Show when={props.filters.stats.length}>
          <div class="mins">
            <div class="stat-group-name">Minimum values</div>
            <For each={props.filters.stats}>
              {(k) => (
                <label class="min-row">
                  <span>{props.facets.stats.find((d) => d.key === k)?.label ?? k}</span>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    placeholder="any"
                    value={props.filters.mins[k] ?? ''}
                    onChange={(e) => {
                      const v = e.currentTarget.value === '' ? 0 : Number(e.currentTarget.value);
                      props.onChange({ mins: { ...props.filters.mins, [k]: v } });
                    }}
                  />
                </label>
              )}
            </For>
          </div>
        </Show>
      </details>

      <FacetList title="Raid" facet="raid" options={raidOptions()} panel={props} open />
      <FacetList title="Boss" facet="boss" options={bossOptions()} panel={props} hideEmpty />
      <FacetList title="Source" facet="kind" options={Object.entries(KINDS).map(([value, label]) => ({ value, label }))} panel={props} hideEmpty />
      <FacetList title="Slot" facet="slot" options={slotOptions()} panel={props} open />
      <FacetList title="Armor type" facet="armor" options={armorOptions()} panel={props} open />
      <FacetList title="Weapon type" facet="weapon" options={weaponOptions()} panel={props} />
      <FacetList title="Item type" facet="type" options={typeOptions()} panel={props} />
      <FacetList title="Quality" facet="quality" options={qualityOptions()} panel={props} />

      <details class="facet" open={props.filters.ilvlMin != null || props.filters.ilvlMax != null || !!props.filters.cls}>
        <summary>Item level &amp; class</summary>
        <div class="range">
          <input
            type="number"
            placeholder={String(ilvlRange()[0])}
            value={props.filters.ilvlMin ?? ''}
            onChange={(e) => props.onChange({ ilvlMin: e.currentTarget.value === '' ? null : Number(e.currentTarget.value) })}
          />
          <span>to</span>
          <input
            type="number"
            placeholder={String(ilvlRange()[1])}
            value={props.filters.ilvlMax ?? ''}
            onChange={(e) => props.onChange({ ilvlMax: e.currentTarget.value === '' ? null : Number(e.currentTarget.value) })}
          />
        </div>
        <label class="select-row">
          <span>Usable by</span>
          <select value={props.filters.cls} onChange={(e) => props.onChange({ cls: e.currentTarget.value })}>
            <option value="">Any class</option>
            <For each={CLASSES}>{(c) => <option value={c.key}>{c.name}</option>}</For>
          </select>
        </label>
      </details>

      <FacetList title="Effects" facet="eff" options={EFFECTS.map((e) => ({ value: e.key, label: e.label }))} panel={props} />
      <FacetList
        title="Bonus vs creature type"
        facet="vs"
        options={CREATURES.map((c) => ({ value: c, label: c[0].toUpperCase() + c.slice(1) }))}
        panel={props}
        hideEmpty
      />
      <FacetList title="Data status" facet="status" options={STATUSES.map((s) => ({ value: s.key, label: s.label }))} panel={props} />
      <FacetList title="New vs Classic" facet="origin" options={ORIGINS.map((o) => ({ value: o.key, label: o.label }))} panel={props} />

      <details class="facet" open={!!props.filters.rev}>
        <summary>Revisions</summary>
        <div class="seg">
          <button type="button" class={{ on: props.filters.rev === '' }} onClick={() => props.onChange({ rev: '' })}>
            Any
          </button>
          <button type="button" class={{ on: props.filters.rev === 'revised' }} onClick={() => props.onChange({ rev: 'revised' })}>
            Changed
          </button>
          <button type="button" class={{ on: props.filters.rev === 'unchanged' }} onClick={() => props.onChange({ rev: 'unchanged' })}>
            Never changed
          </button>
        </div>
      </details>
    </aside>
  );
}
