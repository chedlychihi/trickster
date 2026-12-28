// The sections of tab Story (value 5, #1186): the plain rows, the stories put into this one, the last check and the note.
import { useState } from "preact/hooks";
import { githubLink } from "../shared/markdown.js";
import { Opener } from "../shared/Opener.jsx";
import { Markdown } from "../shared/Markdown.jsx";
import { checkOf } from "../board/card-model.js";
import { Group } from "./Group.jsx";
import { clockOf, dayOf } from "./Now.jsx";

const ROWS = [["what", "What it is"], ["why", "Why"], ["how", "How it works for you"], ["changes", "What changes"]];

/** The story in plain words: a row without text is left out, with its label */
export function Details({ explain = {}, notes, built }) {
  const [builders, setBuilders] = useState(false);
  const rows = ROWS.filter(([field]) => explain[field]);
  return (rows.length > 0 || notes) && <section class="story-card" data-win-details>
    {rows.length > 0 && <dl class="story-rows">{rows.map(([field, label]) => <div key={field} data-explain={field}>
      <dt>{field === "changes" && built ? "What changed" : label}</dt><dd><Markdown text={explain[field]} /></dd>
    </div>)}</dl>}
    {notes && <Opener as="div" open={builders} onOpen={setBuilders} headClass="story-more" head="Notes for the builders"><Markdown text={notes} /></Opener>}
  </section>;
}

function Other({ one }) {
  const [open, setOpen] = useState(false);
  return <div class="story-other" data-other={one.id}>
    <Opener as="div" open={open} onOpen={setOpen} head={<><span>{one.title}</span><small>#{one.id}</small></>}><Markdown text={one.text || "No text."} /></Opener>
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
