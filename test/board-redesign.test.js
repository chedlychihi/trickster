// Board redesign part 1 (docs/specs/board-redesign.md, story #342, Test plan part 1 "Rules"): the served Board over the
// board3 fixture (helpers/board3.js). The spec names the behaviour; the page contract these tests hold it by:
//  - header: three `[data-zone="left|middle|right"]`; middle: `[data-inbox-open]` ("Inbox N"), `[data-live-facts]`
//    ("N agents · N checks running"), the last finished run `[data-last-run]` ("Last run: #7 Filters · unit failed · 1 min ago",
//    a link to /runs; none without a run), the red pill `.pill.red` ("N lane red"); right in order: `[data-stale]` (only when
//    older), `[data-needs-pill]` ("N need you"), `[data-live]`, `[data-idea-open]`;
//  - the needs-you popover `[data-needs-pop]` holds one `[data-need="<id>"]` row per need, each with one `.primary` verb;
//  - the stage cells (#355 removed the proportional bar): one `[data-legend="<id>"]` per stage ("Next 4"), a link to `?stage=<id>`
//    (Inbox: `[data-inbox-open]`), a zero stage `muted`;
//  - columns: `<section data-col="<id>">` with its head `[data-col-head="<id>"]` (the count is its last number); a
//    story is an element with `data-story="<id>"`; every card drawn (#370: no `[data-more]`); `[data-over-limit]` in Next's head;
//    an empty stage is a slim strip `[data-empty-strip="<id>"]` (#355: no end rail);
//  - card labels: `.kind-chip`; the main story's short label `[data-main-label]` with the full name in `title`;
//  - panels: `[data-panel="<id>"]` with a head `button[data-fold]` whose `aria-expanded` is the fold state; Done (#370: always open, no fold) is
//    `[data-panel="done"]` with rows `[data-done-row="<id>"]` (seven `[data-cell]`s), the segments `[data-done-seg="all|pr|closed"]`
//    in `[data-done-segs]`, the sub-header `[data-closed-head]` and the closed rows `[data-closed-row="<id>"]` (the same
//    cells, a neutral `[data-reason]` pill); Waiting first use is `[data-panel="first-use"]` (drawn only with a story) with
//    rows `[data-first-use="<id>"]` and `button[data-mark-used]`; there is no rail (`[data-rail]`);
//  - card chips: `[data-agent-chip]` (an agent runs on it), `.kind-chip`, `[data-main-label]`, `[data-route-chip]`; the title
//    `.card-title` is the short title with the full one in its `title`; the header's `[data-last-run]` link to /runs;
//  - under 1100 px: `[data-stage-tabs]` with one `[data-stage-tab="<id>"]` per column (CSS: board-redesign-client).
// By main story is `?group=main` (Flat is the default, dashboard-linked.md:18). Dashboards start on port 0 and stop
// with their test.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { legacyMove } = require("./helpers/stage-moves");
const { board3, serve, ask, byAttr, oneByAttr, attr, text, stamp, HOUR, DAY, lib } = require("./helpers/board3");
const { project, minimalConfig, PIN } = require("./helpers/project");
const { devAfter } = require("./helpers/dev-pin");

const get = async (dashboard, route = "/") => { const answer = await ask(dashboard, route); assert.equal(answer.status, 200, route); return answer.body; };
const COLUMNS = ["todo", "spec", "building", "checks", "look", "merge"];
const lastNumber = (html) => Number(/(\d+)\D*$/.exec(text(html))?.[1]);
const storyIds = (html) => [...html.matchAll(/\sdata-story="(\d+)"/g)].map((hit) => Number(hit[1]));
/** The open stories per column of the fixture's store, and the Inbox without the snoozed */
function expected(where) {
  const items = where.store.read().items.filter((one) => one.level !== "main");
  const n = Object.fromEntries(COLUMNS.map((id) => [id, items.filter((one) => (one.stage === "tests" ? "spec" : one.stage) === id).length]));
  n.inbox = items.filter((one) => one.stage === "inbox" && !(one.snoozeUntil && Date.parse(one.snoozeUntil) > Date.now())).length;
  return n;
}
/** A small project: `todo` stories in Next, plus stories moved to the given stages; config: more config */
function small(t, { todo = 1, stages = [], config = {} } = {}) {
  const where = project(t, { config: minimalConfig({ project: { name: "shop", owner: "alice" }, ...config }) });
  const store = lib("story", "store.js").openStore(where.main);
  const { addStory, setStory } = lib("story", "stories.js");
  const add = (title) => store.change((list) => addStory(list, { title, kind: "feature", doneWhen: ["x"] }, { by: "claude", config: store.config })).item.id;
  const move = (id, stage, fields = {}) => legacyMove(store, id, stage, fields);
  for (let i = 1; i <= todo; i += 1) add(`Next story ${i}`);
  for (const stage of stages) { const id = add(`In ${stage}`); move(id, "spec"); if (stage !== "spec") move(id, "building", { branch: `feature/a-${id}-x` }); }
  return { ...where, store, add, move };
}

test("header: three zones on one line; left Board · project · branch; middle Inbox, live facts, red lane pill; right needs pill, live, + Idea in that order", async (t) => {
  const where = board3(t);
  const page = await get(await serve(t, where.main));
  const [left, middle, right] = ["left", "middle", "right"].map((zone) => oneByAttr(page, "data-zone", zone));
  assert.match(text(left), /Board/);
  assert.match(text(left), /shop/);
  assert.match(text(left), /\bmain\b/, "the branch");
  assert.match(text(oneByAttr(middle, "data-inbox-open")), /^Inbox 4\b/);
  assert.equal(text(oneByAttr(middle, "data-live-facts")), "2 agents · 2 checks running");
  assert.equal(attr(byAttr(middle, "data-ui", "pill").find((one) => text(one) === "1 lane red") || "", "data-status"), "red", "the red lane pill is a ui pill");
  const at = ["data-needs-pill", "data-live", "data-idea-open"].map((name) => right.search(new RegExp(`\\s${name}\\b`)));
  assert.ok(at.every((index) => index >= 0), `right zone holds the pill, live and Idea: ${at}`);
  assert.deepEqual([...at].sort((a, b) => a - b), at, "needs pill, live, + Idea");
  assert.match(text(oneByAttr(right, "data-needs-pill")), /\b3 need you\b/);
});

test("header: no red lane pill when no lane is red", async (t) => {
  const page = await get(await serve(t, board3(t, { withRuns: false }).main));
  const middle = oneByAttr(page, "data-zone", "middle");
  assert.match(text(oneByAttr(middle, "data-live-facts")), /^2 agents · 0 checks running$/);
  assert.doesNotMatch(middle, /lane red/);
});

test("header: the stale-version pill sits in the right zone before the needs-you pill", async (t) => {
  const where = board3(t);
  const config = JSON.parse(fs.readFileSync(path.join(where.main, "trickster.config.json"), "utf8"));
  fs.writeFileSync(path.join(where.main, "trickster.config.json"), JSON.stringify({ ...config, trickster: devAfter(PIN) }));
  const right = oneByAttr(await get(await serve(t, where.main)), "data-zone", "right");
  const stale = right.search(/\sdata-stale\b/), needs = right.search(/\sdata-needs-pill\b/);
  assert.ok(stale >= 0 && needs > stale, `stale pill then needs pill: ${stale}, ${needs}`);
});

test("needs-you popover: one row per need with its id and why, one filled verb each; the pill's count equals the rows", async (t) => {
  const page = await get(await serve(t, board3(t).main));
  const n = Number(/(\d+) need/.exec(text(oneByAttr(page, "data-needs-pill")))?.[1]);
  const rows = byAttr(oneByAttr(page, "data-needs-pop"), "data-need");
  assert.equal(rows.length, n);
  assert.deepEqual(rows.map((row) => Number(attr(row, "data-need"))).sort((a, b) => a - b), [8, 9, 11]);
  for (const row of rows) assert.equal((row.match(/class="[^"]*\bprimary\b/g) || []).length, 1, `one filled verb: ${text(row)}`);
  assert.match(text(rows.find((row) => attr(row, "data-need") === "11")), /#11.*Which tax rule applies\?/);
});

test("stage counts: the labelled cells, the column heads and the ?stage= filter agree (rewritten for #355: no proportional bar)", async (t) => {
  const where = board3(t);
  const dashboard = await serve(t, where.main);
  const page = await get(dashboard);
  const want = expected(where);
  assert.equal(byAttr(page, "data-stage-bar").length, 0, "the proportional bar is gone");
  for (const id of ["inbox", ...COLUMNS]) assert.equal(lastNumber(oneByAttr(page, "data-legend", id)), want[id], `legend ${id}`);
  for (const id of COLUMNS) {
    assert.equal(lastNumber(oneByAttr(page, "data-col-head", id)), want[id], `column head ${id}`);
    const filtered = await get(dashboard, `/?stage=${id}`);
    assert.equal(storyIds(oneByAttr(filtered, "data-col", id)).length, want[id], `?stage=${id}`);
  }
});

test("legend: an item links to ?stage=<id> and that page shows only that stage; Inbox opens the drawer", async (t) => {
  const where = board3(t);
  const dashboard = await serve(t, where.main);
  const page = await get(dashboard);
  assert.match(oneByAttr(page, "data-legend", "building"), /href="\/?\?stage=building"/);
  assert.match(oneByAttr(page, "data-legend", "inbox"), /\sdata-inbox-open\b/);
  const filtered = await get(dashboard, "/?stage=building");
  const shown = [...new Set(byAttr(filtered, "data-col").flatMap(storyIds))].sort((a, b) => a - b);
  assert.deepEqual(shown, [6, 12, 14], "only the Build stories");
});

test("Next: the server draws all 35 rows with no '+N more' line, the head counts 35; the over-limit pill reads dashboard.wip.todo (default 20)", async (t) => {
  const crowded = small(t, { todo: 35 });
  const page = await get(await serve(t, crowded.main));
  const next = oneByAttr(page, "data-col", "todo");
  assert.equal(storyIds(next).length, 35, "#370: no 30-card cap");
  assert.equal(byAttr(page, "data-more").length, 0, "#370: no '+N more in <stage>' line");
  assert.equal(lastNumber(oneByAttr(page, "data-col-head", "todo")), 35);
  assert.equal(lastNumber(oneByAttr(page, "data-legend", "todo")), 35);
  assert.ok(byAttr(oneByAttr(page, "data-col-head", "todo"), "data-over-limit").length, "35 is over the default 20");
  assert.equal(attr(byAttr(oneByAttr(page, "data-col-head", "todo"), "data-ui", "pill").find((one) => text(one) === "over limit") || "", "data-status"), "amber", "a ui pill");
  const roomy = small(t, { todo: 35, config: { dashboard: { wip: { todo: 50 } } } });
  assert.equal(byAttr(oneByAttr(await get(await serve(t, roomy.main)), "data-col-head", "todo"), "data-over-limit").length, 0, "35 is within 50");
});

test("empty columns are slim strips in place with their counts, legend muted; a story arriving unfolds its column (rewritten for #355: no end rail)", async (t) => {
  const where = small(t, { todo: 1, stages: ["building"] });
  const dashboard = await serve(t, where.main);
  const page = await get(dashboard);
  assert.deepEqual(byAttr(page, "data-empty-strip").map((one) => attr(one, "data-empty-strip")), ["inbox", "spec", "checks", "look", "merge", "done"]);
  for (const one of byAttr(page, "data-empty-strip")) assert.equal(lastNumber(one), 0);
  assert.equal(byAttr(page, "data-col", "spec").length, 0, "no Spec panel");
  assert.ok(byAttr(page, "data-col", "todo").length && byAttr(page, "data-col", "building").length);
  assert.match(attr(oneByAttr(page, "data-legend", "spec"), "class") || "", /\bmuted\b/);
  where.move(where.add("Arrives in Spec"), "tests");
  const after = await get(dashboard);
  assert.equal(byAttr(after, "data-col", "spec").length, 1, "Spec unfolds");
  assert.equal(byAttr(after, "data-empty-strip", "spec").length, 0);
});

/** board3 plus shipped stories (newest 2 h, 5 h, 2.5 d ago); 16, 20 and 21 are shipped already; 17, 18, 19 are closed without a PR */
function withDone(t) {
  const where = board3(t);
  const done = (title, ms, pr, extra = {}) => {
    const id = where.add({ title, kind: "feature" });
    where.move(id, "spec"); where.move(id, "building", { branch: `feature/a-${id}-d` }); where.move(id, "done", { pr });
    where.patch(id, { doneAt: stamp(ms), updatedAt: stamp(ms), resolution: { kind: "done", pr, by: "you", at: stamp(ms) }, ...extra });
    return id;
  };
  const newest = done("Newest shipped", 2 * HOUR, 60, { pictures: [{ path: "/x/before.png", by: "you" }, { path: "/x/after.png", by: "you" }] });
  const second = done("Second shipped", 5 * HOUR, 61);
  const third = done("Third shipped", 2.5 * DAY, 62);
  where.patch(20, { resolution: { kind: "done", pr: 7, by: "you", at: stamp(4 * DAY) }, link: { pr: 7 } });
  return { where, newest, second, third };
}

test("Done: always open, its head 'Done N' is no fold button; it holds the All / With PR / Closed without PR segments with their counts", async (t) => {
  const { where } = withDone(t);
  const panel = oneByAttr(await get(await serve(t, where.main)), "data-panel", "done");
  assert.equal(byAttr(panel, "data-fold").length, 0, "#370: not collapsible");
  assert.match(text(oneByAttr(panel, "data-done-head")), /^Done 9$/);
  const segs = byAttr(oneByAttr(panel, "data-done-segs"), "data-done-seg");
  assert.deepEqual(segs.map((one) => [attr(one, "data-done-seg"), text(one)]), [["all", "All 9"], ["pr", "With PR 6"], ["closed", "Closed without PR 3"]]);
  assert.equal(attr(segs[0], "aria-pressed"), "true", "All is on");
});

test("Done: open, the shipped rows newest first with the PR and the last picture, then 'Closed without PR' rows in the same panel with the same columns and a neutral reason pill in place of the PR pill", async (t) => {
  const { where, newest, second, third } = withDone(t);
  const panel = oneByAttr(await get(await serve(t, where.main), "/api/part/done"), "data-panel", "done"); // the first page holds the count only (#659)
  const rows = byAttr(panel, "data-done-row").map((row) => Number(attr(row, "data-done-row")));
  assert.deepEqual(rows, [newest, second, 16, third, 20, 21], "newest first, the closed ones apart");
  const top = oneByAttr(panel, "data-done-row", newest);
  assert.match(text(top), /PR #60/);
  assert.match(top, /<img\b[^>]*src="\/api\/pictures\/after\.png"[^>]*>/);
  assert.match(top, /<img\b[^>]*loading="lazy"/);
  assert.doesNotMatch(panel, /class="[^"]*\bextra\b/, "#370: every row drawn alike, none waits for a segment");
  assert.equal(byAttr(panel, "data-done-more").length, 0, "#370: no '+N more · pick ...' line");
  const head = oneByAttr(panel, "data-closed-head");
  assert.match(text(head), /^Closed without PR 3/);
  assert.ok(panel.indexOf("data-done-row") < panel.indexOf("data-closed-head") && panel.indexOf("data-closed-head") < panel.indexOf("data-closed-row"), "the sub-header sits between the rows");
  const closed = byAttr(panel, "data-closed-row");
  assert.deepEqual(closed.map((row) => Number(attr(row, "data-closed-row"))), [18, 17, 19], "newest first");
  const cells = (row) => byAttr(row, "data-cell").length;
  for (const row of closed) {
    assert.equal(cells(row), cells(top), "the same columns as a Done row");
    assert.doesNotMatch(row, /pr-green|PR #/, "no PR pill");
    assert.equal(attr(byAttr(oneByAttr(row, "data-reason"), "data-ui", "pill")[0] || "", "data-status"), "faint", "a neutral ui pill");
  }
  assert.equal(text(oneByAttr(closed[1], "data-reason")), "moved to #4");
  assert.equal(text(oneByAttr(closed[0], "data-reason")), "duplicate of #4");
  assert.doesNotMatch(panel, /<script>alert/, "a hostile decline reason is escaped");
  assert.match(text(closed[2]), /Not needed "><script>alert\(1\)<\/script>/, "and shown as text");
});


test("under 1100 px: stage tabs, one per column with its count", async (t) => {
  const where = board3(t);
  const page = await get(await serve(t, where.main));
  const want = expected(where);
  const tabs = byAttr(oneByAttr(page, "data-stage-tabs"), "data-stage-tab");
  assert.deepEqual(tabs.map((tab) => attr(tab, "data-stage-tab")), COLUMNS);
  for (const tab of tabs) assert.equal(lastNumber(tab), want[attr(tab, "data-stage-tab")]);
});

// ---- #376 (docs/specs/switch-part-b.md): old Done leaves the Done lists; the idle-slot line in the In flight band

const patchStory = (where, id, fields) => where.store.change((list) => ({ status: 200, list: { ...list, items: list.items.map((one) => (one.id === id ? { ...one, ...fields } : one)) }, item: list.items.find((one) => one.id === id) }));

test("Done: a Done story over 14 days old leaves the board's Done list and the to-do list's Done (its resolution's time without a doneAt) (#376)", async (t) => {
  const where = small(t, { todo: 3 });
  const ago = (days) => new Date(Date.now() - days * DAY).toISOString();
  patchStory(where, 1, { stage: "done", doneAt: ago(15), closedBy: { by: "merge", pr: 5 }, resolution: { kind: "done", pr: 5, by: "watcher", at: ago(15) } });
  patchStory(where, 2, { stage: "done", doneAt: ago(3), closedBy: { by: "merge", pr: 6 }, resolution: { kind: "done", pr: 6, by: "watcher", at: ago(3) } });
  patchStory(where, 3, { stage: "done", doneAt: null, resolution: { kind: "wont-do", reason: "not needed", by: "you", at: ago(15) } });
  const dashboard = await serve(t, where.main);
  const board = await get(dashboard, "/api/part/done"); // the Done cards load when opened (#659)
  assert.equal(byAttr(board, "data-done-row", "2").length, 1, "3 days old: shown");
  assert.equal(byAttr(board, "data-done-row", "1").length, 0, "15 days old: hidden");
  assert.equal(byAttr(board, "data-closed-row", "3").length, 0, "15 days old by its resolution: hidden");
  const done = oneByAttr(await get(dashboard, "/todo"), "data-group", "done");
  assert.deepEqual([...new Set(storyIds(done))], [2]);
});

test("idle slot: the In flight band says which ready story waits for a free builder slot; Light has no slot (#376)", async (t) => {
  const where = small(t, { todo: 2 });
  const { spawnSync } = require("node:child_process");
  const mode = (name) => assert.equal(spawnSync("git", ["config", "--local", "trickster.mode", name], { cwd: where.main, windowsHide: true, timeout: 30000 }).status, 0);
  legacyMove(where.store, 1, "tests", { branch: "feature/a-1-x" }); // the branch is ahead of the base in the view: #1 is in work
  const written = where.store.record({ story: "1", kind: "tests-written", by: "test-writer", data: { branch: "feature/a-1-x", commit: "abc1234", failing: 1 } });
  assert.equal(written.error, undefined);
  // a builder on #2 holds one of Normal's two slots (and draws the band); the other is free
  assert.equal(where.store.record({ story: "2", kind: "agent-started", by: "hook", data: { role: "builder", branch: "feature/a-2-x" } }).error, undefined);
  fs.writeFileSync(path.join(where.store.dir, "agents-active.json"), JSON.stringify([{ role: "builder", job: "#2 Next story 2", since: new Date().toISOString() }]));
  mode("normal");
  const dashboard = await serve(t, where.main);
  assert.match(text(oneByAttr(await get(dashboard), "data-inflight")), /Idle slot: #1 is ready/);
  mode("light");
  assert.doesNotMatch(await get(dashboard), /Idle slot/);
});
