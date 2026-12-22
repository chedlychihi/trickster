// The open Plan's tiles (docs/specs/plan-panel.md, values 5 and 6): what waits and what drifted, live from /api/state. A tile is a
// header, a count and one list. Every text of a story is drawn as text.
import { Head } from "../../shared/Head.jsx";
import { Glyph } from "../../shared/Icon.jsx";
import { Label } from "../../shared/Label.jsx";
import { Copy } from "../../shared/Copy.jsx";
import { Left } from "../../shared/Left.jsx";
import { Homeless } from "../../shared/Triage.jsx";
import { titleOf } from "../../shared/title.js";
import { PrLink, StoryRow } from "./StoryRow.jsx";
import { sayOf, askOf, VERBS } from "../data.js";

const GAPS = { "outside-batch": ["worked on outside the open batch", "outside"], "merged-not-done": ["merged, but not done", "not done"], "no-description": ["has no description", "no words"] };
const replaces = /<[^>]*>/;

function Tile({ name, icon, tone, title, count, children }) {
  return <section class="plan-tile" data-tile={name} data-tone={count ? tone : undefined}>
    <Head icon={icon} boxed={tone} title={title} action={<b class="plan-tile-count" data-tile-count>{count}</b>} />
    <div class="plan-tile-list">{children}</div>
  </section>;
}

const nameOf = (row, fallback) => ({ title: row ? titleOf(row) : fallback, full: row?.title || row?.short || fallback });

function NeedLine({ item, queue }) {
  const { need } = item, id = need.id;
  if (need.kind === "homeless") return <div class="plan-row"><Homeless count={need.count} /></div>;
  const entry = id != null ? queue.get(id) : null, failed = entry?.state === "failed", answered = entry && !failed;
  const number = id != null && `#${id}`;
  const href = need.kind === "codex" && need.address ? need.address : need.kind === "check" ? "/runs" : `/story/${id}`;
  const end = !answered ? <a class="btn" data-small href={href}>{VERBS[need.kind]}</a>
    : entry.state === "held" ? <span class="need-undo"><button type="button" data-undo onClick={() => queue.undo(id)}>Undo</button><Left due={entry.due} /></span> : <span class="when">Sent</span>;
  const facts = failed ? [<span class="err" data-reason title={entry.reason}>{entry.reason}</span>] : [number, answered ? `Answered: ${entry.said}` : sayOf(item)];
  return <StoryRow {...nameOf(item.row, "A check is red")} facts={facts} tip={failed ? undefined : answered ? entry.said : askOf(item)} end={end} />;
}

const More = ({ total, shown }) => total > shown && <p class="plan-tile-more">and {total - shown} more</p>;

export function DetoursTile({ rows, total }) {
  return <Tile name="detours" icon="branch" tone="violet" title="Detours" count={total}>
    {rows.length ? <ul class="plan-detours">{rows.map((one) => <li key={one.id}><StoryRow title={one.short} facts={[`#${one.id}`, one.why]} tip={one.why} /></li>)}</ul> : <p class="plan-tile-empty">No detours</p>}
    <More total={total} shown={rows.length} />
  </Tile>;
}

export function DoneTile({ rows, total, merged }) {
  return <Tile name="done" icon="done" tone="green" title="Done this session" count={total}>
    {rows.length > 0 && <p class="plan-tile-sum">{merged} merged</p>}
    {rows.length ? rows.map((one) => <StoryRow key={one.id} kind="plan-done-row" lead={<Glyph stage="done" />} title={one.short}
      facts={[`#${one.id}`, one.pr && <PrLink pr={one.pr} url={one.prUrl} />]} />) : <p class="plan-tile-empty">Nothing finished yet</p>}
    <More total={total} shown={rows.length} />
  </Tile>;
}

export function NeedsTile({ items, open, queue }) {
  return <Tile name="needs" icon="alert" tone="amber" title="Needs you" count={open}>
    {items.length ? items.map((item) => <NeedLine key={item.need.kind + (item.need.id ?? item.need.run)} item={item} queue={queue} />) : <p class="plan-tile-empty">Nothing needs you</p>}
  </Tile>;
}

function GapRow({ item: { need, row } }) {
  const [line, chip] = GAPS[need.gap] || [need.gap, "gap"];
  return <div class="plan-gap" data-gap={need.gap}>
    <StoryRow {...nameOf(row)} facts={[`#${need.id}`, line]} tip={line} end={<Label tone="red">{chip}</Label>} />
    {need.command && <Copy text={need.command} line />}
    {replaces.test(need.command || "") && <span class="plan-gap-note">{"Replace the <…> words first"}</span>}
  </div>;
}

export function DriftTile({ gaps }) {
  return <Tile name="drift" icon="triangle" tone="red" title="Drift" count={gaps.length}>
    {gaps.length ? gaps.map((item) => <GapRow key={`${item.need.id} ${item.need.gap}`} item={item} />) : <p class="plan-tile-empty">Zero gaps is the normal case.</p>}
  </Tile>;
}
