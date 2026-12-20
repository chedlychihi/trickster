import { ageOf, dayOf, ideaKind, sourceName, titleOf, tabOf, sourceOf } from "./data.js";
import { Label } from "../shared/Label.jsx";
import { Head } from "../shared/Head.jsx";
import { Icon } from "../shared/Icon.jsx";

export function List({ all, rows, counts, tab, setTab, selected, select, filter, setFilter, order, setOrder, limit, more, now, homes, queue }) {
  const tabs = [["new", "New"], ["later", "Later"], ["old", "Old"]];
  const title = { new: "Ideas to sort", later: "Ideas for later", old: "Old ideas" }[tab];
  return <section class="inbox-list" aria-label="Ideas">
    <Head icon="inbox" title={title} boxed="amber" action={<em class="inbox-count">{counts[tab]}</em>} />
    <div class="inbox-tools"><div class="inbox-tabs">{tabs.map(([id, label]) => <button type="button" data-inbox-tab={id} aria-pressed={tab === id} onClick={() => setTab(id)} key={id}>{label} <Label tone={tab === id ? "accent" : "muted"}><span data-tab-count>{counts[id]}</span></Label></button>)}</div>
      <details class="inbox-filter"><summary class="btn">Filter{filter.length ? ` ${filter.length}` : ""}</summary><div class="inbox-menu" role="menu">
        <h4>Show only</h4>{[["mine", "Your ideas"], ["work", "Found while working"], ["audit", "From the audit"]].map(([id, label]) => <button type="button" role="menuitemcheckbox" aria-checked={filter.includes(id)} data-inbox-filter={id} onClick={() => setFilter(filter.includes(id) ? filter.filter((one) => one !== id) : [...filter, id])}><span>{filter.includes(id) ? "✓" : ""}</span>{label}<em>{all.filter((row) => sourceOf(row) === id && tabOf(row, now) === tab).length}</em></button>)}
        <h4>Order</h4>{[["new", "Newest first"], ["old", "Oldest first"]].map(([id, label]) => <button type="button" role="menuitemradio" aria-checked={order === id} data-inbox-order={id} onClick={() => setOrder(id)}><span>{order === id ? "✓" : ""}</span>{label}</button>)}
      </div></details>
    </div>
    <div class="inbox-rows">{rows.slice(0, limit).map((row) => {
      const kind = ideaKind(row), age = ageOf(row, now), date = dayOf(row.addedAt || row.touchedAt);
      return <button type="button" class="inbox-row" data-idea={row.id} aria-current={row.id === selected ? "true" : undefined} onClick={() => select(row.id)} key={row.id}>
        <span class="inbox-tile" data-kind={kind.icon === "retro" ? "retro" : row.kind || "other"} aria-hidden="true"><Icon name={kind.icon} size={14} /></span>
        <span class="inbox-text"><b class="inbox-clamp" data-title title={row.title}>{row.short || row.title}</b>
          <span class="inbox-line"><p>{`${kind.word} · #${row.id} · ${sourceName(row)}`}</p>{tab === "old" && <><Label><span title={homes[row.proposedHome]?.title}>Home: {titleOf(homes[row.proposedHome]) || "None"}</span></Label>{row.quickWin && <Label tone="green"><span data-quick>small, can go at once</span></Label>}</>}</span>
        </span>
        <span class="inbox-side">{age && <Label tone={age.tone}><span data-age>{age.text}</span></Label>}{date && <time>{date}</time>}</span>
      </button>;
    })}
      {!rows.length && <p class="inbox-note">No idea here.</p>}
      {queue.all().filter((entry) => entry.inbox && entry.state === "held" && entry.tab === tab).map((entry) => <div class="inbox-ghost" aria-hidden="true" key={`held-${entry.id}`} />)}
    </div>
    {rows.length > limit && <button type="button" class="inbox-more" data-inbox-more onClick={more}>Show more <span>{rows.length - limit}</span></button>}
  </section>;
}
