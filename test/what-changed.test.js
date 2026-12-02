// What changed (#293, folds in #277): the merged work since a point, grouped by main story, one line per feature (its
// story title, its PR and story); fixes, chores and docs with nothing on screen (no picture) fold into one line per
// main story. The same digest at session start (merges since the last session hand-off), in every saved session
// hand-off, on the dashboard's /changes page and through `trickster changes [--since <date>]`. The dashboard header
// and session start warn when the running dashboard or the loaded plugin is older than the version main pins.
// GitHub is the fake gh; dashboards start on port 0 and stop with their test.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync, execFile } = require("node:child_process");
const { ROOT, PIN, minimalConfig } = require("./helpers/project");
const { storyProject } = require("./helpers/story-mgmt");
const { serve, ask } = require("./helpers/dashboard-live");
const { devAfter } = require("./helpers/dev-pin");

const lib = (...parts) => require(path.join(ROOT, "scripts", ...parts)); // inside each test: a missing module fails its tests only
const CLI = path.join(ROOT, "bin", "trickster.js");
const NEWER = devAfter(PIN);
const HOUR = 3600000;
const EVIL = "<img src=x onerror=alert(1)>";

// ---------- The digest (pure)

const ITEMS = [
  { id: 1, level: "main", title: "Checkout", stage: "todo" },
  { id: 2, level: "main", title: "Search", stage: "todo" },
  { id: 3, level: "story", kind: "feature", title: "Cart shows the total", parent: 1, stage: "done" },
  { id: 4, level: "story", kind: "feature", title: "Search suggests as you type", parent: 2, stage: "done" },
  { id: 5, level: "story", kind: "fix", title: "Cart rounding off by one cent", parent: 1, stage: "done" },
  { id: 6, level: "story", kind: "chore", title: "Cart tests faster", parent: 1, stage: "done" },
  { id: 7, level: "story", kind: "fix", title: "Cart button overlaps the price", parent: 1, stage: "done", pictures: ["/state/pictures/after.png"] },
  { id: 8, level: "story", kind: "feature", title: "Coupon field", parent: 9, stage: "done" }, // under a sub-story of main 1
  { id: 9, level: "story", kind: "feature", title: "Coupons", parent: 1, stage: "building" },
  { id: 10, level: "story", kind: "fix", title: "Typo in the footer", stage: "done" }, // no main story
];
const merged = (story, pr, ts) => ({ ts, story, kind: "merged", by: "watcher", data: { pr, base: "main" } });
const FACTS = [
  merged("a-3", 41, "2026-11-20T10:00:00.000Z"),
  merged("a-4", 42, "2026-11-20T11:00:00.000Z"),
  merged("a-5", 44, "2026-11-21T09:00:00.000Z"),
  merged("a-6", 45, "2026-11-21T10:00:00.000Z"),
  merged("a-7", 46, "2026-11-21T11:00:00.000Z"),
  merged("a-8", 47, "2026-11-21T12:00:00.000Z"),
  merged("a-10", 48, "2026-11-22T12:00:00.000Z"),
];
const SINCE = "2026-11-10T00:00:00.000Z";
const groupOf = (groups, main) => groups.find((group) => (group.main?.id ?? null) === main);
const lineWith = (group, pr) => group.lines.find((line) => line.prs.includes(pr));

test("digest: one group per main story; each feature is its own line with its story title, PR and story", () => {
  const { whatChanged } = lib("story", "changes.js");
  const groups = whatChanged({ items: ITEMS, facts: FACTS, since: SINCE, clone: "a" });
  assert.deepEqual(groups.map((group) => group.main?.id ?? null).sort(), [1, 2, null].sort());
  assert.equal(groupOf(groups, 1).main.title, "Checkout");
  const cart = lineWith(groupOf(groups, 1), 41);
  assert.deepEqual([cart.text, cart.prs, cart.stories], ["Cart shows the total", [41], [3]]);
  assert.deepEqual(lineWith(groupOf(groups, 2), 42).stories, [4]);
  assert.deepEqual(lineWith(groupOf(groups, 1), 47).stories, [8], "a sub-story's story is grouped under its main story");
  assert.deepEqual(lineWith(groupOf(groups, null), 48).stories, [10], "no main story: its own group");
});

test("digest: fixes and chores with no picture fold into one line per main story with every PR and story; one with a picture keeps its own line", () => {
  const { whatChanged } = lib("story", "changes.js");
  const checkout = groupOf(whatChanged({ items: ITEMS, facts: FACTS, since: SINCE, clone: "a" }), 1);
  const folded = lineWith(checkout, 44);
  assert.ok(folded, "the fix is listed");
  assert.deepEqual([[...folded.prs].sort(), [...folded.stories].sort()], [[44, 45], [5, 6]]);
  assert.equal(checkout.lines.filter((line) => line.prs.includes(44) || line.prs.includes(45)).length, 1, "one folded line");
  const onScreen = lineWith(checkout, 46);
  assert.deepEqual([onScreen.text, onScreen.prs], ["Cart button overlaps the price", [46]]);
  assert.equal(checkout.lines.length, 4, "the total, the coupon field, the on-screen fix, the folded line");
});

test("digest: only merges since the point, of this clone; a story merged in two PRs is one line with both", () => {
  const { whatChanged } = lib("story", "changes.js");
  const facts = [...FACTS,
    merged("a-3", 40, "2026-11-19T10:00:00.000Z"), // a first part of #3
    merged("a-4", 39, "2026-11-01T10:00:00.000Z"), // before the point
    merged("b-3", 90, "2026-11-20T10:00:00.000Z"), // another clone's #3
    { ts: "2026-11-21T10:00:00.000Z", story: "a-9", kind: "closed", by: "watcher", data: { pr: 91 } }];
  const groups = whatChanged({ items: ITEMS, facts, since: SINCE, clone: "a" });
  const all = groups.flatMap((group) => group.lines.flatMap((line) => line.prs));
  for (const pr of [39, 90, 91]) assert.ok(!all.includes(pr), `PR #${pr} is not listed`);
  assert.deepEqual([...lineWith(groupOf(groups, 1), 41).prs].sort(), [40, 41]);
  assert.deepEqual(whatChanged({ items: ITEMS, facts: FACTS, since: "2026-11-23T00:00:00.000Z", clone: "a" }), []);
});

// ---------- The project fixture: two main stories, a feature, two folded fixes, merges an hour ago and long ago

/** Stories through the CLI, merged facts written at chosen times → { p, ids, letter } */
function merges(t, config = {}) {
  const p = storyProject(t, config);
  p.ok("main", "add", "Checkout");
  const main = p.id("Checkout");
  p.ok("add", "Cart shows the total", "--kind", "feature", "--parent", String(main));
  p.ok("add", `${EVIL} rounding`, "--kind", "fix", "--parent", String(main));
  p.ok("add", "Cart tests faster", "--kind", "chore", "--parent", String(main));
  p.ok("add", "Old export", "--kind", "feature", "--parent", String(main));
  const ids = { main, cart: p.id("Cart shows the total"), fix: p.id(`${EVIL} rounding`), chore: p.id("Cart tests faster"), old: p.id("Old export") };
  const letter = String(p.facts().find((fact) => fact.kind === "added").story).split("-")[0];
  const { appendFact } = lib("story", "facts.js");
  const file = path.join(p.state, "facts.jsonl");
  const at = (id, pr, when) => appendFact(file, { story: `${letter}-${id}`, kind: "merged", by: "watcher", data: { pr, base: "main" } }, when);
  at(ids.old, 30, Date.parse("2026-11-01T10:00:00.000Z"));
  at(ids.cart, 41, Date.now() - HOUR);
  at(ids.fix, 44, Date.now() - HOUR);
  at(ids.chore, 45, Date.now() - HOUR);
  return { p, ids, letter };
}

// TRICKSTER_RELOAD only where a test sets it (a hook's run would leak it into the others; undefined is left out)
const trickster = (p, args, env = {}) => spawnSync(process.execPath, [CLI, ...args], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 60000, env: { ...process.env, TRICKSTER_RELOAD: undefined, ...env } });
const lineOf = (text, pattern) => text.split(/\r?\n/).find((line) => pattern.test(line));

test("trickster changes --since: the merges after that date by main story; the folded fixes on one line; older ones left out", (t) => {
  const { p, ids } = merges(t);
  const done = trickster(p, ["changes", "--since", "2026-11-10"]);
  assert.equal(done.status, 0, done.stderr);
  assert.match(done.stdout, /Checkout/);
  assert.match(lineOf(done.stdout, /PR #41\b/) || "", new RegExp(`Cart shows the total.*#${ids.cart}\\b|#${ids.cart}\\b.*Cart shows the total`));
  const folded = lineOf(done.stdout, /PR #44\b/) || "";
  assert.match(folded, /PR #45\b/, "both fixes on one line");
  assert.match(folded, new RegExp(`#${ids.fix}\\b`));
  assert.doesNotMatch(done.stdout, /PR #30\b|Old export/);
});

test("trickster changes --since: a date it cannot read is refused, naming --since", (t) => {
  const { p } = merges(t);
  const done = trickster(p, ["changes", "--since", "last tuesday"]);
  assert.notEqual(done.status, 0);
  assert.match(done.stderr, /--since/);
  assert.doesNotMatch(done.stdout, /PR #41/);
});

// ---------- Session start and the saved hand-off

const ghEnv = (p) => {
  const file = path.join(p.dir, "gh.json");
  fs.writeFileSync(file, "[]");
  fs.writeFileSync(`${file}.issues`, "[]");
  return { TRICKSTER_GH: path.join(ROOT, "test", "helpers", "fake-gh.js"), FAKE_GH_FILE: file };
};

test("session start: orchestrate prints what changed since the last session hand-off, by main story", (t) => {
  const { p, ids } = merges(t);
  lib("story", "handoffs.js").saveSession(p.state, "Resume the cart", { now: Date.now() - 2 * HOUR });
  const done = trickster(p, ["story", "orchestrate"], ghEnv(p));
  assert.equal(done.status, 0, done.stderr);
  assert.match(done.stdout, /What changed/i);
  assert.match(done.stdout, /Checkout/);
  assert.match(lineOf(done.stdout, /PR #41\b/) || "", new RegExp(`#${ids.cart}\\b`));
  assert.match(lineOf(done.stdout, /PR #44\b/) || "", /PR #45\b/);
  assert.doesNotMatch(done.stdout, /PR #30\b/, "merged before the last session");
});

test("hand-off: a saved session hand-off carries what changed since the one before", (t) => {
  const { p, ids } = merges(t);
  lib("story", "handoffs.js").saveSession(p.state, "First", { now: Date.now() - 2 * HOUR });
  p.ok("handoff", "session", "Second: the coupons next");
  const shown = p.ok("handoff", "session");
  assert.match(shown, /Second: the coupons next/);
  assert.match(shown, /What changed/i);
  assert.match(lineOf(shown, /PR #41\b/) || "", new RegExp(`#${ids.cart}\\b`));
  assert.match(lineOf(shown, /PR #44\b/) || "", /PR #45\b/);
  assert.doesNotMatch(shown, /PR #30\b/);
});

// ---------- The dashboard

test("dashboard: the What changed page lists the merges by main story, linked to each story, its text escaped; the sidebar links it", async (t) => {
  const { p, ids } = merges(t);
  const dashboard = await serve(t, p.main, { now: Date.now });
  const page = await ask(dashboard, "/changes");
  assert.equal(page.status, 200, page.body.slice(0, 300));
  assert.match(page.body, /Checkout/);
  assert.match(page.body, /PR #41\b/);
  assert.match(page.body, new RegExp(`href="/story/${ids.cart}"`));
  assert.match(page.body, /PR #44\b/);
  assert.match(page.body, /PR #45\b/);
  assert.ok(!page.body.includes(EVIL), "story text escaped");
  const board = await ask(dashboard, "/");
  assert.match(board.body, /href="\/changes"/);
});

// #342 part 1 (docs/specs/board-redesign.md, "What changed"): the side rail's since choice ?since=handoff|24h|7d,
// handoff (the last session hand-off) by default
test("dashboard: /changes?since= picks the point: 24h, 7d, and by default the last session hand-off; the rail links each", async (t) => {
  const { p, ids, letter } = merges(t);
  lib("story", "facts.js").appendFact(path.join(p.state, "facts.jsonl"), { story: `${letter}-${ids.old}`, kind: "merged", by: "watcher", data: { pr: 50, base: "main" } }, Date.now() - 3 * 24 * HOUR);
  lib("story", "handoffs.js").saveSession(p.state, "Before the cart", { now: Date.now() - 2 * HOUR });
  const dashboard = await serve(t, p.main, { now: Date.now });
  const body = async (route) => { const page = await ask(dashboard, route); assert.equal(page.status, 200, route); return page.body; };
  const day = await body("/changes?since=24h"), week = await body("/changes?since=7d"), plain = await body("/changes");
  assert.match(day, /PR #41\b/);
  assert.doesNotMatch(day, /PR #50\b/, "3 days ago is outside 24 h");
  assert.match(week, /PR #50\b/);
  assert.doesNotMatch(week, /PR #30\b/, "November 1 is outside 7 days");
  assert.match(plain, /PR #41\b/);
  assert.doesNotMatch(plain, /PR #50\b/, "the default point is the last hand-off, 2 h ago");
  for (const since of ["handoff", "24h", "7d"]) assert.match(plain, new RegExp(`href="(/changes)?\\?since=${since}"`));
});

/** The version this test project's main pins: the config's `trickster` */
const pinned = (version) => minimalConfig({ project: { name: "shop", owner: "alice" } }).replace(`"trickster": "${PIN}"`, `"trickster": "${version}"`);

test("dashboard header: a dashboard older than the version main pins says so, naming both and the restart; a current one does not", async (t) => {
  const stale = storyProject(t);
  fs.writeFileSync(path.join(stale.main, "trickster.config.json"), pinned(NEWER));
  const old = await serve(t, stale.main);
  const page = (await ask(old, "/")).body;
  assert.match(page, /data-stale/);
  const warning = /<[^>]*data-stale[^>]*>([\s\S]*?)<\//.exec(page)?.[1] || "";
  assert.ok(warning.includes(NEWER) && warning.includes(PIN), warning);
  assert.match(warning, /trickster dashboard --restart/);
  const current = storyProject(t);
  const fresh = await serve(t, current.main);
  assert.doesNotMatch((await ask(fresh, "/")).body, /data-stale/);
});

/** orchestrate without blocking this process (the dashboard under test answers from it); stopped after the test */
const orchestrate = (t, p, env) => new Promise((resolve) => {
  const child = execFile(process.execPath, [CLI, "story", "orchestrate"], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 60000, env: { ...process.env, TRICKSTER_RELOAD: undefined, ...env } },
    (error, stdout, stderr) => resolve({ status: error ? error.code ?? 1 : 0, stdout, stderr }));
  t.after(() => { try { child.kill("SIGKILL"); } catch { /* gone */ } });
});

test("session start: a running dashboard older than main's version is named with the restart; a current one is not", async (t) => {
  const p = storyProject(t);
  fs.writeFileSync(path.join(p.main, "trickster.config.json"), pinned(NEWER));
  const dashboard = await serve(t, p.main);
  const port = dashboard.address().port;
  fs.mkdirSync(p.state, { recursive: true });
  fs.writeFileSync(path.join(p.state, "dashboard.json"), JSON.stringify({ pid: process.pid, port, url: `http://127.0.0.1:${port}/`, token: "t", startedAt: new Date().toISOString() }));
  const env = ghEnv(p);
  const stale = await orchestrate(t, p, env);
  assert.equal(stale.status, 0, stale.stderr);
  const line = lineOf(stale.stdout, /dashboard/i) || "";
  assert.ok(line.includes(PIN) && line.includes(NEWER), stale.stdout);
  assert.match(line, /trickster dashboard --restart/);
  fs.writeFileSync(path.join(p.main, "trickster.config.json"), pinned(PIN));
  const current = await orchestrate(t, p, env);
  assert.doesNotMatch(current.stdout, /dashboard --restart/);
});

test("session start: a running dashboard that answers its ping slowly (a loaded machine, past 1.5 s) is still named when older", async (t) => {
  const p = storyProject(t);
  fs.writeFileSync(path.join(p.main, "trickster.config.json"), pinned(NEWER));
  const http = require("node:http"), SLOW_PING = 2500; // longer than the probe's old 1.5 s
  const slow = http.createServer((req, res) => setTimeout(() => { res.setHeader("content-type", "application/json"); res.end(JSON.stringify({ app: "trickster-dashboard", pid: process.pid, version: PIN })); }, SLOW_PING));
  t.after(() => { slow.closeAllConnections?.(); slow.close(); });
  await new Promise((resolve) => slow.listen(0, "127.0.0.1", resolve));
  const port = slow.address().port;
  fs.mkdirSync(p.state, { recursive: true });
  fs.writeFileSync(path.join(p.state, "dashboard.json"), JSON.stringify({ pid: process.pid, port, url: `http://127.0.0.1:${port}/`, token: "t", startedAt: new Date().toISOString() }));
  const done = await orchestrate(t, p, ghEnv(p));
  assert.equal(done.status, 0, done.stderr);
  const line = lineOf(done.stdout, /dashboard/i) || "";
  assert.ok(line.includes(PIN) && line.includes(NEWER), done.stdout);
});

test("session start: a loaded plugin older than main's version (the pinned hook's TRICKSTER_RELOAD) is named with /reload-plugins", (t) => {
  const p = storyProject(t);
  const env = ghEnv(p);
  const stale = trickster(p, ["story", "orchestrate"], { ...env, TRICKSTER_RELOAD: NEWER });
  assert.equal(stale.status, 0, stale.stderr);
  assert.match(lineOf(stale.stdout, /reload-plugins/) || "", new RegExp(NEWER.replace(/\./g, "\\.")));
  const current = trickster(p, ["story", "orchestrate"], env);
  assert.doesNotMatch(current.stdout, /reload-plugins/);
});
