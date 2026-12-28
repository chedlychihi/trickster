// One section of the board (docs/specs/board-look.md, "Section header"): name over answer, a bar with its caption, and the story behind
// the first count; it opens in place and stays as it was left. A header leaves out what it has no data for.
import { createContext } from "preact";
import { useContext, useLayoutEffect, useRef, useState } from "preact/hooks";
import { Opener } from "../shared/Opener.jsx";
import { Corner, Splitter } from "./Splitter.jsx";
import { widen } from "./layout.js";
import { bodyHeights, watch } from "../shared/measured.js";
import { mark } from "../shared/wheel.js";
import { clamp, keepLayout, savedLayout } from "./sizes.js";

const perColumn = (grip) => (grip.parentElement?.offsetWidth || 1200) / 12; // px
const LOW = 102, STEP = 16; // px: the smallest set height, one arrow key

const SIGNS = {
  needs: <><path d="M2 9.5 4 3h8l2 6.5V13H2z" /><path d="M2 9.5h3.5L6.5 11h3l1-1.5H14" /></>,
  checks: <><path d="M8 1.8 13 3.6v4.1c0 3.2-2.1 5.3-5 6.5-2.9-1.2-5-3.3-5-6.5V3.6z" /><path d="m5.8 7.9 1.6 1.6 2.9-3" /></>,
  agents: <><rect x="2.5" y="5" width="11" height="8.5" rx="2" /><path d="M8 5V2.5M6 9h.01M10 9h.01M1 9v1.5M15 9v1.5" /></>,
  done: <path d="M8 1.8 13.6 4.9v6.2L8 14.2l-5.6-3.1V4.9zM2.4 4.9 8 8l5.6-3.1M8 8v6.2" />,
  plan: <path d="M1.8 3.8 6 2.2l4 1.6 4.2-1.6v10L10 13.8 6 12.2l-4.2 1.6zM6 2.2v10M10 3.8v10" />,
};

/** The tiled board (docs/specs/board-tiles.md): where each tile stands. Outside the Board there is none */
export const Tiles = createContext(null);
/** A tile's place, as CSS variables of the board's grid */
export const placed = (at) => at && { "--row": at.row, "--col": at.col, "--span": at.span };

const NAMES = { needs: "Needs you", checks: "Checks", agents: "Agents and reports", plan: "Plan", done: "Done", columns: "Columns" };
export const nameOf = (id) => NAMES[id];
/** The six dots, there only while editing: they take the focus, the arrow keys move the tile */
export function Grip({ id }) {
  const tiles = useContext(Tiles);
  if (!tiles?.editing) return null;
  return <button type="button" class="tile-grip" data-tile-move={id} aria-label={`Move ${nameOf(id)}`} onKeyDown={(event) => tiles.key(id, event)}>
    <svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor" aria-hidden="true">{[4, 8, 12].flatMap((y) => [6, 10].map((x) => <circle key={`${x}:${y}`} cx={x} cy={y} r="1.3" />))}</svg>
  </button>;
}

/** The sign at a head's right: one part, one size, one axis (#1316) */
export const HeadSign = ({ children, ...attrs }) => <span class="h-kind h-sign" {...attrs}>{children}</span>;

/** The header's bar: one segment an item up to 20, above that one bar by tone */
export function Segments({ tones }) {
  if (tones.length <= 20) return <span class="h-segs">{tones.map((tone, at) => <i key={at} data-tone={tone} />)}</span>;
  return <span class="h-share">{[...new Set(tones)].map((tone) => <i key={tone} data-tone={tone} style={{ flex: tones.filter((one) => one === tone).length }} />)}</span>;
}

/** `strip` keeps the name an open state was kept under before the sections; `size` draws the lower edge's grip */
export function Section({ name, title, answer, bar, caption, lead, red, inert, strip, size, onOpen, foldRef, children, ...attrs }) {
  const [open, setOpen] = useState(false), [drawn, setDrawn] = useState({ now: 0, max: 0 });
  const body = useRef(null), h = size?.h ?? null, tiles = useContext(Tiles), at = tiles?.at[name];
  useLayoutEffect(() => {
    const box = body.current;
    if (!box || !size) return undefined;
    const measure = () => {
      if (h !== null || box.hasAttribute("data-wheel")) mark(box); // a set height scrolls: the fade's mark and the Tab stop
      const next = bodyHeights(box);
      setDrawn((was) => (was.now === next.now && was.max === next.max ? was : next));
    };
    measure();
    const unwatch = watch([box, ...box.children], measure);
    globalThis.addEventListener?.("resize", measure);
    return () => { unwatch?.(); globalThis.removeEventListener?.("resize", measure); };
  });
  const limit = (px) => clamp(px, LOW, drawn.max || px);
  const edge = { value: limit(h ?? drawn.now), min: LOW, max: drawn.max, reset: size?.reset,
    set: (next, keep) => size.set(next === null ? null : limit(next), keep) };
  // the corner, a trial: height and both widths in one write, so one Undo step
  const cancel = () => { size.set(null, false); tiles.draft(null); };
  const corner = (side) => (dx, dy, from, keep) => {
    const px = dy && drawn.max > LOW ? limit(from + dy) : null; // a short section keeps its height
    const made = widen(savedLayout(), side === "right" ? name : at.left, Math.round(dx / perColumn(body.current.closest(".s4"))))
      .map((one) => (one.id === name && px !== null ? { ...one, h: px } : one));
    if (!keep) { if (px !== null) size.set(px, false); return tiles.draft(made, { id: side === "right" ? name : at.left, side }); }
    keepLayout(made);
    cancel();
  };
  const corners = tiles?.editing && size ? ["left", "right"].filter((side) => at?.[side]) : [];
  const beside = tiles?.editing && at?.right ? tiles.line(name) : null;
  return <><Opener {...attrs} keep class="s4" style={placed(at)} data-section={name} data-strip={strip ? name : undefined} fold={`${strip ? "strip" : "section"}-${name}`}
    data-set={h !== null ? "" : undefined} data-red={red ? "" : undefined} data-inert={inert ? "" : undefined} boxRef={foldRef} inert={inert} headClass="section-head" headProps={tiles?.editing ? tiles.head(name) : undefined} sign={!tiles?.editing} locked={tiles?.editing}
    onOpen={(value) => { setOpen(value); onOpen?.(value); }} head={<>
      <Grip id={name} />
      <span class="h-i"><svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{SIGNS[name]}</svg></span>
      <span class="b h-id"><span>{title}</span><span>{answer}</span></span>
      <span class="h-mid">{bar}{caption && <span>{caption}</span>}</span>
      <span class="h-lead">{open ? lead?.open : lead?.closed}</span>
    </>}>
    <div ref={body} class={`s-body k-${name}`} style={h === null ? undefined : { maxHeight: `${Math.max(LOW, h)}px` /* never cut to drawn.max: that is measured from this height, a loop */ }}>{children}</div>
    {size && drawn.max > LOW && <Splitter size={edge} step={STEP} label={`Height of ${title}`} />}
    {corners.map((side) => <Corner key={side} side={side} begin={() => h ?? drawn.now} move={corner(side)} cancel={cancel} />)}
  </Opener>
  {beside && <Splitter vertical size={beside.size} unit={perColumn} say={beside.say} lit={beside.lit} label={`Width of ${title} and ${nameOf(at.right)}`}
    more={{ "data-width-line": "", style: { ...placed(at), "--col": at.col + at.span, "--span": 1 } }} />}
  </>;
}
