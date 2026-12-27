// The Board's data: what each part draws, worked out once from `rows` (the stories) and `meta` (the rest of /api/state), docs/specs/
// new-dashboard-data.md. Pure. The one list of what waits for the owner is the server's (`status.needsList`): nothing here counts it a
// second way. Which stage a story stands in is the server's record (`meta.views`), never worked out here.
import { startOfDay, titleOf } from "../shared/words.js";
import { WAITS, waitingOf, gapsOf } from "../shared/pipeline.js";

const CORE = ["todo", "spec", "tests", "building", "checks", "look", "merge"];
const DAY = 86400000;
const byOrder = (a, b) => (a.order ?? a.id) - (b.order ?? b.id) || a.id - b.id;

export const rowsOf = (state) => Object.values(state.rows);

/** The server sends the details' first sentence, sometimes clipped; omit it when it repeats a title. */
export function aboutOf(row) {
  const text = (value) => String(value || "").replace(/\s+/g, " ").trim();
  const first = (value) => /^(.*?[.!?])(?:\s|$)/.exec(text(value))?.[1] || text(value);
  const bare = (value) => text(value).replace(/[.!?]+$/, "");
  const about = text(row.about);
  return [row.title, row.short].some((title) => title && (bare(first(title)) === bare(about) || (about.endsWith("…") && first(title).startsWith(about.slice(0, -1))))) ? "" : about;
}

/** The record's stage of a row; a row ahead of its record stands in its own, a finished one nowhere (undefined) */
export function stageOfRow(meta, row) {
  const own = meta.views?.[row.id];
  if (!own) return row.stage;
  return own.from === row.stage || row.stage === "hold" ? own.stage : row.stage;
}

export const GROUPS = ["next", "loose", "later", "hold", "new", "week", "old"]; // the order of the joined To do column: stories, then ideas by age
export const AGES = new Set(["new", "week", "old"]);
export const daysOf = (row, now) => Math.max(0, Math.round((startOfDay(now) - startOfDay(Date.parse(row.addedAt) || 0)) / DAY));
const ageOf = (row, now) => { const days = daysOf(row, now); return days === 0 ? "new" : days <= 7 ? "week" : "old"; };
const TONES = ["red", "quiet", "work"]; // then still, then on hold

/** What moves on a story: "red", "quiet" (every agent silent), "work", or null */
function toneOf(meta, row, record, now) {
  const agents = (meta.agents || []).filter((one) => one.story === row.id), codex = (meta.codex || []).some((one) => one.story === row.id);
  if (row.stage === "hold" && !agents.length && !codex) return null;
  if (record.check?.state === "failed") return "red";
  const limit = (meta.quietMinutes ?? 0) * 60000;
  if (agents.length && !codex && limit > 0 && agents.every((one) => now - Date.parse(one.doingAt) >= limit)) return "quiet";
  return agents.length || codex || record.check?.state === "running" ? "work" : null;
}

const asleep = (row, now) => row.snoozeOn || Date.parse(row.snoozeUntil) > now;
const newest = (a, b) => (Date.parse(b.addedAt) || 0) - (Date.parse(a.addedAt) || 0) || a.id - b.id;

/** The columns in order, each with its stories as they stand in it, and what the card and the column's head say of each */
export function columnsOf(meta, rows, now = Date.now()) {
  // ideas are a stage of their own in the data and stand in To do's column (docs/specs/board-follow-ups-cards.md, "The joined column")
  const columns = (meta.columns || CORE.map((id) => ({ id }))).filter((one) => one.id !== "inbox").map((one) => ({ ...one, rows: [], tones: new Map(), groups: new Map() }));
  const at = new Map(columns.map((one) => [one.id, one]));
  for (const row of rows) {
    const stage = stageOfRow(meta, row), idea = stage === "inbox";
    const column = at.get(idea ? "todo" : stage);
    if (!column || (idea && asleep(row, now))) continue;
    const record = meta.views?.[row.id] || {};
    column.rows.push(row);
    column.tones.set(row.id, toneOf(meta, row, record, now));
    if (column.id === "todo") column.groups.set(row.id, idea ? ageOf(row, now) : row.stage === "hold" ? (record.from === "hold" && record.group) || "hold" : record.group || "later"); // a record behind its row says nothing of a hold
  }
  const asked = new Set((meta.status?.needsList || []).filter((one) => WAITS.includes(one.kind)).map((one) => one.id));
  for (const one of columns) {
    const rank = (row) => (one.id === "todo" ? GROUPS.indexOf(one.groups.get(row.id)) : one.tones.get(row.id) ? TONES.indexOf(one.tones.get(row.id)) : row.stage === "hold" ? 4 : 3);
    one.rows.sort((a, b) => rank(a) - rank(b) || (AGES.has(one.groups.get(a.id)) ? newest(a, b) : byOrder(a, b)));
    const open = one.rows.filter((row) => row.stage !== "hold");
    one.queued = open.length > 0 && open.every((row) => meta.views?.[row.id]?.merging);
    one.asks = open.some((row) => { const record = meta.views?.[row.id] || {}; return asked.has(row.id) && (one.id !== "merge" || (!record.open && !record.lows && !record.merging)); });
    one.agreed = one.rows.filter((row) => row.agreed).length;
  }
  return { columns };
}

/** The newest run of each branch: red or green, running or not */
const newestByBranch = (checks) => { const seen = new Map(); for (const run of checks || []) if (run.branch && !seen.has(run.branch)) seen.set(run.branch, run); return seen; };

/** Facts about each story the filters and the search read: what waits, what is red, what runs */
export function factsOf(meta, rows) {
  const needs = new Set(waitingOf(meta.status?.needsList).map((one) => one.id).filter((id) => id != null));
  const codex = new Set((meta.status?.needsList || []).filter((one) => one.kind === "codex").map((one) => one.id));
  const agents = new Map((meta.agents || []).filter((one) => one.story != null).map((one) => [one.story, one]));
  const branches = newestByBranch(meta.checks), running = new Set(), passed = new Set();
  const failed = new Set(rows.filter((row) => meta.views?.[row.id]?.check?.state === "failed").map((row) => row.id));
  for (const row of rows) {
    const run = row.link?.branch ? branches.get(row.link.branch) : null;
    if (!run) continue;
    if (run.running) running.add(row.id);
    else if (run.lanes.length && run.lanes.every((lane) => ["green", "skipped"].includes(lane.status))) passed.add(row.id);
  }
  const risky = new Set(rows.filter((row) => row.route?.path === "risky").map((row) => row.id));
  return { needs, codex, agents, failed, running, passed, risky };
}

/** The words of a search over titles, numbers and labels; a story's labels are the words its card shows */
export const wordsOf = (row, facts) => [titleOf(row), row.title, `#${row.id}`, facts.agents.get(row.id)?.role, row.agent, facts.codex.has(row.id) ? "codex" : "", row.tag, row.kind].filter(Boolean).join(" ").toLowerCase();

export function searchRows(rows, facts, query) {
  const q = query.trim().toLowerCase().replace(/^#/, "#");
  if (!q) return [];
  const number = /^#?(\d+)$/.exec(q)?.[1];
  return rows.filter((row) => (number ? String(row.id) === number || wordsOf(row, facts).includes(q) : wordsOf(row, facts).includes(q))).sort((a, b) => (String(b.id) === number) - (String(a.id) === number) || b.id - a.id).slice(0, 6);
}

/** What waits, one entry each in the server's order: { need, row } */
const withRows = (list, state) => list.map((need) => ({ need, row: need.id != null ? state.rows[need.id] || need.row || null : null })); // a finished story has no row: its entry names it
export const needsOf = (meta, state) => withRows(waitingOf(meta.status?.needsList), state);
export const driftOf = (meta, state) => withRows(gapsOf(meta.status?.needsList), state);

/** The part's own address: a search and a filter stand in it (value 5) */
export const FILTERS = [["needs", "Needs you"], ["failed", "Failed"], ["risky", "Risky changes"], ["codex", "Codex"]];
