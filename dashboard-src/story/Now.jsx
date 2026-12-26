// What the story waits for, said once (docs/specs/story-window-checks.md, value 2; #1186): the first row of the table that fits, else
// nothing. Rows 1 to 3 are the story's entry in the one needs list, as on the board; the rest reads the board's record.
import { NeedRow } from "../board/needs/NeedRow.jsx";
import { question } from "../board/needs/say.js";
import { checkOf } from "../board/card-model.js";
import { Copy, WARNING } from "../shared/Copy.jsx";
import { Icon } from "../shared/Icon.jsx";
import { ago, plural, titleOf, waitsFor } from "../shared/words.js";

const ASKS = ["question", "blocker", "round cap", "look", "merge", "codex", "proposal"];
const ANSWERED = ["question", "blocker", "round-cap", "look"];
/** "2026-12-28…" → "28-12" */
export const dayOf = (at) => { const found = /^\d{4}-(\d\d)-(\d\d)/.exec(String(at)); return found ? `${found[2]}-${found[1]}` : ""; };
export const clockOf = (at) => (Number.isFinite(Date.parse(at)) ? new Date(at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) : "");

/** { kind, need? } of the one block, or null */
export function waitOf({ row, record, data, meta, ended }) {
  if (ended) return { kind: "ended" };
  const need = (meta.status?.needsList || []).find((one) => one.id === row.id && ASKS.includes(one.kind));
  if (need) return { kind: need.kind === "round cap" ? "round-cap" : need.kind, need };
  if (record.merging) return { kind: "queued" };
  if (record.check?.state === "failed") return { kind: "check" };
  if (record.stage === "merge" && record.open) return { kind: "lines" };
  if (row.hold || row.stage === "hold") return { kind: "hold" };
  return data.prompt ? { kind: "start" } : null;
}

/** How it ended, in one line: the pull request and the time, else what became of it */
export function endedWords(data, row, now) {
  const how = data.resolution || {}, at = how.at || row.doneAt, when = at ? ago(at, now) : "", pr = how.pr || (how.merged && row.link?.pr);
  if (how.kind === "done" && pr) return `PR #${pr} merged ${when}`;
  if (how.kind === "done") return `done ${when}`;
  const said = how.kind === "answered" ? "answered" : how.kind === "put into" ? `put into #${how.to}` : `dropped${how.reason ? `: ${how.reason}` : ""}`;
  return `closed ${when}, without a pull request: ${said}`;
}

function holdWords(row, rows) {
  const hold = row.hold || {}, after = (row.after || []).map((one) => rows[one.id] || { id: one.id }).find((one) => one.stage !== "done");
  const title = after ? `On hold until ${after.title ? `“${titleOf(after)}”` : `#${after.id}`} is merged`
    : hold.until ? `On hold until ${dayOf(hold.until)}` : hold.ask ? `On hold, asks you again on ${dayOf(hold.ask)}` : "On hold";
  return { title, sub: [hold.reason, hold.at && `since ${dayOf(hold.at)}`, after && `#${after.id}`].filter(Boolean).join(" · ") };
}

const Block = ({ kind, sign, mark, title, sub, children }) => (
  <section class={ANSWERED.includes(kind) ? "wait story-answer" : "wait"} data-win-wait={kind} data-needs-card={ANSWERED.includes(kind) ? "" : undefined}>
    <span class="wsign" data-t={sign} aria-hidden="true">{mark}</span>
    <div><b>{title}</b>{sub && <span class="wsub">{sub}</span>}{children}</div>
  </section>
);

const TITLES = { question: "Waits for your answer", blocker: "Blocked, waits for your answer", "round-cap": "Waits for your choice", look: "Waits for your look", merge: "Waits for your merge", codex: "Codex finished its change" };

export function Wait({ wait, row, record, data, state, queue, off, look }) {
  if (!wait || wait.kind === "ended") return null;
  const { kind, need } = wait, pr = row.link?.pr, mark = <b>!</b>;
  if (ANSWERED.includes(kind)) return (
    <Block kind={kind} sign="you" mark={mark} title={TITLES[kind]} sub={need.since ? waitsFor(need.since, state.now) : ""}>
      {look ? <p class="wtext">{question(row.needs) || "Are these the screens to build?"}</p>
        : <NeedRow item={{ need, row }} entry={queue.get(row.id)} queue={queue} off={off} window />}
    </Block>);
  if (kind === "merge" || kind === "codex") {
    const said = kind === "codex" ? (need.files ? `Codex changed ${plural(need.files, "file")}` : "It waits to be collected.")
      : need.passed ? `PR ${pr} passed its checks${record.check?.from === "github" ? " on GitHub" : ""}` : `PR ${pr} waits to merge`;
    return <Block kind={kind} sign="you" mark={mark} title={TITLES[kind]} sub={said}><Copy row text={need.command} hint={kind === "codex" ? WARNING : undefined} /></Block>;
  }
  if (kind === "proposal") {
    const list = data.proposals || [];
    return <Block kind={kind} sign="you" mark={mark} title={`${plural(list.length, "proposal")} to decide`} sub={list[0] ? waitsFor(list[0].at, state.now) : ""}>
      {list.map((one, n) => <p class="wtext" data-proposal key={n}>{one.text}</p>)}<span class="wsub">Answer in the chat: /questions</span></Block>;
  }
  if (kind === "queued") return <Block kind={kind} sign="ok" mark={<Icon name="done" size={14} />} title="Merge is queued" />;
  if (kind === "check") {
    const check = record.check, to = check.from === "github" ? check.url : check.run && `/checks?run=${encodeURIComponent(check.run)}`;
    return <Block kind={kind} sign="bad" mark={<b>✕</b>} title={checkOf({ check }).lines[0]} sub={[check.from === "github" ? "on GitHub" : "on this PC", clockOf(check.at)].filter(Boolean).join(", ")}>
      <div class="btns"><a class="btn" href={to || "/checks"}>Open the check</a></div></Block>;
  }
  if (kind === "lines") return <Block kind={kind} sign="you" mark={mark} title={`${record.check?.state === "passed" ? "Checks passed, " : ""}${plural(record.open, "line")} still open`} />;
  if (kind === "hold") { const words = holdWords(row, state.rows); return <Block kind={kind} sign="hold" mark={<b>II</b>} title={words.title} sub={words.sub} />; }
  const command = data.prompt.startsWith("trickster ");
  return <Block kind={kind} sign="start" title="Not started" sub={command ? "Run this in your terminal" : "Paste this into Claude Code in this project"}>
    <Copy row prompt={!command} text={data.prompt} /></Block>;
}
