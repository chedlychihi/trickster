// The sections of tab Story (value 5, #1186): Details, the stories put into this one, the last check and the note.
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import { githubLink } from "../shared/markdown.js";
import { Markdown } from "../shared/Markdown.jsx";
import { checkOf } from "../board/card-model.js";
import { Group } from "./Group.jsx";
import { clockOf, dayOf } from "./Now.jsx";

const CLOSED = 264; // px: Details closes at this height

export function Details({ text, notes }) {
  const box = useRef(null), [long, setLong] = useState(false), [open, setOpen] = useState(false), [builders, setBuilders] = useState(false);
  useLayoutEffect(() => { setLong(box.current?.scrollHeight > CLOSED); }, [text]);
  return <section class="story-card" data-win-details><Group title="Details" />
    <div ref={box} class={long && !open ? "story-clip" : undefined}><Markdown text={text} /></div>
    {long && <button type="button" class="story-more" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? "Show less" : "Show all"}</button>}
    {notes && <button type="button" class="story-more" aria-expanded={builders} onClick={() => setBuilders(!builders)}>Notes for the builders</button>}
    {notes && builders && <Markdown text={notes} />}
  </section>;
}

function Other({ one }) {
  const [open, setOpen] = useState(false);
  return <div class="story-other" data-other={one.id}>
    <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}><i aria-hidden="true">›</i><span>{one.title}</span><small>#{one.id}</small></button>
    {open && <Markdown text={one.text || "No text."} />}
  </div>;
}
export const Others = ({ list = [] }) => list.length > 0 && <section class="story-card" data-others><Group title="From other stories" count={list.length} />
  {list.map((one) => <Other key={one.id} one={one} />)}
</section>;

export function LastCheck({ check }) {
  if (!check) return null;
  const passed = check.state === "passed", red = check.state === "failed", github = check.from === "github";
  const to = check.run ? `/checks?run=${encodeURIComponent(check.run)}` : githubLink(check.url);
  const words = passed ? (check.all ? `${check.done} of ${check.all} passed` : "Passed") : checkOf({ check }).lines[0];
  const when = [github ? "GitHub" : "on this PC", dayOf(check.at), clockOf(check.at)].filter(Boolean).join(", ");
  return <section class="story-card" data-win-last-check><Group title="Last check" />
    <a class="story-check" href={to || "/checks"}><span class={`x-m ${passed ? "ok" : red ? "bad" : "work"}`} aria-hidden="true">{passed ? "✓" : red ? "✕" : ""}</span><span><b>{words}</b><small>{when}</small></span><i aria-hidden="true">›</i></a>
  </section>;
}

export const Note = ({ note }) => note && <section class="story-card" data-win-notes><Group title="Note" />
  <Markdown text={note.text} /><small class="story-when">{[note.by, dayOf(note.at), clockOf(note.at)].filter(Boolean).join(" · ")}</small>
</section>;
