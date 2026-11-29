// Board redesign part 1 (docs/specs/board-redesign.md, story #342, Test plan part 1 "Rules"): the served Board over the
// board3 fixture (helpers/board3.js). The spec names the behaviour; the page contract these tests hold it by:
//  - header: three `[data-zone="left|middle|right"]`; middle: `[data-inbox-open]` ("Inbox N"), `[data-live-facts]`
//    ("N agents · N checks running"), the last finished run `[data-last-run]` ("Last run: #7 Filters · unit failed · 1 min ago",
//    a link to /runs; none without a run), the red pill `.pill.red` ("N lane red"); right in order: `[data-stale]` (only when
//    older), `[data-needs-pill]` ("N need you"), `[data-live]`, `[data-idea-open]`;
//  - the needs-you popover `[data-needs-pop]` holds one `[data-need="<id>"]` row per need, each with one `.primary` verb;
//  - the stage bar `[data-stage-bar]`: one `[data-stage-seg="<id>"]` per stage with stories, sized by `width:P%` or
//    `flex:N` in its style; the legend: one `[data-legend="<id>"]` per stage ("Next 4"), a link to `?stage=<id>`
//    (Inbox: `[data-inbox-open]`), a zero stage `muted`;
//  - columns: `<section data-col="<id>">` with its head `[data-col-head="<id>"]` (the count is its last number); a
//    story is an element with `data-story="<id>"`; `[data-more]` "+N more in Next"; `[data-over-limit]` in Next's head;
//    empty stages fold into `[data-end-rail]` as `[data-end-stage="<id>"]`;
//  - card labels: `.kind-chip`; the main story's short label `[data-main-label]` with the full name in `title`;
//  - panels: `[data-panel="<id>"]` with a head `button[data-fold]` whose `aria-expanded` is the fold state; Done is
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
  const move = (id, stage, fields = {}) => store.change((list) => setStory(list, String(id), { stage, ...fields }, { by: "claude", config: store.config }));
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
  assert.match(middle, /class="[^"]*\bpill\b[^"]*\bred\b[^"]*"[^>]*>1 lane red</);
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

test("stage bar: each segment's share matches its stage's count; bar, legend, column heads and the ?stage= filter agree", async (t) => {
  const where = board3(t);
  const dashboard = await serve(t, where.main);
  const page = await get(dashboard);
  const want = expected(where);
  const segs = byAttr(oneByAttr(page, "data-stage-bar"), "data-stage-seg");
  const size = (seg) => Number((/width:\s*([\d.]+)%/.exec(attr(seg, "style") || "") || /flex(?:-grow)?:\s*([\d.]+)/.exec(attr(seg, "style") || ""))?.[1]);
  const ids = segs.map((seg) => attr(seg, "data-stage-seg"));
  const total = ids.reduce((sum, id) => sum + want[id], 0), sizes = segs.map(size), sum = sizes.reduce((a, b) => a + b, 0);
  assert.ok(ids.length >= 7 && ["inbox", ...COLUMNS].every((id) => ids.includes(id)), `a segment per stage: ${ids}`);
  ids.forEach((id, i) => assert.ok(Math.abs(sizes[i] / sum - want[id] / total) < 0.01, `${id}: ${sizes[i]} of ${sum} for ${want[id]} of ${total}`));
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

test("Next: the server draws 30 rows of 35, '+5 more in Next', the head counts 35; the over-limit pill reads dashboard.wip.todo (default 20)", async (t) => {
  const crowded = small(t, { todo: 35 });
  const page = await get(await serve(t, crowded.main));
  const next = oneByAttr(page, "data-col", "todo");
  assert.equal(storyIds(next).length, 30);
  assert.match(text(oneByAttr(page, "data-more")), /\+5 more in Next/);
  assert.equal(lastNumber(oneByAttr(page, "data-col-head", "todo")), 35);
  assert.equal(lastNumber(oneByAttr(page, "data-legend", "todo")), 35);
  assert.ok(byAttr(oneByAttr(page, "data-col-head", "todo"), "data-over-limit").length, "35 is over the default 20");
  const roomy = small(t, { todo: 35, config: { dashboard: { wip: { todo: 50 } } } });
  assert.equal(byAttr(oneByAttr(await get(await serve(t, roomy.main)), "data-col-head", "todo"), "data-over-limit").length, 0, "35 is within 50");
});

test("empty columns fold into the end rail with their counts, legend muted; a story arriving unfolds its column", async (t) => {
  const where = small(t, { todo: 1, stages: ["building"] });
  const dashboard = await serve(t, where.main);
  const page = await get(dashboard);
  const rail = oneByAttr(page, "data-end-rail");
  assert.deepEqual(byAttr(rail, "data-end-stage").map((one) => attr(one, "data-end-stage")), ["spec", "checks", "look", "merge"]);
  for (const one of byAttr(rail, "data-end-stage")) assert.equal(lastNumber(one), 0);
  assert.equal(byAttr(page, "data-col", "spec").length, 0, "no Spec panel");
  assert.ok(byAttr(page, "data-col", "todo").length && byAttr(page, "data-col", "building").length);
  assert.match(attr(oneByAttr(page, "data-legend", "spec"), "class") || "", /\bmuted\b/);
  where.move(where.add("Arrives in Spec"), "spec");
  const after = await get(dashboard);
  assert.equal(byAttr(after, "data-col", "spec").length, 1, "Spec unfolds");
  assert.equal(byAttr(oneByAttr(after, "data-end-rail"), "data-end-stage", "spec").length, 0);
});

const kindChipOf = (card) => { const chip = byAttr(card, "class").find((one) => /class="[^"]*\bkind-chip\b/.test(one.slice(0, one.indexOf(">")))); assert.ok(chip, "the card has a kind chip"); return chip; };
const cardOf = (page, id) => oneByAttr(page, "data-story", id);
const writeAgents = (where, agents) => fs.writeFileSync(path.join(where.dir, "agents-active.json"), JSON.stringify(agents));

test("card labels: Feature accent, Fix and Chore neutral (never red), an extension kind its own neutral chip, kind other shown as Docs; the main story's label is its letter and the direct parent's id, the full name in title", async (t) => {
  const where = board3(t, { config: { extensions: [{ kind: "kind", name: "screens", like: "fix" }] } });
  where.patch(13, { kind: "screens" });
  const main = where.store.change((list) => lib("story", "mains.js").mainStory(list, "add", ["B. Dashboard parity"], { config: where.store.config, by: "you" })).item.id;
  const child = where.add({ title: "Board header", kind: "feature", parent: main });
  const part = where.add({ title: "Board header part", kind: "other" });
  where.patch(part, { parent: child }); // raw: the CLI refuses two levels, a list a part came from may hold one
  const page = await get(await serve(t, where.main));
  const chip = (id) => kindChipOf(cardOf(page, id));
  const style = (one) => attr(one, "style") || attr(one, "class");
  assert.equal(text(chip(13)), "Screens", "an extension kind shows its name");
  assert.equal(style(chip(13)), style(chip(7)), "and looks like Fix and Chore");
  assert.equal(text(chip(part)), "Docs", "kind other shows as Docs");
  assert.doesNotMatch(page, />Other</);
  assert.equal(style(chip(7)), style(chip(12)), "Fix and Chore share the neutral look");
  assert.doesNotMatch(style(chip(7)), /red|kind-fix/);
  assert.notEqual(style(chip(4)), style(chip(7)), "Feature has the accent");
  const label = oneByAttr(cardOf(page, child), "data-main-label");
  assert.equal(text(label), `B · #${main}`);
  assert.equal(attr(label, "title"), "B. Dashboard parity");
  assert.equal(text(oneByAttr(cardOf(page, part), "data-main-label")), `B · #${child}`, "the top main story's letter, the direct parent's id");
});

test("chips: a Next card carries the kind, the main story and the route chip, and the agent chip while an agent runs on it", async (t) => {
  const where = board3(t);
  where.patch(4, { route: { path: "risky", by: "auto", why: "risky: x" } });
  writeAgents(where, [{ role: "builder", job: "#4 Cart total", since: stamp(5 * 60000), doing: "Edit scripts/cart.js" }]);
  const card = cardOf(await get(await serve(t, where.main)), 4);
  assert.doesNotMatch(card, /sr-only/, "the kind chip is drawn, not hidden for screen readers");
  assert.equal(text(kindChipOf(card)), "Feature");
  assert.equal(text(oneByAttr(card, "data-main-label")), "#1");
  assert.equal(text(oneByAttr(card, "data-route-chip")), "risky");
  assert.equal(text(oneByAttr(card, "data-agent-chip")), "builder");
});

test("chips: a Checks card with a running agent has the agent chip first, then kind and main story; no route chip when the story has no route", async (t) => {
  const page = await get(await serve(t, board3(t).main));
  const card = cardOf(page, 7);
  assert.equal(text(oneByAttr(card, "data-agent-chip")), "reviewer", "the agent running on #7");
  assert.equal(text(kindChipOf(card)), "Fix");
  assert.equal(text(oneByAttr(card, "data-main-label")), "#2");
  assert.equal(byAttr(card, "data-route-chip").length, 0);
  assert.ok(card.indexOf("data-agent-chip") < card.indexOf("kind-chip") && card.indexOf("kind-chip") < card.indexOf("data-main-label"), "agent, kind, main story");
  assert.equal(byAttr(cardOf(page, 5), "data-agent-chip").length, 0, "no agent on #5: no chip");
});

test("short title: the text before the first colon, else the first ~40 characters on a word boundary; the full title in the tooltip, on Next rows and rich cards", async (t) => {
  const where = board3(t);
  const colon = "Dashboard shows dead checks as running: a run counts as running only while its pid is alive";
  const plain = "Make the Board columns take the freed width when the rail is gone for good now";
  where.patch(4, { title: colon });
  where.patch(7, { title: colon });
  where.patch(5, { title: plain });
  const page = await get(await serve(t, where.main));
  const title = (id) => oneByAttr(cardOf(page, id), "class", "card-title");
  for (const id of [4, 7]) {
    assert.equal(text(title(id)), "Dashboard shows dead checks as running", `#${id} up to the colon`);
    assert.equal(attr(title(id), "title"), colon, `#${id} full title in the tooltip`);
  }
  const shown = text(title(5));
  assert.ok(shown.endsWith("…") && shown.length <= 41, `cut with an ellipsis: ${shown}`);
  assert.ok(plain.startsWith(shown.slice(0, -1)) && plain[shown.length - 1] === " ", `on a word boundary: ${shown}`);
  assert.equal(attr(title(5), "title"), plain);
  assert.equal(text(title(6)), "Search box", "a short title is shown whole");
});

test("header: the Last run line names the newest finished run's story, its result and age, and links to Runs; none without a finished run", async (t) => {
  const middle = oneByAttr(await get(await serve(t, board3(t).main)), "data-zone", "middle");
  const line = oneByAttr(middle, "data-last-run");
  assert.match(text(line), /^Last run: #7 Filters unit failed 1 min ago/);
  assert.equal(attr(line, "href"), "/runs");
  assert.match(oneByAttr(line, "data-last-result"), /class="[^"]*\bpill\b[^"]*\bred\b/, "a failure is the one red cue");
  const quiet = oneByAttr(await get(await serve(t, board3(t, { withRuns: false }).main)), "data-zone", "middle");
  assert.equal(byAttr(quiet, "data-last-run").length, 0);
});

test("no rail: Agents and last runs are gone from the Board; the columns take the width", async (t) => {
  const page = await get(await serve(t, board3(t).main));
  const grid = oneByAttr(page, "data-board-grid");
  assert.equal(byAttr(page, "data-rail").length, 0, "no rail");
  assert.equal(byAttr(page, "data-panel", "agents").length, 0);
  assert.doesNotMatch(page, /Agents and last runs|class="tl-row"|class="agent-line"/);
  assert.equal(byAttr(grid, "data-part").filter((one) => /data-part="(?:rail-agents|first-use)"/.test(one)).length, 0, "nothing sits beside the columns");
  assert.ok(byAttr(grid, "data-board-cols").length, "the columns are in the grid");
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

test("Done: folded by default with 'Done N · latest #id title · age · n closed without PR'; the head holds the All / With PR / Closed without PR segments with their counts", async (t) => {
  const { where, newest } = withDone(t);
  const panel = oneByAttr(await get(await serve(t, where.main)), "data-panel", "done");
  assert.equal(attr(oneByAttr(panel, "data-fold"), "aria-expanded"), "false", "folded by default");
  assert.match(text(oneByAttr(panel, "data-fold")), new RegExp(`Done 9 · latest #${newest} Newest shipped · 2 h ago · 3 closed without PR`));
  const segs = byAttr(oneByAttr(panel, "data-done-segs"), "data-done-seg");
  assert.deepEqual(segs.map((one) => [attr(one, "data-done-seg"), text(one)]), [["all", "All 9"], ["pr", "With PR 6"], ["closed", "Closed without PR 3"]]);
  assert.equal(attr(segs[0], "aria-pressed"), "true", "All is on");
});

test("Done: open, the shipped rows newest first with the PR and the last picture, then 'Closed without PR' rows in the same panel with the same columns and a neutral reason pill in place of the PR pill", async (t) => {
  const { where, newest, second, third } = withDone(t);
  const panel = oneByAttr(await get(await serve(t, where.main)), "data-panel", "done");
  const rows = byAttr(panel, "data-done-row").map((row) => Number(attr(row, "data-done-row")));
  assert.deepEqual(rows, [newest, second, 16, third, 20, 21], "newest first, the closed ones apart");
  const top = oneByAttr(panel, "data-done-row", newest);
  assert.match(text(top), /PR #60/);
  assert.match(top, /<img\b[^>]*src="\/api\/pictures\/after\.png"[^>]*>/);
  assert.match(top, /<img\b[^>]*loading="lazy"/);
  assert.match(attr(oneByAttr(panel, "data-done-row", 21), "class"), /\bextra\b/, "the sixth shipped row waits for the With PR view");
  assert.match(text(oneByAttr(panel, "data-done-more")), /^\+1 more done\b/);
  const head = oneByAttr(panel, "data-closed-head");
  assert.match(text(head), /^Closed without PR 3/);
  assert.ok(panel.indexOf("data-done-row") < panel.indexOf("data-closed-head") && panel.indexOf("data-closed-head") < panel.indexOf("data-closed-row"), "the sub-header sits between the rows");
  const closed = byAttr(panel, "data-closed-row");
  assert.deepEqual(closed.map((row) => Number(attr(row, "data-closed-row"))), [18, 17, 19], "newest first");
  const cells = (row) => byAttr(row, "data-cell").length;
  for (const row of closed) {
    assert.equal(cells(row), cells(top), "the same columns as a Done row");
    assert.doesNotMatch(row, /pr-green|PR #/, "no PR pill");
    assert.match(oneByAttr(row, "data-reason"), /class="[^"]*\bpill\b/, "a pill");
    assert.doesNotMatch(oneByAttr(row, "data-reason"), /class="[^"]*\b(?:green|red|amber)\b/, "neutral");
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
