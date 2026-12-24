// History by day (value 7, #1186): main points first (decisions, stage changes, verdicts, holds), everything with each agent run on the
// switch. The same text in a row on a day is one line. All entries are read.
import { useState } from "preact/hooks";
import { Markdown } from "../shared/Markdown.jsx";
import { span } from "../shared/words.js";
import { Group } from "./Group.jsx";

const DAY = 8;
const FACT_WORDS = { "tests-written": "Tests written", built: "Built", approved: "Approved", pr: "PR opened", shipped: "Shipped", "look-asked": "Look asked", "look-ok": "Look OK", merged: "Merged", closed: "Closed", hold: "Put on hold", unhold: "Taken off hold", critiqued: "Spec read", "spec-agreed": "Spec agreed" };
const HOLDS = ["hold", "unhold", "resume"];
const QUIET = ["claude", "hook", "trickster"]; // who says nothing to the reader
const clock = (ms) => (ms ? new Date(ms).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) : "–");
const role = (name) => String(name).charAt(0).toUpperCase() + String(name).slice(1);
const tokens = (n) => n == null ? "–" : n >= 1000000 ? `${Number((n / 1000000).toFixed(1))}M` : n >= 1000 ? `${Number((n / 1000).toFixed(1))}k` : String(n);

function dayName(ms) {
  if (!ms) return "No date";
  const at = new Date(ms), two = (n) => String(n).padStart(2, "0");
  const name = at.toDateString() === new Date().toDateString() ? "Today" : at.toLocaleDateString("en-GB", { weekday: "long" });
  return `${name} ${two(at.getDate())}-${two(at.getMonth() + 1)}`;
}

function entryOf(entry) {
  const mine = entry.type === "decision" && ![entry.source, entry.by].some((one) => /^orchestrator/i.test(one || ""));
  return { at: entry.at, text: entry.text || entry.type || entry.kind, strong: mine,
    who: entry.type === "decision" ? (mine ? "You decided" : "Decided") : "",
    main: ["decision", "stage-move"].includes(entry.type) || Boolean(entry.type === "report" && entry.verdict) || [entry.type, entry.kind].some((one) => HOLDS.includes(one)),
    small: [entry.subject, entry.evidence].filter(Boolean) };
}
const factOf = (fact) => ({ at: fact.at, fact: fact.kind, text: FACT_WORDS[fact.kind] || fact.kind, main: HOLDS.includes(fact.kind), who: fact.by && !QUIET.includes(fact.by) ? fact.by : "", small: [] });
const runOf = (run) => ({ at: run.at, run, text: `${role(run.role)}: ${run.outcome === "running" ? "at work" : run.line || "no words kept"}`, small: [] });

/** [{ name, rows }] newest first; equal texts in a row on a day are one row that says since when */
function daysOf(rows) {
  const days = [];
  for (const row of rows) {
    const name = dayName(row.ms);
    if (days.at(-1)?.name !== name) days.push({ name, rows: [] });
    const list = days.at(-1).rows, last = list.at(-1);
    if (!row.run && last && !last.run && !last.runs && last.text === row.text && last.who === row.who) { last.times += 1; last.since = row.ms; }
    else list.push({ ...row, times: 1 });
  }
  return days;
}

const Numbers = ({ run }) => (run.read == null && run.written == null ? <>tokens not recorded</>
  : <>read <span data-run-read>{tokens(run.read)}</span>, wrote <span data-run-written>{tokens(run.written)}</span> tokens</>);

function Row({ row }) {
  const run = row.run, long = row.text.includes("\n") || row.text.length > 200;
  return <div class="story-entry" data-entry data-strong={row.strong ? "" : undefined} data-fact={row.fact} data-run={run?.role} data-outcome={run?.outcome} title={run ? `${run.role}, ${run.outcome}` : undefined}>
    <i aria-hidden="true" />
    <div>{long ? <Markdown text={row.text} /> : <span>{row.text}</span>}
      {row.who && <small>{row.who}</small>}
      {row.small.map((one, n) => <small key={n}>{one}</small>)}
      {row.times > 1 && <small>{row.times} times since {clock(row.since)}</small>}
      {run && <small>{run.seconds == null ? "" : `${span(run.seconds * 1000)} · `}<Numbers run={run} /></small>}
    </div>
    <time>{clock(row.ms)}</time>
  </div>;
}

/** The day's agent runs in one line, under Main points; a click opens them */
function Runs({ runs }) {
  const [open, setOpen] = useState(false);
  const by = new Map();
  for (const { run } of runs) by.set(run.role, (by.get(run.role) || 0) + 1);
  const seconds = runs.reduce((sum, { run }) => sum + (run.seconds || 0), 0);
  return <>
    <button type="button" class="story-entry" data-day-runs aria-expanded={open} onClick={() => setOpen(!open)}><i aria-hidden="true" />
      <div>{runs.length} agent {runs.length === 1 ? "run" : "runs"}: {[...by].map(([name, n]) => `${role(name)} ${n}`).join(", ")}</div><time>{seconds ? span(seconds * 1000) : ""}</time></button>
    {open && runs.map((row, n) => <Row key={n} row={row} />)}
  </>;
}

function Day({ day, runs }) {
  const [all, setAll] = useState(false);
  return <section data-history-day><Group title={day.name} />
    {(all ? day.rows : day.rows.slice(0, DAY)).map((row, n) => <Row key={n} row={row} />)}
    {day.rows.length > DAY && <button type="button" class="story-more" onClick={() => setAll(!all)}>{all ? "Show fewer" : `${day.rows.length - DAY} more on this day`}</button>}
    {runs.length > 0 && <Runs runs={runs} />}
  </section>;
}

export function History({ log = [], facts = [], runs = [] }) {
  const [chosen, choose] = useState("main");
  const agents = runs.map(runOf);
  const rows = [...log.map(entryOf), ...facts.map(factOf), ...agents].map((row) => ({ ...row, ms: Date.parse(row.at) || 0 })).sort((a, b) => b.ms - a.ms);
  if (!rows.length) return <p class="story-quiet" data-empty>No history yet</p>;
  const main = rows.filter((row) => row.main);
  const two = main.length > 0 && main.length < rows.length, mode = two ? chosen : "all";
  const shown = mode === "all" ? rows : rows.filter((row) => row.main || row.run);
  const days = daysOf(shown).map((day) => (mode === "all" ? { day, runs: [] } : { day: { ...day, rows: day.rows.filter((row) => !row.run) }, runs: day.rows.filter((row) => row.run) }));
  return <div data-win-history>
    {two && <div class="story-switch"><span>{mode === "main" ? `${main.length} main points of ${rows.length}` : `${rows.length} entries`}</span>
      {[["main", "Main points"], ["all", "Everything"]].map(([id, name]) => <button key={id} type="button" data-history-switch={id} aria-pressed={mode === id} onClick={() => choose(id)}>{name}</button>)}</div>}
    {days.map(({ day, runs: ran }) => <Day key={`${mode}:${day.name}`} day={day} runs={ran} />)}
  </div>;
}
