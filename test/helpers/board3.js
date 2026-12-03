// Helpers of the dashboard part 3 tests (docs/specs/dashboard-part3.md, "Test plan"): the big fixture project (3 main
// stories, a part, a milestone, 5 Inbox items, a card in each column, Codex, needs you, added by you, Done stories with
// each resolution, a parked story, running records, two agents), element finders for the served HTML, and a fake child
// the Stop route cases use. Servers start on port 0 (./dashboard-live) and are stopped by their tests.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { project, minimalConfig } = require("./project");
const live = require("./dashboard-live");
const { legacyMove } = require("./stage-moves");

const { lib } = live;
const HOUR = 3600000;
const DAY = 24 * HOUR;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const dayLabel = (ms) => { const d = new Date(ms); return `${d.getDate()} ${MONTHS[d.getMonth()]}`; };
const stamp = (msAgo) => new Date(Date.now() - msAgo).toISOString();

/**
 * The elements of `html` opened by a tag matching `open` (a RegExp source for the start tag, e.g. `<section[^>]*data-lane`),
 * each as its whole outerHTML (balanced by tag name)
 */
function elements(html, open, tag = "div") {
  const found = [];
  const start = new RegExp(open, "g");
  const tags = new RegExp(`<${tag}\\b|</${tag}>`, "g");
  for (let hit = start.exec(html); hit; hit = start.exec(html)) {
    let depth = 0;
    tags.lastIndex = hit.index;
    for (let next = tags.exec(html); next; next = tags.exec(html)) {
      depth += next[0].startsWith("</") ? -1 : 1;
      if (!depth) { found.push(html.slice(hit.index, next.index + next[0].length)); break; }
    }
  }
  return found;
}
/**
 * The elements of `html` carrying the attribute `name` (any tag; `value`: that exact value), each as its outerHTML
 * (balanced by its own tag name; a void tag is its start tag). The #342 tests find their parts by data attribute.
 */
function byAttr(html, name, value) {
  const found = [];
  const start = new RegExp(`<([a-z][\\w-]*)\\b[^>]*?\\s${name}${value === undefined ? '(?:="[^"]*")?' : `="${String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"`}(?=[\\s>/])[^>]*>`, "g");
  for (let hit = start.exec(html); hit; hit = start.exec(html)) {
    const tag = hit[1];
    if (/^(img|input|br|hr|meta|link)$/.test(tag) || hit[0].endsWith("/>")) { found.push(hit[0]); continue; }
    const tags = new RegExp(`<${tag}\\b|</${tag}>`, "g");
    tags.lastIndex = hit.index;
    let depth = 0;
    for (let next = tags.exec(html); next; next = tags.exec(html)) {
      depth += next[0].startsWith("</") ? -1 : 1;
      if (!depth) { found.push(html.slice(hit.index, next.index + next[0].length)); break; }
    }
  }
  return found;
}
/** The first element carrying `name` (= `value`); none: the test fails naming it */
const oneByAttr = (html, name, value) => { const found = byAttr(html, name, value)[0]; assert.ok(found, `no element with ${name}${value === undefined ? "" : `="${value}"`}`); return found; };
/** The first element matching `open`; none: the test fails naming it (the feature is missing, not a typo) */
const first = (html, open, tag = "div") => { const found = elements(html, open, tag)[0]; assert.ok(found, `no <${tag}> matching /${open}/`); return found; };
const attr = (element, name) => new RegExp(`\\s${name}="([^"]*)"`).exec(element.slice(0, element.indexOf(">") + 1))?.[1] ?? null;
const text = (element) => element.replace(/<[^>]*>/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, "\"").replace(/&#39;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
/** The start tag of the first element matching `open` */
const startTag = (html, open) => new RegExp(open).exec(html)?.[0] ?? null;
const cardsOf = (html) => elements(html, '<a\\b[^>]*class="[^"]*\\bstory-card\\b', "a").filter((card) => !elements(html, "<details\\b[^>]*hold-line", "details").some((hold) => hold.includes(card)));
const cardIds = (html) => cardsOf(html).map((card) => Number(attr(card, "data-story")));
const lanesOf = (html) => elements(html, '<section\\b[^>]*\\bdata-lane="', "section");
const laneIds = (html) => lanesOf(html).map((lane) => attr(lane, "data-lane"));
const part = (html, id) => live.partOf(html, id);

const HOSTILE = '"><script>alert(1)</script>';

/**
 * The project. Main stories: #1 Checkout (open 4 of cap 4), #2 Search, #3 Legacy (only closed stories). Ids:
 * 4 Cart total (Next, v1) · 5 Pay form (Spec, steps 1/2, v1) · 6 Search box (Build, agent builder, PR 31) · 7 Filters
 * (Checks, PR 12) · 8 Admin review (Your look) · 9 Release notes (Merge, PR 40) · 10 part of #6 · 11 Tax question
 * (needs you) · 12 Codex work (Build, no main story) · 13 Loose idea (added by you, Next, main #1) · 14 Stalled (Build,
 * 30 h untouched) · 15 Parked (On hold) · 16-19 Done: done / moved / duplicate / wont-do · 20 Done, no resolution ·
 * 21 Done 10 days ago · 22-26 Inbox (22 stale 40 d, 23 snoozed, 24-26 fresh)
 */
function board3(t, { config = {}, withRuns = true } = {}) {
  const where = project(t, { config: minimalConfig({ project: { name: "shop", owner: "alice" },
    dashboard: { wip: { building: 1, checks: 1 } }, ...config }) });
  const { openStore } = lib("story", "store.js");
  const { addStory, setStory } = lib("story", "stories.js");
  const { mainStory } = lib("story", "mains.js");
  const store = openStore(where.main);
  const cfg = store.config;
  const ok = (result) => { if (!result || result.error) throw new Error(`fixture: ${result?.error}`); return result; };
  const main = (title) => ok(store.change((list) => mainStory(list, "add", [title], { config: cfg, by: "you" }))).item.id;
  const add = (fields, by = "claude") => ok(store.change((list) => addStory(list, { doneWhen: ["x"], ...fields }, { by, config: cfg }))).item.id;
  const move = (id, stage, fields = {}) => legacyMove(store, id, stage, fields); // the old stage moves, as the derived-stage model records them
  const patch = (id, fields) => ok(store.change((list) => ({ status: 200, list: { ...list, items: list.items.map((one) => (one.id === id ? { ...one, ...fields } : one)) }, item: list.items.find((one) => one.id === id) })));
  main("Checkout"); main("Search"); main("Legacy");
  add({ title: "Cart total", kind: "feature", parent: 1, milestone: "v1", tag: "ui" });
  add({ title: "Pay form", kind: "feature", parent: 1, milestone: "v1", steps: ["Card field", "Totals"] }); move(5, "tests"); // the Spec column holds the stories whose tests are being written
  add({ title: "Search box", kind: "feature", parent: 2, milestone: "v1" }); move(6, "spec"); move(6, "building", { agent: "builder", branch: "feature/a-6-search", pr: 31 });
  add({ title: "Filters", kind: "fix", parent: 2 }); move(7, "spec"); move(7, "building", { branch: "fix/a-7-filters" }); move(7, "checks", { pr: 12 });
  add({ title: "Admin review", kind: "feature" }); move(8, "spec"); move(8, "building", { branch: "feature/a-8-admin" }); move(8, "look");
  add({ title: "Release notes", kind: "docs" }); move(9, "merge", { pr: 40, branch: "docs/a-9-notes" });
  add({ title: "Search ranking", kind: "feature" }); patch(10, { parent: 6 }); // raw: the CLI refuses two levels, a list a part came from may hold one
  add({ title: "Tax rule", kind: "feature", parent: 1, needs: "Which tax rule applies?" });
  add({ title: "Codex work", kind: "chore" }); move(12, "spec"); move(12, "building", { agent: "codex", branch: "chore/a-12-codex" });
  add({ title: "Loose idea", kind: "feature", parent: 1 }, "you");
  add({ title: "Stalled work", kind: "fix" }); move(14, "spec"); move(14, "building", { branch: "fix/a-14-stalled" });
  add({ title: "Parked story", kind: "feature" }); move(15, "hold");
  for (const [id, title, parent] of [[16, "Shipped one", 1], [17, "Moved one", 1], [18, "Duplicate one", 1], [19, "Declined one", 1], [20, "Older story", 3], [21, "Old done", 3]]) { add({ title, kind: "feature" }); }
  for (const id of [16, 17, 18, 19, 20, 21]) { move(id, "spec"); move(id, "building", { branch: `feature/a-${id}-x` }); }
  move(16, "done", { pr: 33 });
  [[16, 1], [17, 1], [18, 1], [19, 1], [20, 3], [21, 3]].forEach(([id, parent]) => patch(id, { parent })); // after Done: the open cap counts open stories only
  for (const id of [17, 18, 19, 20, 21]) move(id, "done");
  const at = (id, ms) => ({ doneAt: stamp(ms), updatedAt: stamp(ms) });
  const res = (kind, fields, ms) => ({ resolution: { kind, ...fields, by: "you", at: stamp(ms) } });
  patch(16, { ...at(16, DAY), ...res("done", { pr: 33 }, DAY) });
  patch(17, { ...at(17, 2 * DAY), ...res("moved", { to: 4 }, 2 * DAY) });
  patch(18, { ...at(18, 2 * DAY - 1000), ...res("duplicate", { to: 4 }, 2 * DAY - 1000) }); // 18 closed a second after 17 (the Newest sort)
  patch(19, { ...at(19, 3 * DAY), ...res("wont-do", { reason: `Not needed ${HOSTILE}` }, 3 * DAY) });
  const older = store.read().items.find((one) => one.id === 20);
  patch(20, { ...at(20, 4 * DAY), link: older.link }); // a story is Done by its resolution only (#438 Fix 7: no stage-only Done)
  patch(21, { ...at(21, 10 * DAY), ...res("done", { pr: 5 }, 10 * DAY) });
  patch(14, { touchedAt: stamp(30 * HOUR) });
  patch(15, { resolution: { kind: "parked", until: "2099-01-01", by: "you", at: stamp(HOUR) } });
  const inbox = (title, fields = {}) => add({ title, stage: "inbox", ...fields }, "you");
  inbox("Stale idea"); inbox("Snoozed idea"); inbox("Fresh idea one"); inbox("Fresh idea two"); inbox("Fresh idea three");
  patch(22, { touchedAt: stamp(40 * DAY), addedAt: stamp(40 * DAY) });
  patch(23, { snoozeUntil: "2099-01-01", exit: "snooze" });
  fs.mkdirSync(path.join(store.dir, "checks"), { recursive: true });
  const record = (id, body) => fs.writeFileSync(path.join(store.dir, "checks", `${id}.json`), JSON.stringify(body));
  fs.writeFileSync(path.join(store.dir, "agents-active.json"), JSON.stringify([
    { role: "builder", job: "#6 Search box", since: stamp(10 * 60000), doing: "Edit scripts/search.js" },
    { role: "reviewer", job: "#7 Filters", since: stamp(4 * 60000), doing: "Read board.js" }]));
  fs.mkdirSync(path.join(store.dir, "codex"), { recursive: true });
  fs.writeFileSync(path.join(store.dir, "codex", "1.json"), JSON.stringify({ id: 1, branch: "chore/a-12-codex", worktree: "wt", state: "running" }));
  if (withRuns) {
    // 5 finished green runs of branch feature/a-6-search (totals 3, 2, 4, 2, 2 min: median 2), a running one, and an older record without pid
    [180, 120, 240, 120, 120].forEach((seconds, index) => record(`${1000 + index}-done`, { at: stamp((60 + index) * 60000), pid: 1, branch: "feature/a-6-search", sha: "a".repeat(7), pr: 31, story: 6,
      lanes: [{ name: "unit", status: "green", seconds: seconds - 20 }, { name: "docs", status: "green", seconds: 20 }, { name: "e2e", status: "skipped" }] }));
    record("3000-red", { at: stamp(60000), pid: 1, branch: "fix/a-7-filters", sha: "c".repeat(7), pr: 12, story: 7,
      lanes: [{ name: "unit", status: "red", seconds: 30 }, { name: "docs", status: "green", seconds: 10 }] });
    record("2000-running", { at: stamp(5 * 60000), pid: process.pid, branch: "feature/a-6-search", sha: "b".repeat(7), pr: 31, story: 6,
      lanes: [{ name: "unit", status: "green", startedAt: stamp(5 * 60000), seconds: 105 }, { name: "docs", status: "running", startedAt: stamp(3 * 60000) }, { name: "e2e", status: "waiting" }] });
    record("1500-older", { at: stamp(2 * 60000), lanes: [{ name: "unit", status: "running" }] });
  }
  return { ...where, store, dir: store.dir, ids: { checkout: 1, search: 2, legacy: 3 }, patch, move, add, record, records: () => path.join(store.dir, "checks") };
}

/**
 * board3 plus the linked stories of docs/specs/dashboard-linked.md (story #222): main A #27 Alpha (open) with #28 Alpha
 * build (Build, PR 50, a green check record), #29 Alpha next (To do) and #30 Alpha shipped (Done by stage, no
 * resolution); main B #31 Bygone at Done with #32 Bygone child (Done); main C is #1 Checkout (4/4 open) plus #33 Queued
 * for checkout (its Inbox child); D #34 Loose end (To do, no main story)
 */
function linked(t, options) {
  const where = board3(t, options);
  const { add, move, patch, store } = where;
  const ok = (result) => { if (!result || result.error) throw new Error(`fixture: ${result?.error}`); return result; };
  const main = (title) => ok(store.change((list) => lib("story", "mains.js").mainStory(list, "add", [title], { config: store.config, by: "you" }))).item.id;
  const A = main("Alpha");
  add({ title: "Alpha build", kind: "feature", parent: A }); move(28, "spec"); move(28, "building", { branch: "feature/a-28-alpha", pr: 50 });
  add({ title: "Alpha next", kind: "feature", parent: A });
  add({ title: "Alpha shipped", kind: "feature", parent: A }); move(30, "spec"); move(30, "building", { branch: "feature/a-30-x" }); move(30, "done");
  const B = main("Bygone");
  add({ title: "Bygone child", kind: "feature", parent: B }); move(32, "spec"); move(32, "building", { branch: "feature/a-32-x" }); move(32, "done");
  move(B, "done");
  add({ title: "Queued for checkout", kind: "feature", stage: "inbox" }, "you"); patch(33, { parent: 1 });
  add({ title: "Loose end", kind: "feature" });
  where.record("6000-alpha", { at: stamp(3 * 60000), pid: 1, branch: "feature/a-28-alpha", sha: "e".repeat(7), pr: 50, story: 28,
    lanes: [{ name: "unit", status: "green", seconds: 90 }, { name: "docs", status: "green", seconds: 30 }] });
  return { ...where, A, B, C: 1, D: 34, item: (id) => store.read().items.find((one) => one.id === id) };
}

/** A node child that lives until stopped (the Stop route cases' fake check); killed after the test in every case */
function fakeCheck(t) {
  const child = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { stdio: "ignore", windowsHide: true });
  t.after(() => { try { child.kill("SIGKILL"); } catch { /* gone */ } });
  return child;
}
/** A pid no process can hold (#274: an exited child's pid was reused under load); `t` stays for the callers */
async function deadPid(t) {
  // Not a multiple of 4 (never a Windows pid) and above Linux's highest pid_max (4194304).
  return 4194307;
}

const same = (dashboard) => `http://127.0.0.1:${dashboard.address().port}`;
const post = (dashboard, route, body, extra = {}) => live.ask(dashboard, route, { method: "POST", origin: same(dashboard), token: live.TOKEN, body, ...extra });

module.exports = { ...live, board3, linked, elements, byAttr, oneByAttr, first, attr, text, startTag, cardsOf, cardIds, lanesOf, laneIds, part, dayLabel, stamp, HOSTILE, HOUR, DAY, fakeCheck, deadPid, post, same };
