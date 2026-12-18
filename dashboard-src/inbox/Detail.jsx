import { useEffect, useState } from "preact/hooks";
import { Button } from "../shared/Button.jsx";
import { Label } from "../shared/Label.jsx";
import { Icon } from "../shared/Icon.jsx";
import { dayOf, titleOf, sourceName } from "./data.js";

export function Detail({ row, tab, home, homes, chooseHome, askHome, same, setSame, sort, off, state, queue }) {
  const [detail, setDetail] = useState(null), [query, setQuery] = useState("");
  useEffect(() => {
    let active = true;
    fetch(`/api/state/story/${row.id}`).then((res) => { if (!res.ok) throw new Error(); return res.json(); }).then((data) => { if (active) setDetail(data); }).catch(() => {});
    return () => { active = false; };
  }, [row.id, row.updatedAt]);
  const similar = (row.similar || []).filter((one) => state.rows[one.id]);
  const targets = Object.values(state.rows).filter((one) => one.id !== row.id && one.stage !== "inbox" && `${one.id} ${one.title}`.toLowerCase().includes(query.toLowerCase()));
  const entry = queue.get(row.id), pending = ["held", "sending", "sent"].includes(entry?.state);
  return <article class="inbox-detail" data-idea-detail={row.id}>
    <div><h2 title={row.title}>{titleOf(row)}</h2><div class="inbox-meta"><span>#{row.id}, {sourceName(row).toLowerCase()}, {dayOf(row.addedAt)}</span>{tab === "old" && <><span title={homes[row.proposedHome]?.title}>Home: {titleOf(homes[row.proposedHome]) || "None"}</span>{row.quickWin && <Label tone="green">small, can go at once</Label>}</>}</div></div>
    <p class="inbox-body">{detail?.details || row.about || "No more detail was written down yet."}</p>
    <div><h3>What happens with it? <span>press 1 to 4, or J and K for the next and the last one</span></h3>
      <div class="inbox-keys">
        <Button control="idea-todo" off={off || pending} onClick={() => sort("accept")}>To do<small title={homes[home]?.title}>{home ? `under ${titleOf(homes[home])}` : "pick a bigger story"}</small><kbd>1</kbd></Button>
        <Button control="idea-no" off={off || pending} onClick={() => sort("decline")}>Not doing<kbd>2</kbd></Button>
        <Button control="idea-same" off={off || pending} onClick={() => setSame(!same)}>Same as…<kbd>3</kbd></Button>
        <Button control="idea-later" off={off || pending || tab === "later"} onClick={() => sort("snooze")}>Later<kbd>4</kbd></Button>
      </div>
    </div>
    {!same && similar.map((one) => <p class="inbox-similar" data-similar={one.id} key={one.id}>Looks like <a href={`/story/${one.id}`} title={state.rows[one.id].title}>#{one.id} {titleOf(state.rows[one.id])}</a>, <span data-why-similar>{one.reason}</span></p>)}
    {same && <div class="inbox-pick"><input aria-label="Which story" placeholder="Which story is it the same as?" value={query} onInput={(event) => setQuery(event.currentTarget.value)} />{[...targets].sort((a, b) => Number(similar.some((one) => one.id === b.id)) - Number(similar.some((one) => one.id === a.id))).map((one) => <button type="button" data-same={one.id} disabled={off} onClick={() => sort("duplicate", one.id)} key={one.id}><b title={one.title}>{titleOf(one)}</b><span>#{one.id}{similar.find((sim) => sim.id === one.id)?.reason ? `, ${similar.find((sim) => sim.id === one.id).reason}` : ""}</span></button>)}{!targets.length && <p>No matching story.</p>}</div>}
    <details class="inbox-home" open={askHome || undefined}><summary>Add to a bigger story <span title={homes[home]?.title}>{titleOf(homes[home]) || "None"}</span><span class="chev"><Icon name="right" size={14} /></span></summary><div class="inbox-pick"><button type="button" data-big="" aria-pressed={!home} onClick={() => chooseHome("")}><b>None</b><span>{home ? "" : "✓"}</span></button>{Object.values(homes).map((one) => <button type="button" data-big={one.id} aria-pressed={home === one.id} onClick={() => chooseHome(one.id)} key={one.id}><b title={one.title}>{titleOf(one)}</b><span>{home === one.id ? "✓" : `${Object.values(state.rows).filter((kid) => kid.parent === one.id && kid.stage !== "done").length} open`}</span></button>)}{!Object.keys(homes).length && <p>No bigger story is open. Add one with trickster story main.</p>}</div></details>
  </article>;
}
