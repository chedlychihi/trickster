// The finished stories, read on request (docs/specs/done-section.md with done-section-data.md, "Contract", #1194): `doneHead` for the
// closed section, GET /api/done for the open one, and GET /api/find, the search's finished matches. Reads only, nothing started on a redraw.
const crypto = require("node:crypto");
const { rowOf, finishedAt } = require("./rows");
const { flat } = require("./data");
const { finishedOf, isNew } = require("./finished");
const { viewsOf } = require("./story-view");
const { codexRunning } = require("./run-rows");
const { mainOf } = require("./github-runs");
const { nightReport } = require("./reports");
const { localIdOf } = require("../story/sync");

const PAGE = 20, FOUND = 6, TEXT = 200, DAY = 86400000;
const BEFORE_WORK = ["inbox", "todo", "spec", "done"];
const WORKED = ["agent-started", "agent-resumed", "agent-stopped", "codex-started", "codex-done", "codex-red"];
const RESULTS = ["new", "better", "none"]; // the rows' order; fixed ones stand in their own line

const cut = (value) => (typeof value === "string" && value.length > TEXT ? `${value.slice(0, TEXT - 1)}…` : value);
const kindOf = ({ item }) => (["new", "better", "fixed"].includes(item.recap?.kind) ? item.recap.kind : "none");
/** none given: the last 24 hours; 0 is a time */
const sinceOf = (state, value) => (value && Number.isFinite(Number(value)) ? Number(value) : state.now - DAY);
const named = ({ id, title, short }) => ({ id, title: cut(title), ...(short ? { short: cut(short) } : {}) });
const afterPictures = (item) => [].concat(item.pictures || []).filter((one) => String(one?.label ?? "").startsWith("After")).length;

function rowFor(state, { item, at, pr }) {
  const repo = pr && require("./prs").githubRepo(state.store.root), { kind, what, gives } = item.recap || {};
  return { ...named(item), ...(pr ? { pr } : {}), ...(repo ? { prUrl: `https://github.com/${repo}/pull/${pr}` } : {}), ...(at ? { at: new Date(at).toISOString() } : {}),
    ...(item.recap ? { recap: { kind, what, gives } } : {}), pictures: afterPictures(item) };
}

/** A closed story: where it went, else its reason as written */
function closedRow(state, { item }) {
  const { kind, to, reason } = item.resolution || {};
  const into = kind === "put into" && state.list.items.find((one) => String(one.id) === String(to).replace(/^[a-z]-/, ""));
  const why = into ? `Put into #${into.id}, ${into.short || into.title}` : reason || "No reason given";
  return { ...named(item), why: cut(why) };
}

/** Started, not finished (value 5): past Spec, on hold too, and worked on since you last looked or now */
function unfinished(state, since, needs) {
  const clone = state.store.clone(), views = viewsOf(state);
  const worked = new Set([...(state.agents || []), ...codexRunning(state)].map((one) => one.story));
  for (const fact of state.facts) if (WORKED.includes(fact.kind) && Date.parse(fact.ts) > since) worked.add(localIdOf(fact, clone));
  const waits = new Set(needs.filter((one) => !["check", "drift"].includes(one.kind)).map((one) => one.id));
  return state.list.items.flatMap((item) => {
    const stage = views[item.id]?.stage;
    if (!stage || BEFORE_WORK.includes(stage) || !worked.has(item.id)) return [];
    return [{ ...named(item), stage, hold: Boolean(item.hold) || item.stage === "hold", waits: waits.has(item.id) }];
  });
}

/** The new ones of each list, newest first */
function listsOf(state, since) {
  const fresh = finishedOf(state).filter((entry) => isNew(entry, since));
  const merged = fresh.filter((entry) => entry.merged), of = (kind) => merged.filter((entry) => kindOf(entry) === kind);
  return { merged, closed: fresh.filter((entry) => !entry.merged), fixed: of("fixed"), results: RESULTS.flatMap(of), of };
}

/** "2026-12-21" by this PC's calendar; "none": no date */
function dayOf(at) {
  const date = new Date(at);
  return at ? `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}` : "none";
}
/** What is not new, by day, newest day first (value 8) */
function daysOf(state, since) {
  const days = new Map();
  for (const entry of finishedOf(state)) {
    if (isNew(entry, since)) continue;
    const day = dayOf(entry.at);
    if (!days.has(day)) days.set(day, []);
    days.get(day).push(entry);
  }
  return days;
}
/** Day rows: the counts, how many of the day are new (`left`: they stand at the left) and up to three names, New, Better, Fixed, then
 *  undescribed, newest first inside */
function dayRows(state, since, days) {
  const left = {};
  for (const entry of listsOf(state, since).merged) left[dayOf(entry.at)] = (left[dayOf(entry.at)] || 0) + 1;
  return days.map(([day, entries]) => {
    const merged = entries.filter((entry) => entry.merged);
    const what = ["new", "better", "fixed", "none"].flatMap((kind) => merged.filter((entry) => kindOf(entry) === kind)).slice(0, 3)
      .map(({ item }) => ({ id: item.id, text: cut(item.recap?.what || item.short || item.title) }));
    return { day, merged: merged.length, closed: entries.length - merged.length, left: left[day] || 0, what };
  });
}

/** What "how it went" says besides the unfinished: the night report written since, and main */
function wentOf(state, since) {
  const report = nightReport(state.root, state.config, since), main = mainOf(state.root, since);
  return { ...(report ? { report } : {}), ...(main ? { main } : {}) };
}

/** `doneHead` of /api/state; `needs`: its needs list */
function doneHead(state, needs, asked) {
  const since = sinceOf(state, asked), all = finishedOf(state), { merged } = listsOf(state, since);
  const newest = merged.find((entry) => kindOf(entry) === "new") || merged[0] || all.find((entry) => entry.merged);
  const open = unfinished(state, since, needs);
  const listed = all.map(({ item, merged: how, at }) => [item.id, how, at, item.title, item.short, item.recap, item.resolution?.reason, afterPictures(item)]);
  const rev = crypto.createHash("sha1").update(JSON.stringify([listed, open, wentOf(state, since)])).digest("hex").slice(0, 16);
  return { since, merged: merged.length, total: all.length, open: { all: open.length, waits: open.filter((one) => one.waits).length }, ...(newest ? { newest: rowFor(state, newest) } : {}), rev };
}

/** ?since=<ms> → the section's answer. ?list=<results, fixed, merged, closed or days>&since=<ms> or &day=<day>, &after=<id or day> →
 *  { rows, total }, the next 20 */
function done(state, params) {
  const since = sinceOf(state, params.get("since")), lists = listsOf(state, since), list = params.get("list");
  const rows = (name, entries) => entries.map((entry) => (name === "closed" ? closedRow(state, entry) : rowFor(state, entry)));
  if (list !== null) {
    const day = params.get("day"), isDays = list === "days" && day === null;
    let all = [];
    if (isDays) all = [...daysOf(state, since)];
    else if (day !== null && ["merged", "closed"].includes(list)) {
      const entries = params.has("since") ? daysOf(state, since).get(day) || [] : finishedOf(state).filter((entry) => dayOf(entry.at) === day);
      all = entries.filter((entry) => entry.merged === (list === "merged"));
    } else if (day === null && ["results", "fixed", "merged", "closed"].includes(list)) all = lists[list];
    const from = all.findIndex((entry) => (isDays ? entry[0] : String(entry.item.id)) === params.get("after")) + 1;
    const page = all.slice(from, from + PAGE);
    return { rows: isDays ? dayRows(state, since, page) : rows(list, page), total: all.length };
  }
  const days = [...daysOf(state, since)];
  return {
    since, merged: lists.merged.length, closed: lists.closed.length,
    kinds: Object.fromEntries(["new", "better", "fixed", "none"].map((kind) => [kind, lists.of(kind).length])),
    fixed: lists.fixed.slice(0, 2).map((entry) => entry.item.recap.what),
    rows: rows("results", lists.results.slice(0, PAGE)),
    days: dayRows(state, since, days.slice(0, PAGE)), dayTotal: days.length,
    ...wentOf(state, since),
    open: unfinished(state, since, require("./needs").needsList(state)),
  };
}

/** ?q=<words> → { rows }: at most 6, by title, short title, number, kind and tag, as the page matches its open ones */
function find(state, params) {
  const q = String(params.get("q") ?? "").trim().toLowerCase();
  if (!q) return { rows: [] };
  const number = /^#?(\d+)$/.exec(q)?.[1];
  const hit = (item) => String(item.id) === number || [item.short, item.title, `#${item.id}`, item.tag, item.kind].filter(Boolean).join(" ").toLowerCase().includes(q);
  const rows = finishedOf(state).map((entry) => entry.item).filter(hit).sort((a, b) => (String(b.id) === number) - (String(a.id) === number)).slice(0, FOUND);
  const listed = (item) => ({ ...rowOf(flat(item)), ...(finishedAt(item) ? { doneAt: finishedAt(item) } : {}) });
  return { rows: rows.map((item) => Object.fromEntries(Object.entries(listed(item)).map(([key, value]) => [key, cut(value)]))) };
}

module.exports = { done, doneHead, find };
