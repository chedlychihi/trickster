// What needs the owner, first on the Board (docs/specs/new-dashboard.md, value 3; dash-1, dash-8, dash-9, dash-13): the server's one list,
// two columns of lines, each opening in place. While an answer is held (8 s) its line stays and the count already is the new one; the
// columns and heights stay until the page has settled once. One line says why the answers are off (no key, or no connection).
import { useState } from "preact/hooks";
import { NeedRow } from "./NeedRow.jsx";
import { plural, titleOf } from "../../shared/words.js";
import { Section, Segments } from "../Section.jsx";
import { StoryLine } from "../../shared/StoryLine.jsx";
import { sayOf, VERBS } from "./say.js";

const SHOWN = 4; // more than this folds behind "Show n more"

/** "1 answer, 1 look": what kind of work waits */
const kindsOf = (items) => {
  const words = items.map((item) => (item.need.kind === "homeless" ? "triage" : (VERBS[item.need.kind] || item.need.kind).toLowerCase()));
  return [...new Set(words)].map((word) => `${words.filter((one) => one === word).length} ${word}`).join(", ");
};

export function Needs({ items, queue, off, why, open, windowId }) {
  const [all, setAll] = useState(false);
  if (!items.length) return null; // nothing waits: no section, the head says so
  const shown = all ? items : items.slice(0, SHOWN);
  const rows = Math.ceil(shown.length / 2);
  const first = items.find((item) => item.need.kind !== "homeless");
  const lead = first && <StoryLine line={false} id={first.need.id ?? null} title={first.row ? titleOf(first.row) : "A check is red"} full={first.row?.title}
    lead={<span class="x-m you" role="img" aria-label="Waits for you">!</span>} facts={[first.need.id != null && `#${first.need.id}`, sayOf(first)]} />;
  return (
    <Section name="needs" title="Needs you" data-needs
      answer={<span class="t-you"><span data-count="needs">{open}</span> waiting</span>}
      bar={<Segments tones={Array.from({ length: open }, () => "you")} />} caption={kindsOf(items)} lead={{ closed: lead }}>
      <div class="needs">
        {why ? <p class="why" data-why>{why}</p> : null}
        <div class="need-grid" style={{ "--rows": rows }}>
          {shown.map((item) => <NeedRow key={item.need.kind + (item.need.id ?? item.need.run)} item={item} entry={queue.get(item.need.id)} queue={queue} off={off} hideUndo={item.need.id === windowId} />)}
        </div>
      {items.length > SHOWN && <button type="button" class="more" onClick={() => setAll(!all)}>{all ? "Show less" : `Show ${plural(items.length - SHOWN, "more", "more")}`}</button>}
      </div>
    </Section>
  );
}
