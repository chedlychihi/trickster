// One section of the board (docs/specs/board-look.md, "Section header"): name over answer, a bar with its caption, and the story behind
// the first count; it opens in place and stays as it was left. A header leaves out what it has no data for.
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { keepFold } from "../shared/keep.js";
import { Icon } from "../shared/Icon.jsx";
import { Splitter } from "./Splitter.jsx";

const SIGNS = {
  needs: <><path d="M2 9.5 4 3h8l2 6.5V13H2z" /><path d="M2 9.5h3.5L6.5 11h3l1-1.5H14" /></>,
  checks: <><path d="M8 1.8 13 3.6v4.1c0 3.2-2.1 5.3-5 6.5-2.9-1.2-5-3.3-5-6.5V3.6z" /><path d="m5.8 7.9 1.6 1.6 2.9-3" /></>,
  agents: <><rect x="2.5" y="5" width="11" height="8.5" rx="2" /><path d="M8 5V2.5M6 9h.01M10 9h.01M1 9v1.5M15 9v1.5" /></>,
  done: <path d="M8 1.8 13.6 4.9v6.2L8 14.2l-5.6-3.1V4.9zM2.4 4.9 8 8l5.6-3.1M8 8v6.2" />,
  plan: <path d="M1.8 3.8 6 2.2l4 1.6 4.2-1.6v10L10 13.8 6 12.2l-4.2 1.6zM6 2.2v10M10 3.8v10" />,
  reports: <path d="M1.8 4a1 1 0 0 1 1-1h3.4l1.5 1.7h5.5a1 1 0 0 1 1 1V12a1 1 0 0 1-1 1H2.8a1 1 0 0 1-1-1z" />,
};

/** The sign at a head's right: one part, one size, one axis (#1316) */
export const HeadSign = ({ children, ...attrs }) => <span class="h-kind h-sign" {...attrs}>{children}</span>;

/** The header's bar: one segment an item up to 20, above that one bar by tone */
export function Segments({ tones }) {
  if (tones.length <= 20) return <span class="h-segs">{tones.map((tone, at) => <i key={at} data-tone={tone} />)}</span>;
  return <span class="h-share">{[...new Set(tones)].map((tone) => <i key={tone} data-tone={tone} style={{ flex: tones.filter((one) => one === tone).length }} />)}</span>;
}

/** `strip` keeps the name an open state was kept under before the sections; `size` draws the lower edge's grip */
export function Section({ name, title, answer, bar, caption, lead, red, inert, strip, size, sizeSay, unit, onOpen, foldRef, children, ...attrs }) {
  const own = useRef(null), ref = foldRef || own, [open, setOpen] = useState(false);
  useLayoutEffect(() => {
    const details = ref.current;
    const toggle = () => { setOpen(details.open); onOpen?.(details.open); };
    details.addEventListener("toggle", toggle);
    keepFold(details);
    setOpen(details.open);
    if (details.open) onOpen?.(true);
    return () => details.removeEventListener("toggle", toggle);
  }, []);
  return (
    <details {...attrs} class="s4" data-section={name} data-strip={strip ? name : undefined} data-fold={`${strip ? "strip" : "section"}-${name}`} data-red={red ? "" : undefined} data-inert={inert ? "" : undefined} ref={ref}>
      <summary onClick={inert ? (event) => event.preventDefault() : undefined}>
        <span class="h-c"><Icon name="right" size={14} /></span>
        <span class="h-i"><svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">{SIGNS[name]}</svg></span>
        <span class="b h-id"><span>{title}</span><span>{answer}</span></span>
        <span class="h-mid">{bar}{caption && <span>{caption}</span>}</span>
        <span class="h-lead">{open ? lead?.open : lead?.closed}</span>
      </summary>
      <div class={`s-body k-${name}`}>{children}</div>
      {size && size.max > 0 && <Splitter size={size} label={`Height of ${title}`} say={sizeSay} unit={unit} />}
    </details>
  );
}
