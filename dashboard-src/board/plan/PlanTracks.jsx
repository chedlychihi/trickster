// The Plan's Tracks (docs/specs/board-look.md, "What each list holds" and "Rows of the Plan"): one that waits for the owner first, then
// at work, then the plan's order. An open track shows three stories; the stage of each comes from the one record a story (`views`).
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { CopyNumber } from "../../shared/Copy.jsx";
import { Bar } from "../../shared/Bar.jsx";
import { Glyph, Icon } from "../../shared/Icon.jsx";
import { titleOf } from "../../shared/title.js";
import { plural, STAGE_WORDS } from "../../shared/words.js";
import { Group } from "../Group.jsx";
import { CutList } from "../ListFoot.jsx";
import { segmentsOf, stagesOf } from "./plan.js";

const SHOWN = 3, ROW = 51, KID = 28;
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
  const more = track.stories ? Math.max(0, (track.open ?? track.all) - stories.length) : 0;
  useLayoutEffect(() => { drawn(track.id, open ? stories.length + (more > 0 ? 1 : 0) : 0); }, [open, stories.length, more]);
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
  return <div class="plan-track" data-track={String(track.id)} data-open={open ? "" : undefined}>
    <button class="plan-track-toggle" type="button" data-track-toggle aria-expanded={open} onClick={toggle} title={track.direction}>
      <span class="p-sign" data-tone={track.waiting ? "you" : track.working ? "work" : undefined}><Icon name="flag" size={18} /></span>
      <span class="b"><span title={track.name}>{track.name}</span><Bar segments={segmentsOf(track.done, track.all, track.work, 10)} label={`${track.name}: ${track.done} of ${track.all} done`} /></span>
      <span class="b end"><span data-track-open>{track.open === 0 ? "nothing left" : `${track.open} open`}</span><span>{said}</span></span>
    </button>
    {open && <div class="plan-track-stories">
      {stories.map((story) => <Story key={story.id} story={story} record={meta.views?.[story.id]} names={names} />)}
      {more > 0 && <button class="kid kid-more" type="button" data-track-more disabled={status === "loading"} onClick={load}><Icon name="right" size={14} />{status === "loading" ? "Loading stories…" : `${more} more in ${track.name}`}</button>}
      {status === "failed" && <p class="plan-error" role="alert">Could not load the track · <button class="lk" type="button" data-retry onClick={load}>Try again</button></p>}
    </div>}
  </div>;
}

export function PlanTracks({ tracks, meta, size }) {
  const [open, setOpen] = useState(kept), [kids, setKids] = useState({});
  const names = new Map(stagesOf(meta).map((one) => [one.id, one.label]));
  const sorted = [...tracks].sort((a, b) => rankOf(a) - rankOf(b));
  const toggle = (id) => {
    const next = open.includes(id) ? open.filter((one) => one !== id) : [...open, id];
    setOpen(next);
    try { localStorage.setItem(key(), JSON.stringify(next)); } catch { /* the choice lasts until the page closes */ }
  };
  const drawn = (id, n) => setKids((old) => ((old[id] || 0) === n ? old : { ...old, [id]: n }));
  const rows = Math.max(4, size);
  // an open track grows the list by its stories, up to 8 rows high; past that it scrolls
  const extra = sorted.reduce((sum, track) => sum + (open.includes(track.id) && kids[track.id] ? kids[track.id] * KID + 24 : 0), 0);
  return <Group name="Tracks" list="tracks" count={sorted.length} empty="None">
    <CutList count={sorted.length} rows={rows} extra={Math.min(extra, Math.max(0, (8 - Math.min(rows, sorted.length)) * ROW))}>
      {sorted.map((track) => <Track key={track.id} track={track} meta={meta} names={names} open={open.includes(track.id)} toggle={() => toggle(track.id)} drawn={drawn} />)}
    </CutList>
  </Group>;
}
