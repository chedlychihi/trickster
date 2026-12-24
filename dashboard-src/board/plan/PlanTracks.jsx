// The Plan's Tracks (docs/specs/board-look.md, "What each list holds" and "Rows of the Plan"): one that waits for the owner first, then
// at work, then the plan's order. An open track shows three stories; the stage of each comes from the one record a story (`views`). The
// list is cut between two tracks and keeps its order under the pointer or the focus (board-follow-ups.md, value 8).
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { CopyNumber } from "../../shared/Copy.jsx";
import { Bar } from "../../shared/Bar.jsx";
import { Glyph, Icon } from "../../shared/Icon.jsx";
import { titleOf } from "../../shared/title.js";
import { plural, STAGE_WORDS } from "../../shared/words.js";
import { Group } from "../Group.jsx";
import { Foot } from "../ListFoot.jsx";
import { useMoves, useOpen } from "../../shared/motion.js";
import { shownOf } from "../sizes.js";
import { segmentsOf, stagesOf } from "./plan.js";

const SHOWN = 3, ROW = 51, KID = 28, OPEN = 52, MOST = 12, TWO = 786; // px a closed row, a story's line, an open track without its lines
const DRAWN = ["inbox", "todo", "spec", "tests", "building", "checks", "look", "merge"]; // the page's sprite holds these signs
const rankOf = (track) => (track.waiting ? 0 : track.working ? 1 : 2);

const key = () => `trickster-tracks:${document.getElementById("app")?.getAttribute("data-project") ?? ""}`;
const kept = () => { try { const ids = JSON.parse(localStorage.getItem(key())); return Array.isArray(ids) ? ids : []; } catch { return []; } };

function Story({ story, record, names }) {
  const stage = record?.stage;
  const word = record?.hold ? "On hold" : stage === "inbox" ? "Idea" : names.get(stage) || STAGE_WORDS[stage] || stage;
  return <div class="kid" data-track-story={story.id} data-line={story.id}>
    {DRAWN.includes(stage) ? <Glyph stage={stage} /> : <Icon name="activity" size={16} />}
    <a class="sl-a" href={`/story/${story.id}`} title={story.title || story.short}>{titleOf(story)}</a>
    <CopyNumber id={story.id} />
    <span class="kw">#{story.id}{word && <span class="kx"> · {word}</span>}</span>
  </div>;
}

function Track({ track, open, toggle, meta, names, drawn }) {
  const [extra, setExtra] = useState([]), [status, setStatus] = useState("");
  const request = useRef(0);
  useLayoutEffect(() => { ++request.current; setExtra([]); setStatus(""); return () => { ++request.current; }; }, [track.stories?.map((one) => one.id).join()]);
  const stories = [...(track.stories || []).slice(0, SHOWN), ...extra];
  const all = track.open ?? track.all, loading = !track.stories;
  const more = loading ? 0 : Math.max(0, all - stories.length);
  const lines = loading ? Math.min(SHOWN, all) + (all > SHOWN ? 1 : 0) : stories.length + (more > 0 ? 1 : 0); // grey lines stand in the final height
  useLayoutEffect(() => { drawn(track.id, lines); }, [lines]);
  const box = useOpen(open ? `${loading}:${stories.length}` : "closed");
  const load = async () => {
    const n = ++request.current;
    setStatus("loading");
    try {
      const answer = await fetch(`/api/plan?track=${encodeURIComponent(track.id)}&from=${stories.length}`);
      if (!answer.ok) throw new Error("Track read failed");
      const next = await answer.json();
      if (request.current === n) { setExtra((shown) => [...shown, ...next.stories]); setStatus(""); }
    } catch { if (request.current === n) setStatus("failed"); }
  };
  const said = track.waiting ? `${plural(track.waiting, "waits", "wait")} for you` : track.working ? `${track.working} at work` : "";
  return <div class="plan-track row-line" ref={box} data-track={String(track.id)} data-open={open ? "" : undefined}>
    <button class="plan-track-toggle" type="button" data-track-toggle aria-expanded={open} onClick={toggle} title={track.direction}>
      <span class="p-sign" data-tone={track.waiting ? "you" : track.working ? "work" : undefined}><Icon name="flag" size={18} /></span>
      <span class="b"><span title={track.name}>{track.name}</span><Bar segments={segmentsOf(track.done, track.all, track.work, 10)} label={`${track.name}: ${track.done} of ${track.all} done`} /></span>
      <span class="b end"><span data-track-open>{track.open === 0 ? "nothing left" : `${track.open} open`}</span><span>{said}</span></span>
    </button>
    {open && <div class="plan-track-stories">
      {loading && Array.from({ length: lines }, (_, at) => <div class="kid sk" key={at} aria-hidden="true" />)}
      {stories.map((story) => <Story key={story.id} story={story} record={meta.views?.[story.id]} names={names} />)}
      {more > 0 && <button class="kid kid-more" type="button" data-track-more disabled={status === "loading"} onClick={load}><Icon name="right" size={14} />{status === "loading" ? "Loading stories…" : `${more} more in ${track.name}`}</button>}
      {status === "failed" && <p class="plan-error" role="alert">Could not load the track · <button class="lk" type="button" data-retry onClick={load}>Try again</button></p>}
    </div>}
  </div>;
}

/** The list in its height: whole tracks, one footer for those below the edge. `stacks`: the tracks' heights, one array a column */
function Cut({ stacks, rows, children }) {
  const box = useRef(null), [at, setAt] = useState(0);
  const sum = (heights) => heights.reduce((a, b) => a + b, 0);
  // an open track grows the list up to 12 rows' height, then it is cut between two tracks
  const fit = (heights) => {
    const base = rows * ROW, cap = Math.max(base, Math.min(base + sum(heights) - heights.length * ROW, MOST * ROW));
    let tall = 0;
    for (const one of heights) { if (tall + one > cap) break; tall += one; }
    return tall || Math.min(sum(heights), cap);
  };
  const height = Math.max(...stacks.map(fit));
  const below = stacks.reduce((n, heights) => { let end = 0; return n + heights.filter((one) => (end += one) > at + height).length; }, 0);
  const go = (to) => { setAt(to); if (box.current) box.current.scrollTop = to; };
  return <>
    <div class="scroll" ref={box} data-under={at ? "" : undefined} style={{ maxHeight: `calc(${height}px)` }} onScroll={(event) => setAt(event.currentTarget.scrollTop || 0)}>{children}</div>
    {stacks.some((heights) => sum(heights) > height) && <Foot below={below} onClick={() => go(below > 0 ? at + height : 0)} />}
  </>;
}

export function PlanTracks({ tracks, meta, size, wide }) {
  const [open, setOpen] = useState(kept), [kids, setKids] = useState({}), [, turn] = useState(0);
  const names = new Map(stagesOf(meta).map((one) => [one.id, one.label]));
  const list = useRef(null), hover = useRef(false), held = useRef([]);
  const still = hover.current || Boolean(list.current?.contains(document.activeElement)); // nothing jumps under the pointer or the focus
  const before = (track) => { const at = held.current.indexOf(track.id); return at < 0 ? Infinity : at; };
  const sorted = [...tracks].sort(still ? (a, b) => before(a) - before(b) : (a, b) => rankOf(a) - rankOf(b));
  held.current = sorted.map((track) => track.id);
  const moves = useMoves({ tracks: held.current }, { attr: "data-track" });
  const toggle = (id) => {
    const next = open.includes(id) ? open.filter((one) => one !== id) : [...open, id];
    setOpen(next);
    try { localStorage.setItem(key(), JSON.stringify(next)); } catch { /* the choice lasts until the page closes */ }
  };
  const drawn = (id, n) => setKids((old) => (old[id] === n ? old : { ...old, [id]: n }));
  const draw = (track) => <Track key={track.id} track={track} meta={meta} names={names} open={open.includes(track.id)} toggle={() => toggle(track.id)} drawn={drawn} />;
  // two columns are two stacks: an open track leaves no hole beside it. Under TWO px (the sheet's width) there is one column
  const [narrow, setNarrow] = useState(false);
  useLayoutEffect(() => {
    const el = list.current;
    if (!wide || !el || typeof ResizeObserver === "undefined") return undefined;
    const seen = new ResizeObserver(() => setNarrow(el.clientWidth > 0 && el.clientWidth <= TWO));
    seen.observe(el);
    return () => seen.disconnect();
  }, [wide, tracks.length > 0]);
  const two = wide && !narrow;
  const stacks = two ? [0, 1].map((side) => sorted.filter((_, at) => at % 2 === side)) : [sorted];
  const heights = stacks.map((stack) => stack.map((track) => (open.includes(track.id) ? OPEN + (kids[track.id] || 0) * KID : ROW)));
  return <Group name="Tracks" list="tracks" count={sorted.length} empty="None">
    <div ref={(el) => { list.current = el; moves.current = el; }} onpointerenter={() => { hover.current = true; }} onpointerleave={() => { hover.current = false; turn((n) => n + 1); }} onfocusout={() => turn((n) => n + 1)}>
      <Cut stacks={heights} rows={shownOf(sorted.length, Math.max(4, size))}>
        {two ? stacks.map((stack, side) => <div class="plan-stack" key={side}>{stack.map(draw)}</div>) : sorted.map(draw)}
      </Cut>
    </div>
  </Group>;
}
