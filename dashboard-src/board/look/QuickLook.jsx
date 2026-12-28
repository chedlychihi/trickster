// Quick look (docs/specs/board-cards.md, "Quick look"; board-follow-ups.md, value 5): a preview beside a card or a line, read only.
// A right click (the menu key, Shift+F10) on a card, an idea, a line of the Plan or a row of Done opens it; the Board behind it stays
// usable. `Board.jsx` holds what is open ({ id, picture, el: the line, row: a finished story, which `rows` may not hold }) and hands
// `onOpen` out, so another section can open it on a given picture.
import { Waiting } from "../../shared/Skeleton.jsx";
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { Glyph, Icon } from "../../shared/Icon.jsx";
import { PictureStrip } from "../../shared/PictureStrip.jsx";
import { leave } from "../../shared/motion.js";
import { Box } from "../Box.jsx";
import { checkOf, needOf, askedOf, ordinal, picturesOf, workersOf } from "../card-model.js";
import { ago, stageWord, titleOf } from "../../shared/words.js";
import { bare } from "../../shared/title.js";
import { stageOfRow } from "../data.js";
import { placeAt } from "./place.js";

const DAY=86400000;
import { useKeys, elOf } from "./keys.js";
const linkOf = el => el?.querySelector("a.sl-a,a");

/** The story's steps and log, read when it opens and again when the story changes */
function useStory(id, stamp) {
  const [read, setRead] = useState({}), [again, setAgain] = useState(0);
  useEffect(() => {
    if (id == null) return undefined;
    let live = true;
    setRead((was) => (was.id === id ? { ...was, failed: false } : { id }));
    fetch(`/api/state/story/${id}`).then((res) => (res.ok ? res.json() : Promise.reject(new Error()))).then(
      (data) => { if (live) setRead({ id, data }); },
      () => { if (live) setRead({ id, failed: true }); });
    return () => { live = false; };
  }, [id, stamp, again]);
  return { ...(read.id === id ? read : {}), retry: () => setAgain((n) => n + 1) };
}

/** The style that puts the look `el` beside the line */
function placeBeside(line, el, slim) {
  if (!line?.getBoundingClientRect || !el) return null;
  const link=line.querySelector("[data-card-title] a,a.sl-a") || line.querySelector("[data-title]") || linkOf(line), anchor=line.getBoundingClientRect();
  let at=link?.getBoundingClientRect() || anchor;
  if(link && document.createRange) { const range=document.createRange();range.selectNodeContents(link);const text=range.getBoundingClientRect();at={left:at.left,right:Math.min(at.right,text.right),width:Math.min(at.width,text.width)}; }
  at={left:at.left,right:at.right,width:at.width,top:anchor.top,bottom:anchor.bottom};
  const { width, left, top } = placeAt(at, { wide: window.innerWidth, high: window.innerHeight, height: el.offsetHeight, slim, anchor });
  return { width: `${width}px`, left: `${left}px`, top: `${top}px` };
}

const Head = ({ name, count, note }) => <div class="gl"><b>{name}</b>{count && <em>{count}</em>}{note && <span>{note}</span>}<i /></div>;
const Line = ({ done, work, text }) => <div class={done ? "kid off" : "kid"}><Box done={done} work={work} /><span class="kt" title={text}>{text}</span></div>;

function Now({ meta, row, record, column, askOf }) {
  const need = needOf(meta, row.id), asked = need && askedOf(need, row, askOf), workers = workersOf(meta, row.id);
  let check = checkOf(record, column, workers.length > 0);
  if (check?.passed && need?.kind === "merge") check = null; // the line above says it: one sentence
  if (!asked && !workers.length && !check) return null;
  return <><Head name="Now" />
    {asked && <div class="kwant"><span class="x-m you" role="img" aria-label="Waits for you">!</span><span><b>{asked.title}</b><span>{asked.text}</span></span></div>}
    {workers.map((one, at) => <div class="kw1" key={at}><span class="tile" data-role-tone={one.tone}><Icon name="wrench" size={12} /></span><b>{one.role}</b><span class={one.quiet ? "t-quiet" : undefined}>{one.time}</span></div>)}
    {check && <div class="qck"><Icon name="shield" size={16} /><span>
      {!check.passed && check.pieces.length > 0 && <span class="segs" role="img" aria-label={check.lines.join(". ")}>{check.pieces.map((tone, at) => <i key={at} data-tone={tone || undefined} />)}</span>}
      {check.lines.map((line) => <span key={line} class={check.failed ? "t-bad" : undefined}>{line}</span>)}
    </span></div>}
  </>;
}

function Rest({ story, record, column, ideas, now, work }) {
  const idea = column === "inbox";
  if (story.failed) return <p class="qfail" role="alert">Could not read the story. <button type="button" class="act" onClick={story.retry}>Try again</button></p>;
  if (!story.data) return <Waiting rows={3} aria-hidden="true" />;
  const steps = story.data.checklist || [], parts = record.parts || [], last = [...(story.data.log || [])].sort((a, b) => (Date.parse(a.at) || 0) - (Date.parse(b.at) || 0)).at(-1);
  const open = column === "merge" ? record.open : 0;
  const current = work ? steps.findIndex((step) => !step.done) : -1;
  const done = (list) => `${list.filter((one) => one.done).length} of ${list.length} done`;
  return <>
    {idea && story.data.details && <><Head name="Text" /><p class="say2 whole">{story.data.details}</p></>}
    {steps.length > 0 && <><Head name="Steps" count={done(steps)} note={open ? `the merge waits for ${open === 1 ? "it" : open === 2 ? "both" : `all ${open}`}` : ""} />
      {steps.map((step, at) => <Line key={at} done={step.done} work={at === current} text={step.text} />)}</>}
    {parts.length > 0 && <><Head name="Parts" count={done(parts)} />{parts.map((part, at) => <Line key={at} done={part.done} text={part.text} />)}</>}
    {ideas.length > 0 && <><Head name="Ideas" count={String(ideas.length)} />{ideas.map((idea) => {
      const days = Math.floor((now - Date.parse(idea.addedAt)) / DAY);
      return <a class="kpr" key={idea.id} href={`/story/${idea.id}`}><Glyph stage="inbox" /><span title={idea.title}>{titleOf(idea)}</span>{days >= 0 && <em>{days} d</em>}</a>;
    })}</>}
    {last && <><Head name="Last event" />
      <p class="say2">{last.text || last.why || last.type || last.kind}</p>
      <p class="by">{[last.by === "you" ? "You" : last.by, ago(last.at, now)].filter(Boolean).join(", ")}</p></>}
  </>;
}

export function QuickLook({ open, onOpen, meta, rows, clock, askOf, onPicture }) {
  const [style, setStyle] = useState(null), box = useRef(null);
  const close = useKeys(open, onOpen, rows, box);
  const row = open ? open.row || rows[open.id] : null;
  const story = useStory(row ? row.id : null, row?.updatedAt);
  // a finished story's "After" pictures come with its story, newest first
  const pictures = !row ? [] : picturesOf(row.finished ? { pictures: (story.data?.row?.pictures || []).filter((one) => String(one.label ?? "").startsWith("After")) } : row);
  const at = pictures.length ? Math.max(0, Math.min(open.picture || 0, pictures.length - 1)) : 0;
  const slim = !pictures.length;
  useLayoutEffect(() => {
    if (!row) return undefined;
    const line = elOf(open), place = () => setStyle(placeBeside(line, box.current, slim));
    if (open.moved) line?.scrollIntoView?.({ block: "nearest", inline: "nearest" }); // the columns move only for the arrow keys
    line?.setAttribute("data-lit", "");
    place();
    box.current?.focus({ preventScroll: true });
    window.addEventListener("resize", place); // a smaller window moves it back inside
    const off = () => { line?.removeAttribute("data-lit"); window.removeEventListener("resize", place); };
    if (typeof ResizeObserver === "undefined") return off;
    const sized = new ResizeObserver(place); // it grows as its story and its words arrive: it stands by its final height
    sized.observe(box.current);
    return () => { off(); sized.disconnect(); };
  }, [row?.id, open?.el, slim]);
  useLayoutEffect(() => { const el = box.current; return el ? () => leave(el) : undefined; }, [Boolean(row)]); // its way out
  // an arrow past either end leaves the picture where it is
  useLayoutEffect(() => { if (open && (!row || open.picture !== at)) onOpen(row ? { ...open, picture: at } : null); }, [open?.picture, pictures.length, Boolean(row)]);
  if (!row) return null;
  const said = (row.finished && story.data?.row) || row; // a finished story's own words, once read
  const record = meta.views?.[row.id] || {}, column = stageOfRow(meta, row), idea = column === "inbox";
  const title = idea ? bare(said.title) : said.short || said.title; // whole; the style cuts it
  const known = (meta.columns || []).find((one) => one.id === column);
  const pr = row.link?.pr || said.link?.pr, place = record.place, second = [pr && `PR ${pr}`, row.route?.path === "risky" && "security"].filter(Boolean).join(" · ");
  const ideas = Object.values(rows).filter((one) => stageOfRow(meta, one) === "inbox" && Number(one.from) === row.id);
  const track = record.track?.name || story.data?.track;
  const picture = pictures[at];
  const work = workersOf(meta, row.id).length > 0;
  return (
    <div class={slim ? "kq slim" : "kq"} data-look data-rise role="dialog" aria-label={`Quick look: ${title}`} tabindex={-1} ref={box} style={style || undefined}>
      <div class="qh">{column === "done" ? <span class="x-m ok" role="img" aria-label="Done">✓</span> : column && <Glyph stage={column} />}
        <span class="b"><span title={said.title}>{title}</span>
          <span class="qsub"><span>#{row.id}{column && ` · ${idea ? "Idea" : stageWord(known || { id: column })}`}</span>
            {!idea && <span class={track ? "ktr" : "ktr none"}><Icon name="flag" size={13} /><span>{track || "No track"}</span></span>}
            {place && !idea && <b class={place === 1 ? "kchip next" : "kchip"}>{place === 1 ? "Next" : ordinal(place)} in plan</b>}</span>
          {second && <span>{second}</span>}
        </span>
        <button type="button" class="act" onClick={close}><Icon name="x" size={14} />Close</button>
      </div>
      <div class="qb">
        {picture && <div class="qp">
          <PictureStrip pictures={pictures} at={at} onAt={(n) => onOpen({ ...open, picture: n })} onOpen={(n) => onPicture?.(pictures, n)} />
          <div class="qn"><span><b>{picture.name}</b></span><span>{at + 1} of {pictures.length}</span></div>
        </div>}
        <div class="qs">
          <Now meta={meta} row={row} record={record} column={column} askOf={askOf} />
          <Rest story={story} record={record} column={column} ideas={ideas} now={clock} work={work} />
        </div>
      </div>
      <div class="qf"><span>Esc closes, ← → ↑ ↓ cards</span>
        <a class="act" data-look-open href={`/story/${row.id}`} onClick={() => queueMicrotask(() => onOpen(null))}>Open story <kbd>Enter</kbd></a>
      </div>
    </div>
  );
}
