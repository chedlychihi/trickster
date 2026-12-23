// The open Plan's tiles (docs/specs/plan-panel.md, values 5 and 6): what waits and what drifted, live from /api/state. A tile is a
// header, a count and one list. Every text of a story is drawn as text.
import { Head } from "../../shared/Head.jsx";
import { Glyph } from "../../shared/Icon.jsx";
import { Copy } from "../../shared/Copy.jsx";
import { Left } from "../../shared/Left.jsx";
import { Homeless } from "../../shared/Triage.jsx";
import { titleOf } from "../../shared/title.js";
import { ago } from "../../shared/words.js";
import { PrLink, StoryRow } from "./StoryRow.jsx";
import { sayOf, askOf, VERBS } from "../needs/say.js";

// one table: the gap kinds in their order, their head and what a row's second line says
const GAPS = {
  "merged-not-done": ["Merged, but not done", (row) => row?.link?.pr && `PR ${row.link.pr}`],
  "outside-batch": ["Outside the batch", () => "worked on outside the open batch"],
  "no-description": ["No description", () => "has no description"],
};
const replaces = /<[^>]*>/;

function Tile({ name, icon, tone, title, label, count, children }) {
  return <section class="plan-tile" data-tile={name} data-tone={count ? tone : undefined}>
    <Head icon={icon} boxed={tone} title={title} count={label} action={<b class="plan-tile-count" data-tile-count>{count}</b>} />
    <div class="plan-tile-list">{children}</div>
  </section>;
}

const nameOf = (row, fallback) => ({ title: row ? titleOf(row) : fallback, full: row?.title || row?.short || fallback });

function NeedLine({ item, queue }) {
  const { need } = item, id = need.id;
  if (need.kind === "homeless") return <div class="plan-row"><Homeless count={need.count} /></div>;
  const entry = id != null ? queue.get(id) : null, failed = entry?.state === "failed", answered = entry && !failed;
  const number = id != null && <i>#{id}</i>;
  const href = need.kind === "codex" && need.address ? need.address : need.kind === "check" ? "/runs" : `/story/${id}`;
  const end = !answered ? <a class="btn" data-small href={href}>{VERBS[need.kind]}</a>
    : entry.state === "held" ? <span class="need-undo"><button type="button" data-undo onClick={() => queue.undo(id)}>Undo</button><Left due={entry.due} /></span> : <span class="when">Sent</span>;
  const facts = failed ? [<span class="err" data-reason title={entry.reason}>{entry.reason}</span>] : [number, answered ? `Answered: ${entry.said}` : sayOf(item)];
  return <StoryRow {...nameOf(item.row, "A check is red")} facts={facts} tip={failed ? undefined : answered ? entry.said : askOf(item)} end={end} />;
}

const More = ({ total, shown }) => total > shown && <p class="plan-tile-more">and {total - shown} more</p>;

export function DetoursTile({ rows, total }) {
  return <Tile name="detours" icon="branch" tone="violet" title="Detours" count={total}>
    {rows.length ? <ul class="plan-detours">{rows.map((one) => <li key={one.id}><StoryRow title={one.short} full={one.title} facts={[<i>#{one.id}</i>, one.why]} tip={one.why} /></li>)}</ul> : <p class="plan-tile-empty">No detours</p>}
    <More total={total} shown={rows.length} />
  </Tile>;
}

export function DoneTile({ rows, total, merged, clock }) {
  const label = merged > 0 ? (merged === total ? "all merged" : `${merged} merged`) : null;
  return <Tile name="done" icon="done" tone="green" title="Done this batch" label={label} count={total}>
    {rows.length ? rows.map((one) => <StoryRow key={one.id} kind="plan-done-row" lead={<Glyph stage="done" />} title={one.short} full={one.title}
      facts={[<i>#{one.id}</i>, one.pr && <PrLink pr={one.pr} url={one.prUrl} />, ago(one.at, clock)]} />) : <p class="plan-tile-empty">Nothing finished yet</p>}
    <More total={total} shown={rows.length} />
  </Tile>;
}

export function NeedsTile({ items, open, queue }) {
  return <Tile name="needs" icon="alert" tone="amber" title="Needs you" count={open}>
    {items.length ? items.map((item) => <NeedLine key={item.need.kind + (item.need.id ?? item.need.run)} item={item} queue={queue} />) : <p class="plan-tile-empty">Nothing needs you</p>}
  </Tile>;
}

function GapGroup({ gap, items }) {
  const [head, lineOf] = GAPS[gap] || [gap, () => gap];
  const { command } = items[0].need;
  // the same for all: one box under the head. A command that names a story number is that story's own, under its row
  const shared = Boolean(command) && items.every((item) => item.need.command === command) && (items.length > 1 || !/\s\d+(\s|$)/.test(command));
  // one note in the 48px head: the warning stands instead of the count, so it is never cut
  const note = items.some((item) => replaces.test(item.need.command || "")) ? "Replace the <…> words first"
    : shared && (items.length > 1 ? `one command clears all ${items.length}` : "one command clears it");
  return <div data-gap-group={gap}>
    <div class="plan-group"><b>{head} · {items.length}</b>{note && <span title={note}>{note}</span>}</div>
    {shared && <Copy text={command} line />}
    {items.map(({ need, row }) => <div key={need.id} data-gap={gap}>
      <StoryRow {...nameOf(row, `#${need.id}`)} facts={[<i>#{need.id}</i>, lineOf(row)]} tip={lineOf(row)} />
      {!shared && need.command && <Copy text={need.command} line />}
    </div>)}
  </div>;
}

export function DriftTile({ gaps }) {
  const kinds = [...new Set([...Object.keys(GAPS), ...gaps.map((item) => item.need.gap)])];
  return <Tile name="drift" icon="triangle" tone="red" title="Drift" count={gaps.length}>
    {gaps.length ? kinds.map((gap) => {
      const items = gaps.filter((item) => item.need.gap === gap);
      return items.length > 0 && <GapGroup key={gap} gap={gap} items={items} />;
    }) : <p class="plan-tile-empty">Zero gaps is the normal case.</p>}
  </Tile>;
}
