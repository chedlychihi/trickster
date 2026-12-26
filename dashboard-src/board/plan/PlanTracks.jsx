// The Plan's Tracks keep their order under the pointer; stories arrive together and grow as one list.
import { useRef, useState } from "preact/hooks";
import { CopyNumber } from "../../shared/Copy.jsx";
import { RightClick } from "../../shared/RightClick.jsx";
import { Bar } from "../../shared/Bar.jsx";
import { Glyph, Icon } from "../../shared/Icon.jsx";
import { titleOf } from "../../shared/title.js";
import { plural, STAGE_WORDS } from "../../shared/words.js";
import { Group } from "../../shared/List.jsx";
import { Foot, CutList } from "../../shared/Foot.jsx";
import { Opener } from "../../shared/Opener.jsx";
import { useMoves } from "../../shared/motion.js";
import { segmentsOf, stagesOf } from "./plan.js";

const SHOWN = 3, ROW = 51, GAP = 24, KID = 32; // GAP: the space above a track but the first (plan.css)
const DRAWN = ["inbox", "todo", "spec", "tests", "building", "checks", "look", "merge"];
const rankOf = (track) => track.waiting ? 0 : track.working ? 1 : 2;
const key = () => `trickster-tracks:${document.getElementById("app")?.getAttribute("data-project") ?? ""}`;
const kept = () => { try { const ids = JSON.parse(localStorage.getItem(key())); return Array.isArray(ids) ? ids : []; } catch { return []; } };

function Story({ story, record, names }) {
  const stage = record?.stage || story.stage, word = record?.hold ? "On hold" : stage === "inbox" ? "Idea" : names.get(stage) || STAGE_WORDS[stage] || stage;
  return <div class="kid" data-track-story={story.id} data-line={story.id}>
    {DRAWN.includes(stage) ? <Glyph stage={stage} /> : <Icon name="activity" size={16} />}
    <a class="sl-a" href={`/story/${story.id}`} title={story.title || story.short}>{titleOf(story)}</a>
    <RightClick /><CopyNumber id={story.id} /><span class="kw">#{story.id}{word && <span class="kx"> · {word}</span>}</span>
  </div>;
}
function Track({ track, open, toggle, meta, names, onSize }) {
  const [long, setLong] = useState(false), all = track.open ?? track.all;
  const small = all === 4 ? 4 : SHOWN, stories = track.stories?.slice(0, long ? undefined : small), loading = !stories;
  const said = track.waiting ? `${plural(track.waiting, "waits", "wait")} for you` : track.working ? `${track.working} at work` : "";
  const grow = () => { setLong(!long); onSize(track.id, !long ? all : small); };
  return <Opener as="div" class="plan-track row-line" data-track={String(track.id)} open={open} onOpen={toggle} endSign contentKey={`${loading}:${long}:${all}`}
    headClass="plan-track-toggle" headProps={{ "data-track-toggle": "", title: track.direction }} head={<>
      <span class="p-sign" data-tone={track.waiting ? "you" : track.working ? "work" : undefined}><Icon name="flag" size={18} /></span>
      <span class="b"><span title={track.name}>{track.name}</span><Bar segments={segmentsOf(track.done, track.all, track.work, 10)} label={`${track.name}: ${track.done} of ${track.all} done`} /></span>
      <span class="b end"><span data-track-open>{all === 0 ? "nothing left" : `${all} open`}</span><span>{said}</span></span>
    </>}>
    <div class="plan-track-stories">
      {loading ? Array.from({ length: Math.min(small, all) }, (_, at) => <div class="kid sk" key={at} aria-hidden="true" />)
        : stories.map((story) => <Story key={story.id} story={story} record={meta.views?.[story.id]} names={names} />)}
      {loading && all > small && <Foot><span class="sk" /></Foot>}
      {!loading && all > small && <Foot data-track-more below={long ? 0 : all - small} expanded={long} onClick={grow} />}
    </div>
  </Opener>;
}
export function PlanTracks({ tracks, meta, size }) {
  const [open, setOpen] = useState(kept), [sizes, setSizes] = useState({}), [, turn] = useState(0);
  const list = useRef(null), hover = useRef(false), held = useRef([]);
  const still = hover.current || Boolean(list.current?.contains(document.activeElement));
  const at = (track) => held.current.includes(track.id) ? held.current.indexOf(track.id) : Infinity;
  const sorted = [...tracks].sort(still ? (a,b) => at(a)-at(b) : (a,b) => rankOf(a)-rankOf(b));
  held.current = sorted.map((track) => track.id);
  const moves = useMoves({ tracks: held.current }, { attr: "data-track" });
  const toggle = (id) => { const next = open.includes(id) ? open.filter(one => one !== id) : [...open,id]; setOpen(next); try { localStorage.setItem(key(),JSON.stringify(next)); } catch { /* no storage */ } };
  const names = new Map(stagesOf(meta).map(one => [one.id,one.label]));
  const halves = [0,1].map(side => sorted.filter((_,at) => at%2 === side));
  const extra = Math.max(...halves.map(half => half.reduce((n,track) => n + (open.includes(track.id) ? (sizes[track.id] || Math.min(track.open ?? track.all, (track.open ?? track.all) === 4 ? 4 : SHOWN)) * KID + ((track.open ?? track.all) > SHOWN ? 36 : 0) : 0), 0)));
  const draw = track => <Track key={track.id} track={track} open={open.includes(track.id)} toggle={() => toggle(track.id)} meta={meta} names={names} onSize={(id,n) => setSizes(was => ({...was,[id]:n}))} />;
  return <Group name="Tracks" list="tracks" count={sorted.length} empty="None">
    <div ref={el => { list.current=el; moves.current=el; }} onpointerenter={() => { hover.current=true; }} onpointerleave={() => { hover.current=false; turn(n=>n+1); }} onfocusout={() => turn(n=>n+1)}>
      <CutList all count={halves[0].length} rows={Math.max(4,size)} row={ROW + GAP} extra={extra - GAP}>
        {halves.map((half,side) => <div class="plan-stack" key={side}>{half.map(draw)}</div>)}
      </CutList>
    </div>
  </Group>;
}
