import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { Bar } from "../../shared/Bar.jsx";
import { Head } from "../../shared/Head.jsx";
import { Icon } from "../../shared/Icon.jsx";
import { titleOf } from "../../shared/title.js";
import { STAGE_WORDS } from "../../shared/words.js";
import { StoryNumber } from "./PlanSteps.jsx";
import { TrackDocs } from "./Docs.jsx";
import { segmentsOf } from "./plan.js";

const WORK = ["building", "tests", "checks", "look", "merge"]; // the stages drawn as in work: the bar and the highlighted row

function Track({ track, openDoc, showAll }) {
  const [open, setOpen] = useState(false), [extra, setExtra] = useState([]), [status, setStatus] = useState("");
  const request = useRef(0);
  useLayoutEffect(() => { ++request.current; setExtra([]); setStatus(""); return () => { ++request.current; }; }, [track]);
  const stories = [...(track.stories || []), ...extra];
  const more = Math.max(0, (track.open ?? track.all) - stories.length);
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
  return <div class="plan-track" data-track={String(track.id)} data-open={open ? "" : undefined}>
    <button class="plan-track-toggle" type="button" data-track-toggle aria-expanded={open} onClick={() => setOpen(!open)} title={track.direction}>
      <span class="chev"><Icon name="right" size={14} /></span><b title={track.name}>{track.name}</b>
      <Bar segments={segmentsOf(track.done, track.all, stories.some((story) => WORK.includes(story.stage)), 10)} label={`${track.name}: ${track.done} of ${track.all} done`} />
      <span>{track.done} of {track.all} done</span><span data-track-open data-none={track.open === 0 ? "" : undefined}>{track.open === 0 ? "nothing left" : `${track.open} open`}</span>
    </button>
    {open && <div class="plan-track-stories">
      {stories.map((story) => <div class="plan-track-story" data-track-story={story.id} data-work={WORK.includes(story.stage) ? "" : undefined} key={story.id} style={{ "--plan-stage": `var(--stage-${story.stage}, var(--muted))` }}>
        <i class="plan-dot" aria-hidden="true" /><span data-title title={story.title || story.short}>{titleOf(story)}</span><span class="plan-stage">{STAGE_WORDS[story.stage] || story.stage}</span> <StoryNumber id={story.id} />
      </div>)}
      {more > 0 && track.stories && <button class="lk" type="button" data-track-more disabled={status === "loading"} onClick={load}>{status === "loading" ? "Loading stories…" : `Show ${more} more`}</button>}
      {status === "failed" && <p class="plan-error" role="alert">Could not load the track · <button class="lk" type="button" data-retry onClick={load}>Try again</button></p>}
    </div>}
    {open && <TrackDocs track={track.id} open={openDoc} showAll={showAll} />}
  </div>;
}

export const PlanTracks = ({ tracks, open, showAll }) => <section class="plan-tracks"><Head icon="flag" title="Tracks" count={tracks.length} /><div class="plan-scroll">{tracks.map((track) => <Track track={track} openDoc={open} showAll={showAll} key={track.id} />)}</div></section>;
