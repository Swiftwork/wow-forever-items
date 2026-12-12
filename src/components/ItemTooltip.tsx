import { For, Show } from 'solid-js';
import { BONDING, CLASSES, orderedStats, qualityColor, statLine } from '../lib/format';
import type { ItemSummary, StatDef } from '../lib/types';

/** A WoW-style tooltip rendered from our normalised data (not Wowhead's HTML). */
export default function ItemTooltip(props: { item: ItemSummary; defs: StatDef[]; compact?: boolean }) {
  const lines = () => orderedStats(props.item, props.defs).map(([k, v]) => statLine(k, v, props.defs.find((d) => d.key === k)));
  const classNote = () => {
    const c = props.item.classes;
    return c.length && c.length < CLASSES.length ? c.map((k) => CLASSES.find((x) => x.key === k)?.name ?? k).join(', ') : '';
  };
  return (
    <div class={{ tooltip: true, compact: !!props.compact }}>
      <div class="tt-name" style={{ color: qualityColor(props.item.quality) }}>
        {props.item.name}
      </div>
      <Show when={props.item.ilvl}>
        <div class="tt-ilvl">Item Level {props.item.ilvl}</div>
      </Show>
      <Show when={props.item.bonding != null && BONDING[props.item.bonding!]}>
        <div>{BONDING[props.item.bonding!]}</div>
      </Show>
      <Show when={props.item.unique}>
        <div>Unique-Equipped</div>
      </Show>
      <Show when={props.item.slot && props.item.slot !== 'Non-equip'}>
        <div class="tt-split">
          <span>{props.item.slot}</span>
          <span>{props.item.weaponType ?? (props.item.armorType !== 'Miscellaneous' ? props.item.armorType : '')}</span>
        </div>
      </Show>
      <Show when={props.item.minDmg != null}>
        <div class="tt-split">
          <span>
            {props.item.minDmg} - {props.item.maxDmg} Damage
          </span>
          <span>Speed {props.item.speed?.toFixed(2)}</span>
        </div>
        <div>({props.item.dps?.toFixed(1)} damage per second)</div>
      </Show>
      <Show when={props.item.armor}>
        <div>{props.item.armor} Armor</div>
      </Show>
      <For each={lines().filter((l) => l.white)}>{(l) => <div>{l.text}</div>}</For>
      <Show when={props.item.status === 'stats_hidden'}>
        <div class="tt-hidden">
          {Object.keys(props.item.stats).length
            ? 'Stats from Wowhead. Not in the local hotfix cache yet.'
            : 'Stats not in the client yet (hotfix pending)'}
        </div>
      </Show>
      <Show when={classNote()}>
        <div class="tt-muted">Usable by: {classNote()}</div>
      </Show>
      <Show when={props.item.reqLevel}>
        <div>Requires Level {props.item.reqLevel}</div>
      </Show>
      <For each={lines().filter((l) => !l.white)}>{(l) => <div class="tt-green">{l.text}</div>}</For>
      <For each={props.item.effects}>
        {(e) => <div class="tt-green">{e.text.startsWith(`${e.trigger}:`) ? e.text : `${e.trigger}: ${e.text}`}</div>}
      </For>
      <Show when={props.item.setName}>
        <div class="tt-set">{props.item.setName}</div>
      </Show>
      <Show when={props.item.description}>
        <div class="tt-flavor">"{props.item.description}"</div>
      </Show>
    </div>
  );
}
