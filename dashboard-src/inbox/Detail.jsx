import { useEffect, useState } from "preact/hooks";
import { Button } from "../shared/Button.jsx";
import { Label } from "../shared/Label.jsx";
import { Glyph, Icon } from "../shared/Icon.jsx";
import { Head } from "../shared/Head.jsx";
import { STAGE_WORDS } from "../board/words.js";
import { ageOf, dayOf, ideaKind, titleOf, sourceName } from "./data.js";

const bare = (text) => String(text ?? "").trim().replace(/(…|\.\.\.)$/, "").trim();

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
  const kind = ideaKind(row), age = ageOf(row, state.now), date = dayOf(row.addedAt || row.touchedAt);
  const body = detail?.details || row.about;
  return <article class="inbox-detail" data-idea-detail={row.id}>
    <div class="inbox-part">
      <div class="inbox-meta"><span class="inbox-tile" aria-hidden="true"><Icon name={kind.icon} size={14} /></span><b>{kind.word}</b><Label>#{row.id}</Label><span class="inbox-from">{date ? `${sourceName(row)} · ${date}` : sourceName(row)}</span>{age && <Label tone={age.tone}><span data-age>{age.text}</span></Label>}</div>
      <h2>{row.title}</h2>
      {tab === "old" && <div class="inbox-chips"><Label><span title={homes[row.proposedHome]?.title}>Home: {titleOf(homes[row.proposedHome]) || "None"}</span></Label>{row.quickWin && <Label tone="green">small, can go at once</Label>}</div>}
      <p class="inbox-body">{body && bare(body) !== bare(row.title) ? body : "No more detail was written down yet."}</p>
    </div>
    <div class="inbox-part"><Head icon="target" title="What happens with it?" action={<span class="inbox-hint">press 1 to 4, or J and K for the next and the last one</span>} />
      <div class="inbox-keys">
        <Button control="idea-todo" kind="primary" off={off || pending} onClick={() => sort("accept")}>To do<small title={homes[home]?.title}>{home ? `under ${titleOf(homes[home])}` : "pick a bigger story"}</small><kbd>1</kbd></Button>
        <Button control="idea-no" off={off || pending} onClick={() => sort("decline")}>Not doing<kbd>2</kbd></Button>
        <Button control="idea-same" off={off || pending} pressed={same} onClick={() => setSame(!same)}>Same as…<kbd>3</kbd></Button>
        <Button control="idea-later" off={off || pending || tab === "later"} onClick={() => sort("snooze")}>Later<kbd>4</kbd></Button>
      </div>
    </div>
    {!same && similar.length > 0 && <div class="inbox-part"><Head icon="link" title="Looks like" count={similar.length} />
      {similar.map((one) => {
        // "doing" is what the state says when no fact names a word: it has no tone or glyph of its own, and Label throws on an unknown tone
        const other = state.rows[one.id], stage = other.hold ? "hold" : other.stage === "doing" ? "building" : other.stage;
        return <div class="inbox-like" data-similar={one.id} key={one.id}>
          <Glyph stage={stage} />
          <div><Label>#{one.id}</Label> <a href={`/story/${one.id}`} title={other.title}>{titleOf(other)}</a><p data-why-similar>{one.reason}</p></div>
          <span class="inbox-stage" style={{ "--c-soft": `var(--stage-${stage}-soft)`, "--c-ink": `var(--stage-${stage}-ink)` }}><Label tone={`stage-${stage}`}>{STAGE_WORDS[stage] || stage}</Label></span>
          <Button control="idea-same-card" off={off || pending} onClick={() => sort("duplicate", one.id)} />
        </div>;
      })}
    </div>}
    {same && <div class="inbox-part"><div class="inbox-pick"><input aria-label="Which story" placeholder="Which story is it the same as?" value={query} onInput={(event) => setQuery(event.currentTarget.value)} />{[...targets].sort((a, b) => Number(similar.some((one) => one.id === b.id)) - Number(similar.some((one) => one.id === a.id))).map((one) => <button type="button" data-same={one.id} disabled={off} onClick={() => sort("duplicate", one.id)} key={one.id}><b title={one.title}>{titleOf(one)}</b><span>#{one.id}{similar.find((sim) => sim.id === one.id)?.reason ? `, ${similar.find((sim) => sim.id === one.id).reason}` : ""}</span></button>)}{!targets.length && <p>No matching story.</p>}</div></div>}
    <details class="inbox-home inbox-part" open={askHome || undefined}><summary><Head icon="flag" title="Add to a bigger story" action={<><span title={homes[home]?.title}>{titleOf(homes[home]) || "None"}</span><span class="chev"><Icon name="right" size={14} /></span></>} /></summary><div class="inbox-pick"><button type="button" data-big="" aria-pressed={!home} onClick={() => chooseHome("")}><b>None</b><span>{home ? "" : "✓"}</span></button>{Object.values(homes).map((one) => <button type="button" data-big={one.id} aria-pressed={home === one.id} onClick={() => chooseHome(one.id)} key={one.id}><b title={one.title}>{titleOf(one)}</b><span>{home === one.id ? "✓" : `${Object.values(state.rows).filter((kid) => kid.parent === one.id && kid.stage !== "done").length} open`}</span></button>)}{!Object.keys(homes).length && <p>No bigger story is open. Add one with trickster story main.</p>}</div></details>
  </article>;
}
