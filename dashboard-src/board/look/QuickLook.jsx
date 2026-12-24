// Quick look (docs/specs/board-cards.md, "Quick look"; drawings board-cards-2 and -parts; #965): a preview beside a card, read only.
// Space opens it for the focused card, else the one under the pointer; the Board behind it stays usable. `Board.jsx` holds what is
// open ({ id, picture }) and hands `onOpen` out, so another section can open it on a given picture.
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { Glyph, Icon } from "../../shared/Icon.jsx";
import { Box } from "../Box.jsx";
import { checkOf, needOf, askedOf, ordinal, picturesOf, workersOf } from "../card-model.js";
import { ago, plural, stageWord, titleOf } from "../../shared/words.js";
import { bare } from "../../shared/title.js";
import { stageOfRow } from "../data.js";

const CONTROL = "input,textarea,select,button,summary,[contenteditable]";
const FIELD = "input,textarea,select,[contenteditable]";
const DAY = 86400000, GAP = 12;
const CARD = "[data-card],[data-idea]"; // an idea's line opens it too
const cardEl = (id) => document.querySelector(`[data-card="${id}"],[data-idea="${id}"],[data-done-card="${id}"]`);
const idOf = (el) => el?.getAttribute("data-card") ?? el?.getAttribute("data-idea") ?? null;

/** The keys and clicks that open, move and close it; `open` and `onOpen` are Board's */
function useKeys(open, onOpen, full, setFull, box) {
  const now = useRef({});
  now.current = { open, full };
  const hovered = useRef(null);
  const close = () => {
    const card = cardEl(now.current.open.id);
    setFull(false);
    onOpen(null);
    (card?.matches("a") ? card : card?.querySelector("a"))?.focus({ preventScroll: true });
  };
  useLayoutEffect(() => {
    const over = (event) => { hovered.current = idOf(event.target.closest?.(CARD)); };
    const down = (event) => { if (now.current.open && !box.current?.contains(event.target)) { setFull(false); onOpen(null); } };
    const key = (event) => {
      const { open, full } = now.current, target = event.target;
      if (event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented) return;
      const take = () => { event.preventDefault(); event.stopPropagation(); };
      const control = target.closest?.(CONTROL);
      if (!open) {
        if (event.key !== " " || control) return;
        const own = idOf(target.closest?.(CARD));
        const id = own ?? hovered.current;
        // another link keeps its own Space
        if (id == null || (own == null && target.closest?.("a")) || !cardEl(id) || cardEl(id).closest("[inert]")) return;
        take();
        onOpen({ id: Number(id), picture: 0 });
        return;
      }
      if (target.closest?.(FIELD)) return;
      if (event.key === "Escape") { take(); if (full) setFull(false); else close(); return; }
      if (control) return; // Space and Enter on a button are the button's
      if (event.key === " ") { take(); close(); return; }
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        take();
        onOpen({ ...open, picture: open.picture + (event.key === "ArrowLeft" ? -1 : 1) });
      } else if (event.key === "ArrowUp" || event.key === "ArrowDown") {
        const card = cardEl(open.id), cards = [...(card?.closest("[data-column]")?.querySelectorAll(CARD) || [])];
        const next = cards[cards.indexOf(card) + (event.key === "ArrowUp" ? -1 : 1)];
        take();
        if (next) { setFull(false); onOpen({ id: Number(idOf(next)), picture: 0 }); }
      } else if (event.key === "Enter" && !target.closest?.("a")) { take(); box.current?.querySelector("[data-look-open]")?.click(); }
    };
    document.addEventListener("pointerover", over);
    document.addEventListener("pointerdown", down);
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("pointerover", over); document.removeEventListener("pointerdown", down); document.removeEventListener("keydown", key); };
  }, []);
  return close;
}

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

/** Where it stands: beside the card on the side with more room, else at the window's edge */
function placeBeside(card, el, slim) {
  if (!card?.getBoundingClientRect || !el) return null;
  const at = card.getBoundingClientRect(), wide = window.innerWidth, high = window.innerHeight;
  const right = wide - at.right - 2 * GAP, left = at.left - 2 * GAP, room = Math.max(right, left);
  const width = slim ? Math.min(388, wide - 2 * GAP) : Math.min(1240, wide - 2 * GAP, Math.max(860, room));
  const x = right >= left ? at.right + GAP : at.left - GAP - width;
  return { width: `${width}px`, left: `${Math.min(Math.max(GAP, x), wide - width - GAP)}px`, top: `${Math.max(GAP, Math.min(at.top, high - el.offsetHeight - GAP))}px` };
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
  if (!story.data) return <div aria-hidden="true"><i class="sk" /><i class="sk" /><i class="sk" /></div>;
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

export function QuickLook({ open, onOpen, meta, rows, clock, askOf }) {
  const [full, setFull] = useState(false), [style, setStyle] = useState(null), box = useRef(null);
  const [broken, setBroken] = useState(""); // the picture that could not be read
  const close = useKeys(open, onOpen, full, setFull, box);
  const row = open ? open.row || rows[open.id] : null;
  const story = useStory(row ? row.id : null, row?.updatedAt);
  // a finished story's "After" pictures come with its story, newest first
  const pictures = !row ? [] : picturesOf(row.finished ? { pictures: (story.data?.row?.pictures || []).filter((one) => String(one.label ?? "").startsWith("After")) } : row);
  const at = pictures.length ? Math.max(0, Math.min(open.picture || 0, pictures.length - 1)) : 0;
  const slim = !pictures.length;
  useLayoutEffect(() => {
    if (!row) return undefined;
    const card = cardEl(row.id), place = () => setStyle(full ? null : placeBeside(card, box.current, slim));
    card?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
    place();
    box.current?.focus({ preventScroll: true });
    window.addEventListener("resize", place); // a smaller window moves it back inside
    const off = () => window.removeEventListener("resize", place);
    if (typeof ResizeObserver === "undefined") return off;
    const sized = new ResizeObserver(place); // it grows as its story and its words arrive: it stands by its final height
    sized.observe(box.current);
    return () => { off(); sized.disconnect(); };
  }, [row?.id, full, slim]);
  // an arrow past either end leaves the picture where it is
  useLayoutEffect(() => { if (open && (!row || open.picture !== at)) onOpen(row ? { ...open, picture: at } : null); }, [open?.picture, pictures.length, Boolean(row)]);
  if (!row) return null;
  const record = meta.views?.[row.id] || {}, column = stageOfRow(meta, row), idea = column === "inbox";
  const title = idea ? bare(row.title) : row.short || row.title; // whole; the style cuts it
  const known = (meta.columns || []).find((one) => one.id === column);
  const place = record.place, second = [row.link?.pr && `PR ${row.link.pr}`, row.route?.path === "risky" && "security"].filter(Boolean).join(" · ");
  const ideas = Object.values(rows).filter((one) => stageOfRow(meta, one) === "inbox" && Number(one.from) === row.id);
  const picture = pictures[at];
  const work = workersOf(meta, row.id).length > 0;
  const move = (by) => onOpen({ ...open, picture: at + by });
  const bar = picture && <div class="qn"><span><b>{picture.name}</b></span>
    <button type="button" class="act big" onClick={() => setFull(!full)}><Icon name="expand" size={13} />{full ? "Back" : "Full size"}</button>
    <span>{at + 1} of {pictures.length}</span>
    <button type="button" class="act" aria-label="Previous picture" onClick={() => move(-1)}><span class="turn"><Icon name="right" size={14} /></span></button>
    <button type="button" class="act" aria-label="Next picture" onClick={() => move(1)}><Icon name="right" size={14} /></button>
  </div>;
  return (
    <div class={["kq", slim && "slim", full && "full"].filter(Boolean).join(" ")} data-look role="dialog" aria-label={`Quick look: ${title}`} tabindex={-1} ref={box} style={style || undefined}>
      <div class="qh">{column && <Glyph stage={column} />}
        <span class="b"><span title={row.title}>{title}</span>
          <span class="qsub"><span>#{row.id}{column && ` · ${idea ? "Idea" : stageWord(known || { id: column })}`}</span>
            {!idea && <span class={record.track ? "ktr" : "ktr none"}><Icon name="flag" size={13} /><span>{record.track?.name || "No track"}</span></span>}
            {place && !idea && <b class={place === 1 ? "kchip next" : "kchip"}>{place === 1 ? "Next" : ordinal(place)} in plan</b>}</span>
          {second && <span>{second}</span>}
        </span>
        <button type="button" class="act" onClick={close}><Icon name="x" size={14} />Close</button>
      </div>
      {full && picture ? <div class="kfull">{bar}<img src={picture.src} alt={picture.name} onClick={() => setFull(false)} /></div> : <div class="qb">
        {picture && <div class="qp">{broken === picture.src ? <span class="no">Could not read the picture</span>
          : <span class="frame"><img src={picture.src} alt={picture.name} onClick={() => setFull(true)} onError={() => setBroken(picture.src)} /></span>}{bar}</div>}
        <div class="qs">
          <Now meta={meta} row={row} record={record} column={column} askOf={askOf} />
          <Rest story={story} record={record} column={column} ideas={ideas} now={clock} work={work} />
        </div>
      </div>}
      <div class="qf"><span><kbd>Space</kbd>closes</span>{pictures.length > 1 && <span><kbd>←</kbd><kbd>→</kbd>pictures</span>}{!row.finished && <span><kbd>↑</kbd><kbd>↓</kbd>cards</span>}
        <a class="act" data-look-open href={`/story/${row.id}`} onClick={() => queueMicrotask(() => onOpen(null))}>Open story <kbd>Enter</kbd></a>
      </div>
    </div>
  );
}
