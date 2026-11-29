// Board redesign part 1 (docs/specs/board-redesign.md, story #342, Test plan part 1 "Rules"): the served Board over the
// board3 fixture (helpers/board3.js). The spec names the behaviour; the page contract these tests hold it by:
//  - header: three `[data-zone="left|middle|right"]`; middle: `[data-inbox-open]` ("Inbox N"), `[data-live-facts]`
//    ("N agents · N checks running"), the red pill `.pill.red` ("N lane red"); right in order: `[data-stale]` (only when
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
//    `[data-panel="done"]` with rows `[data-done-row="<id>"]` and the fold `[data-panel="closed"]`; Waiting first use
//    is `[data-panel="first-use"]` with rows `[data-first-use="<id>"]` and `button[data-mark-used]`;
//  - under 1100 px: `[data-stage-tabs]` with one `[data-stage-tab="<id>"]` per column (CSS: board-redesign-client).
// By main story is `?group=main` (Flat is the default, dashboard-linked.md:18). Dashboards start on port 0 and stop
// with their test.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { board3, serve, ask, post, byAttr, oneByAttr, attr, text, stamp, HOUR, DAY, lib } = require("./helpers/board3");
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

test("card labels: Feature accent, Fix and Chore neutral (never red), no chip for another kind; the main story's short label with its full name in title", async (t) => {
  const where = board3(t, { config: { extensions: [{ kind: "kind", name: "screens", like: "fix" }] } });
  where.patch(13, { kind: "screens" });
  const main = where.store.change((list) => lib("story", "mains.js").mainStory(list, "add", ["B. Dashboard parity"], { config: where.store.config, by: "you" })).item.id;
  const child = where.add({ title: "Board header", kind: "feature", parent: main });
  const page = await get(await serve(t, where.main));
  const card = (id) => oneByAttr(page, "data-story", id);
  const chip = (id) => byAttr(card(id), "class", undefined).find((one) => /class="[^"]*\bkind-chip\b/.test(one));
  const style = (one) => attr(one, "style") || attr(one, "class");
  assert.equal(chip(13), undefined, "no chip for a kind other than feature, fix and chore");
  assert.doesNotMatch(page, />Other</);
  assert.equal(style(chip(7)), style(chip(12)), "Fix and Chore share the neutral look");
  assert.doesNotMatch(style(chip(7)), /red|kind-fix/);
  assert.notEqual(style(chip(4)), style(chip(7)), "Feature has the accent");
  const label = oneByAttr(card(child), "data-main-label");
  assert.equal(text(label), `B · #${main}`);
  assert.equal(attr(label, "title"), "B. Dashboard parity");
});

test("Done: folded by default with 'Done N · latest #id title · age'; open, 5 rows newest first with the PR and the last picture; the Closed-without-PR fold", async (t) => {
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
  const page = await get(await serve(t, where.main));
  const panel = oneByAttr(page, "data-panel", "done");
  assert.equal(attr(oneByAttr(panel, "data-fold"), "aria-expanded"), "false", "folded by default");
  assert.match(text(panel), new RegExp(`Done 6 · latest #${newest} Newest shipped · 2 h ago`));
  const rows = byAttr(panel, "data-done-row").map((row) => Number(attr(row, "data-done-row")));
  assert.deepEqual(rows.slice(0, 5), [newest, second, 16, third, 20], "newest first, the closed ones apart");
  const top = oneByAttr(panel, "data-done-row", newest);
  assert.match(text(top), /PR #60/);
  assert.match(top, /<img\b[^>]*src="\/api\/pictures\/after\.png"[^>]*>/);
  assert.match(top, /<img\b[^>]*loading="lazy"/);
  const closed = oneByAttr(panel, "data-panel", "closed");
  assert.match(text(closed), /Closed without PR \(3\)/);
  assert.match(text(closed), /moved to #4/);
  assert.match(text(closed), /duplicate of #4/);
  assert.deepEqual(byAttr(closed, "data-done-row").length, 0, "the closed ones are not Done rows");
  assert.doesNotMatch(panel, /<script>alert/, "a hostile decline reason is escaped");
  assert.match(text(closed), /Not needed "><script>alert\(1\)<\/script>/, "and shown as text");
});

test("Waiting first use: stories with a first-use waiting fact, Done left out; Mark used writes first-use done and the row goes", async (t) => {
  const { storyProject } = require("./helpers/story-mgmt");
  const p = storyProject(t, { project: { name: "shop", owner: "alice" } });
  p.ok("add", "Lane lock", "--kind", "feature");
  p.ok("add", "Shipped long ago", "--kind", "feature");
  const [open, shipped] = [p.id("Lane lock"), p.id("Shipped long ago")];
  for (const id of [open, shipped]) p.ok("fact", String(id), "first-use", "waiting");
  p.ok("add", "<script>alert(1)</script> tool", "--kind", "feature");
  const hostile = p.id("<script>alert(1)</script> tool");
  p.ok("fact", String(hostile), "first-use", "waiting", "--data", JSON.stringify({ try: "<img src=x onerror=alert(2)>" }));
  const store = lib("story", "store.js").openStore(p.main);
  store.change((list) => ({ status: 200, list: { ...list, items: list.items.map((one) => (one.id === shipped ? { ...one, stage: "done" } : one)) }, item: list.items[0] }));
  const dashboard = await serve(t, p.main);
  const rail = oneByAttr(await get(dashboard), "data-panel", "first-use");
  assert.deepEqual(byAttr(rail, "data-first-use").map((row) => Number(attr(row, "data-first-use"))), [open, hostile]);
  const evil = oneByAttr(rail, "data-first-use", hostile);
  assert.doesNotMatch(evil, /<script>|<img/, "a hostile title and Try text are escaped");
  assert.match(text(evil), /<script>alert\(1\)<\/script> tool.*Try: <img src=x onerror=alert\(2\)>/);
  const row = oneByAttr(rail, "data-first-use", open);
  assert.match(text(row), new RegExp(`#${open}.*Lane lock`));
  assert.match(text(oneByAttr(row, "data-mark-used")), /Mark used/);
  const marked = await post(dashboard, `/api/story/${open}/first-use`, {});
  assert.equal(marked.status, 200, marked.body);
  const fact = p.facts().filter((one) => one.kind === "first-use" && String(one.story).replace(/^[a-z]-/, "") === String(open)).at(-1); // a clone without a letter writes "7"
  assert.match(JSON.stringify(fact?.data ?? null), /done/);
  assert.equal(byAttr(await get(dashboard), "data-first-use", open).length, 0, "the row goes");
});

// Card peek content (spec "Card peek", final-board-peek.png): `[data-peek-body]` inside the card (board.css shows it on
// `[data-peek]`): the open steps (`[data-peek-step]`, 4 at most, then "+N more"), escaped; the pictures from /api/pictures
// (Your look: its Before/After cover; any other card: thumbnails, made by board-peek.js from `data-src` when the peek opens)
test("peek content: a card's open steps capped at 4 with +N more, escaped; its pictures as thumbnails from /api/pictures", async (t) => {
  const where = board3(t);
  const step = (id, words, done = false) => ({ id, type: "todo", text: words, done, at: stamp(HOUR), addedAt: stamp(HOUR), stage: "building", by: "claude" });
  where.patch(6, { steps: [step(1, "Done one", true), step(2, "<b>Bold</b> field"), step(3, "Two"), step(4, "Three"), step(5, "Four"), step(6, "Five")],
    pictures: [{ path: "/x/search-before.png", by: "you" }, { path: "/x/search-after.png", by: "you" }] });
  const peek = oneByAttr(oneByAttr(await get(await serve(t, where.main)), "data-story", 6), "data-peek-body");
  assert.deepEqual(byAttr(peek, "data-peek-step").map(text), ["<b>Bold</b> field", "Two", "Three", "Four"], "the open steps, 4 at most, as text");
  assert.doesNotMatch(peek, /<b>Bold/);
  assert.match(text(peek), /\+1 more/);
  // no <img> in the card itself (dashboard-story-panel.md "Card pictures": no cover outside Your look); the client draws it
  assert.match(peek, /data-src="\/api\/pictures\/search-after\.png"/);
  assert.doesNotMatch(peek, /<img\b/);
});

// First use (owner decision 29-11 on #342): when a story merges, its job card's "First real run" section, or one in a
// spec its card names, writes `first-use waiting` once (Try: its first line); Mark used then writes `first-use done`.
test("first use: a merge writes first-use waiting when the card or its spec asks for a real run, once; none without one", (t) => {
  const { storyProject } = require("./helpers/story-mgmt");
  const p = storyProject(t);
  for (const title of ["Card run", "Spec run", "No run"]) p.ok("add", title, "--kind", "feature");
  const [card, spec, none] = ["Card run", "Spec run", "No run"].map((title) => p.id(title));
  const cards = lib("story", "cards.js");
  cards.saveCard(p.state, card, "## Problem\nx\n\n## First real run\n- Start the dashboard on a temp project and shoot it\n- Stop it");
  fs.mkdirSync(path.join(p.main, "docs", "specs"), { recursive: true });
  fs.writeFileSync(path.join(p.main, "docs", "specs", "lane-lock.md"), "# Lane lock\n\n## First real run\nRun two worktrees' checks at once.\n");
  cards.saveCard(p.state, spec, "## Problem\nSpec: `docs/specs/lane-lock.md`");
  cards.saveCard(p.state, none, "## Problem\nNothing to try");
  for (const [id, pr] of [[card, 5], [spec, 6], [none, 7], [card, 8]]) p.ok("fact", String(id), "merged", "--data", JSON.stringify({ pr }));
  const firstUse = (id) => p.facts().filter((one) => one.kind === "first-use" && String(one.story).replace(/^[a-z]-/, "") === String(id));
  assert.deepEqual(firstUse(card).map((one) => [one.data.value, one.data.try]), [["waiting", "Start the dashboard on a temp project and shoot it"]], "once, from the card");
  assert.deepEqual(firstUse(spec).map((one) => [one.data.value, one.data.try]), [["waiting", "Run two worktrees' checks at once."]], "from the spec the card names");
  assert.deepEqual(firstUse(none), []);
});

// Look OK / Needs changes from the peek (owner decision 29-11 on #342): POST /api/story/<id>/look is the owner's, from
// the dashboard page only: the start token plus the browser's same-origin fetch (`Sec-Fetch-Site: same-origin`); an
// agent's call (no browser fetch) and a call without the token are refused and write nothing.
const BROWSER = { "sec-fetch-site": "same-origin" };
const lookFacts = (where) => lib("story", "facts.js").readFacts(path.join(where.dir, "facts.jsonl")).facts.filter((one) => one.kind === "look-ok");

test("Look OK route: an agent's call (no browser fetch) is refused; a call without the start token is refused; neither writes a fact", async (t) => {
  const where = board3(t);
  const dashboard = await serve(t, where.main);
  assert.equal((await post(dashboard, "/api/story/8/look", { verdict: "ok" })).status, 403, "token and origin but no browser fetch");
  assert.equal((await post(dashboard, "/api/story/8/look", { verdict: "ok" }, { token: "", headers: BROWSER })).status, 403, "no start token");
  assert.deepEqual(lookFacts(where), []);
});

test("Look OK route: the owner's call writes look-ok by you, which merge.js reads; Needs changes logs the note, no look-ok", async (t) => {
  const where = board3(t);
  const dashboard = await serve(t, where.main);
  const ok = await post(dashboard, "/api/story/8/look", { verdict: "ok" }, { headers: BROWSER });
  assert.equal(ok.status, 200, ok.body);
  assert.deepEqual(lookFacts(where).map((one) => one.by), ["you"]);
  assert.equal(lib("ship", "merge.js").hasFact(where.store, 8, "look-ok", "you"), true, "the merge gate reads it");
  const other = board3(t);
  const server = await serve(t, other.main);
  const changes = await post(server, "/api/story/8/look", { verdict: "changes", text: "<b>Close the gap</b>" }, { headers: BROWSER });
  assert.equal(changes.status, 200, changes.body);
  assert.deepEqual(lookFacts(other), []);
  assert.match(other.store.read().items.find((one) => one.id === 8).log.at(-1).text, /^Needs changes: <b>Close the gap<\/b>$/);
  assert.equal((await post(server, "/api/story/6/look", { verdict: "ok" }, { headers: BROWSER })).status, 409, "only a story in Your look");
});

test("under 1100 px: stage tabs, one per column with its count", async (t) => {
  const where = board3(t);
  const page = await get(await serve(t, where.main));
  const want = expected(where);
  const tabs = byAttr(oneByAttr(page, "data-stage-tabs"), "data-stage-tab");
  assert.deepEqual(tabs.map((tab) => attr(tab, "data-stage-tab")), COLUMNS);
  for (const tab of tabs) assert.equal(lastNumber(tab), want[attr(tab, "data-stage-tab")]);
});
