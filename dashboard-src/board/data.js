// The Board's data: what each part draws, worked out once from `rows` (the stories) and `meta` (the rest of /api/state), docs/specs/
// new-dashboard-data.md. Pure. The one list of what waits for the owner is the server's (`status.needsList`): nothing here counts it a
// second way. A story the server draws in another column than its stage is named in `meta.placed`.
import { titleOf, cut, plural } from "../shared/words.js";
import { waitingOf, gapsOf } from "../shared/pipeline.js";

const CORE = ["todo", "spec", "tests", "building", "checks", "look", "merge"];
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

/** The columns in order, each with its stories; the stories on hold apart. A finished story stands in no column: Done reads its own */
export function columnsOf(meta, rows, now = Date.now()) {
  const placed = meta.placed || {};
  const columns = (meta.columns || CORE.map((id) => ({ id }))).map((one) => ({ ...one, rows: [] }));
  const at = new Map(columns.map((one) => [one.id, one]));
  const hold = [], ideas = [];
  for (const row of rows) {
    if (row.stage === "inbox") { // a new idea: in To do, left out while it sleeps
      if (row.level !== "main" && !row.snoozeOn && !(Date.parse(row.snoozeUntil) > now)) ideas.push(row);
      continue;
    }
    const mark = placed[row.id], column = mark && mark[0] === row.stage ? mark[1] : row.stage; // a mark of another stage is out of date
    if (at.has(column)) at.get(column).rows.push(row);
    else if (row.stage !== "done" && (row.stage === "hold" || column === null)) hold.push(row);
  }
  for (const one of columns) one.rows.sort(byOrder);
  const order = new Map((meta.plan?.todo || []).map((one, at) => [one.id, { ...one, at }])), todo = at.get("todo");
  if (todo && order.size) { // the To do column stands in the order of work, as the server worked it out (a story it does not know yet goes last)
    todo.rows.sort((a, b) => (order.get(a.id)?.at ?? Infinity) - (order.get(b.id)?.at ?? Infinity) || byOrder(a, b));
    todo.groups = new Map(todo.rows.map((row) => [row.id, order.get(row.id)?.group || "other"]));
    todo.places = new Map(todo.rows.filter((row) => todo.groups.get(row.id) === "next").map((row, place) => [row.id, place + 1])); // the place in the plan stays when a filter hides others
    const size = (group) => (meta.plan.todo || []).filter((one) => one.group === group).length; // the server's whole To do list: a filter hides cards, never these counts
    todo.labels = new Map([["next", `first ${size("next")} of ${meta.plan.todo.length}`], ["other", "no track"], ...(meta.plan.tracks || []).map((track) => [String(track.id), `${size(String(track.id))} more · plan order`])]);
    todo.names = new Map((meta.plan.tracks || []).map((track) => [String(track.id), track.name]));
  }
  if (todo) todo.ideas = ideas.sort((a, b) => (Date.parse(b.addedAt) || 0) - (Date.parse(a.addedAt) || 0) || a.id - b.id); // newest first
  return { columns, hold: hold.sort(byOrder) };
}

/** The newest run of each branch: red or green, running or not */
const newestByBranch = (checks) => { const seen = new Map(); for (const run of checks || []) if (run.branch && !seen.has(run.branch)) seen.set(run.branch, run); return seen; };

/** Facts about each story the cards and the filters read: what waits, what is red, what runs */
export function factsOf(meta, rows) {
  const needs = new Set(waitingOf(meta.status?.needsList).map((one) => one.id).filter((id) => id != null));
  const codex = new Set((meta.status?.needsList || []).filter((one) => one.kind === "codex").map((one) => one.id));
  const agents = new Map((meta.agents || []).filter((one) => one.story != null).map((one) => [one.story, one]));
  const branches = newestByBranch(meta.checks), failed = new Set(), running = new Set(), passed = new Set();
  for (const row of rows) {
    const run = row.link?.branch ? branches.get(row.link.branch) : null;
    if (!run) continue;
    if (run.running) running.add(row.id);
    else if (run.lanes.some((lane) => lane.status === "red")) failed.add(row.id);
    else if (run.lanes.length && run.lanes.every((lane) => ["green", "skipped"].includes(lane.status))) passed.add(row.id);
  }
  const risky = new Set(rows.filter((row) => row.route?.path === "risky").map((row) => row.id));
  const signature = (id) => [needs, codex, failed, running, passed].map((set) => (set.has(id) ? 1 : 0)).join("") + (agents.get(id)?.role || ""); // what a card shows of these
  return { needs, codex, agents, failed, running, passed, risky, signature };
}

/** What a card's coloured edge says, the first that is true */
export const edgeOf = (row, facts, column) => (facts.needs.has(row.id) ? "needs" : facts.failed.has(row.id) ? "failed" : facts.agents.has(row.id) || row.agent ? "worked" : column === "merge" && facts.passed.has(row.id) ? "ready" : facts.running.has(row.id) ? "running" : "none");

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

/** The word of a needs row's button */
export const VERBS = { question: "Answer", blocker: "Answer", "round cap": "Pick one", look: "Look", merge: "Merge", codex: "Collect", proposal: "Review", check: "Open" };
const asked = (text) => String(text || "").replace(/^(Blocker|Answer step \d+):\s*/, "");
/** The whole of what a row asks, for hover */
export const askOf = (item) => (["question", "blocker", "round cap"].includes(item.need.kind) && item.row?.needs ? asked(item.row.needs) : sayOf(item));

/** The needs row's second line: what the story asks, or what is ready */
export function sayOf({ need, row }) {
  const asks = row?.needs ? cut(asked(row.needs), 140) : "";
  if (need.kind === "look") return row?.about || "It waits for your look.";
  if (need.kind === "merge") return `Checks passed${row?.link?.pr ? `, PR #${row.link.pr}` : ""}. It waits to merge.`;
  if (need.kind === "codex") return "Codex finished the change. It waits to be collected.";
  if (need.kind === "proposal") return `${plural(need.count || 1, "proposal")} ${(need.count || 1) === 1 ? "waits" : "wait"}`;
  if (need.kind === "check") return "The newest check is red and no agent works on it.";
  return asks || row?.about || "";
}

/** The part's own address: a search and a filter stand in it (value 5) */
export const FILTERS = [["needs", "Needs you"], ["failed", "Failed"], ["risky", "Risky changes"], ["codex", "Codex"]];
