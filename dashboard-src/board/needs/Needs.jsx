// What needs the owner, first on the Board (docs/specs/new-dashboard.md, value 3; dash-1, dash-8, dash-9, dash-13): the server's one list,
// one row a thing, longest wait first, each opening in place. While an answer is held (8 s) its line stays and the count already is the new one; the
// columns stay until the page has settled once. One line says why the answers are off (no key, or no connection).
import { NeedRow } from "./NeedRow.jsx";
import { plural, titleOf } from "../../shared/words.js";
import { Section, Segments, HeadSign, Tiles } from "../Section.jsx";
import { useContext } from "preact/hooks";
import { StoryLine } from "../../shared/StoryLine.jsx";
import { sayOf, waitsFor, withWait, VERBS } from "./say.js";
import { CutList } from "../../shared/Foot.jsx";
import { useHeight } from "../sizes.js";

/** "1 answer, 1 look": what kind of work waits */
const kindsOf = (items) => {
  const words = items.map((item) => (VERBS[item.need.kind] || item.need.kind).toLowerCase());
  return [...new Set(words)].map((word) => plural(words.filter((one) => one === word).length, word)).join(", ");
};

export function Needs({ items, queue, off, why, open, windowId, clock }) {
  const size = useHeight("needs"), editing = useContext(Tiles)?.editing;
  if (!items.length && !editing) return null; // nothing waits: no section, the head says so; while editing its head stays
  const first = items[0];
  const lead = first && <StoryLine line={false} id={first.need.id ?? null} title={first.row ? titleOf(first.row) : "A check is red"} full={first.row?.title}
    lead={<HeadSign><span class="x-m you" role="img" aria-label="Waits for you">!</span></HeadSign>} facts={[first.need.id != null && `#${first.need.id}`, withWait(first.need.kind === "proposal" ? plural(first.need.count || 1, "proposal") : sayOf(first), waitsFor(first.need.since, clock))]} />;
  return (
    <Section name="needs" title="Needs you" data-needs
      answer={<span class="t-you"><span data-count="needs">{open}</span> waiting</span>}
      bar={<Segments tones={Array.from({ length: open }, () => "you")} />} caption={kindsOf(items)} lead={{ closed: lead }} size={items.length ? size : undefined}>
      {items.length > 0 && <div class="needs">
        {why ? <p class="why" data-why>{why}</p> : null}
        <CutList count={items.length} sized={size.h !== null}>
          {items.map((item) => <NeedRow key={item.need.kind + (item.need.id ?? item.need.run)} item={item} entry={queue.get(item.need.id)} queue={queue} off={off} clock={clock} hideUndo={item.need.id === windowId} />)}
        </CutList>
      </div>}
    </Section>
  );
}
