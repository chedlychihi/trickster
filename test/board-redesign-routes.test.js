// Board redesign part 1 (docs/specs/board-redesign.md, story #342): the Board's routes and the facts behind them, over
// the board3 fixture (helpers/board3.js) and storyProject: Waiting first use and Mark used, first use written by a
// merge, the card peek's content, and the owner's Look OK / Needs changes route. The page's other rules:
// board-redesign.test.js. Dashboards start on port 0 and stop with their test.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { board3, serve, ask, post, byAttr, oneByAttr, attr, text, stamp, HOUR, lib } = require("./helpers/board3");

const get = async (dashboard, route = "/old") => { const answer = await ask(dashboard, route); assert.equal(answer.status, 200, route); return answer.body; };

test("Waiting first use: stories with a first-use waiting fact, Done left out; Mark used writes first-use done and the row goes", async (t) => {
  const { storyProject } = require("./helpers/story-mgmt");
  const p = storyProject(t, { project: { name: "shop", owner: "alice" } });
  p.ok("add", "Lane lock", "--kind", "feature");
  p.ok("add", "Shipped long ago", "--kind", "feature");
  const [open, shipped] = [p.id("Lane lock"), p.id("Shipped long ago")];
  for (const id of [open, shipped]) p.ok("fact", String(id), "first-use", "waiting", "--force", "test setup: no tool wrote it");
  p.ok("add", "<script>alert(1)</script> tool", "--kind", "feature");
  const hostile = p.id("<script>alert(1)</script> tool");
  p.ok("fact", String(hostile), "first-use", "waiting", "--force", "test setup: no tool wrote it", "--data", JSON.stringify({ try: "<img src=x onerror=alert(2)>" }));
  const store = lib("story", "store.js").openStore(p.main);
  store.change((list) => ({ status: 200, list: { ...list, items: list.items.map((one) => (one.id === shipped ? { ...one, resolution: { kind: "done", by: "you", at: new Date().toISOString() } } : one)) }, item: list.items[0] }));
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

test("Waiting first use: no panel while no story waits; one appears with the first, and goes with Mark used", async (t) => {
  const { storyProject } = require("./helpers/story-mgmt");
  const p = storyProject(t, { project: { name: "shop", owner: "alice" } });
  p.ok("add", "Lane lock", "--kind", "feature");
  const id = p.id("Lane lock");
  const dashboard = await serve(t, p.main);
  assert.equal(byAttr(await get(dashboard), "data-panel", "first-use").length, 0, "0 stories: hidden");
  p.ok("fact", String(id), "first-use", "waiting", "--force", "test setup: no tool wrote it");
  assert.equal(byAttr(oneByAttr(await get(dashboard), "data-panel", "first-use"), "data-first-use").length, 1);
  assert.equal((await post(dashboard, `/api/story/${id}/first-use`, {})).status, 200);
  assert.equal(byAttr(await get(dashboard), "data-panel", "first-use").length, 0, "used: hidden again");
});

// Card peek content (spec "Card peek", final-board-peek.png): `[data-peek-body]` inside the card (board.css shows it on
// `[data-peek]`): the open steps (`[data-peek-step]`, 4 at most, then "+N more"), escaped; the pictures from /api/pictures
// (Your look: its Before/After cover; any other card: thumbnails, made by board-peek.js from `data-src` when the peek opens)
test("peek content: a card's open steps capped at 4 with +N more, escaped; its pictures as thumbnails from /api/pictures", async (t) => {
  const where = board3(t);
  const step = (id, words, done = false) => ({ id, type: "task", text: words, done, at: stamp(HOUR), addedAt: stamp(HOUR), serves: 1, by: "claude" });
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

test("peek content: a whole 2000-code-point step shows shortened with \"…\", not whole (#345)", async (t) => {
  const where = board3(t);
  const whole = "ab😀 ".repeat(500).trim(); // about 2000 code points
  where.patch(6, { steps: [{ id: 1, type: "task", text: whole, done: false, at: stamp(HOUR), addedAt: stamp(HOUR), serves: 1, by: "claude" }] });
  const [shown] = byAttr(oneByAttr(oneByAttr(await get(await serve(t, where.main)), "data-story", 6), "data-peek-body"), "data-peek-step").map(text);
  assert.ok(shown.endsWith("…"), `the peek step ends with "…": ${shown.slice(-10)}`);
  assert.ok([...shown].length <= 200, "one short line");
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
  for (const [id, pr] of [[card, 5], [spec, 6], [none, 7], [card, 8]]) p.ok("fact", String(id), "merged", "--force", "test setup: no tool wrote it", "--data", JSON.stringify({ pr }));
  const firstUse = (id) => p.facts().filter((one) => one.kind === "first-use" && String(one.story).replace(/^[a-z]-/, "") === String(id));
  assert.deepEqual(firstUse(card).map((one) => [one.data.value, one.data.try]), [["waiting", "Start the dashboard on a temp project and shoot it"]], "once, from the card");
  assert.deepEqual(firstUse(spec).map((one) => [one.data.value, one.data.try]), [["waiting", "Run two worktrees' checks at once."]], "from the spec the card names");
  assert.deepEqual(firstUse(none), []);
});

// The spec a card names is read only when its real path lies under the main checkout's docs/specs (fs.realpathSync.native,
// never a string compare): a `..` in any form, or a docs/specs that is a link to another folder, is refused.
test("first use: a card's spec that resolves outside docs/specs (a ../ path, a linked docs/specs) is never read", (t) => {
  const { storyProject } = require("./helpers/story-mgmt");
  const p = storyProject(t);
  for (const title of ["Climbs out", "Linked out"]) p.ok("add", title, "--kind", "feature");
  const [climbs, linked] = ["Climbs out", "Linked out"].map((title) => p.id(title));
  const outside = path.join(p.dir, "outside é");
  fs.mkdirSync(outside, { recursive: true });
  fs.writeFileSync(path.join(outside, "secret.md"), "# Secret\n\n## First real run\nRead a file outside the specs.\n");
  fs.mkdirSync(path.join(p.main, "docs"), { recursive: true });
  fs.writeFileSync(path.join(p.main, "docs", "secret.md"), "# Up one\n\n## First real run\nRead a file outside the specs.\n");
  fs.symlinkSync(outside, path.join(p.main, "docs", "specs"), "junction");
  const cards = lib("story", "cards.js");
  cards.saveCard(p.state, climbs, "## Problem\nSpec: `docs/specs/../secret.md` and `docs\\specs\\..\\secret.md`");
  cards.saveCard(p.state, linked, "## Problem\nSpec: `docs/specs/secret.md`");
  for (const [id, pr] of [[climbs, 5], [linked, 6]]) p.ok("fact", String(id), "merged", "--force", "test setup: no tool wrote it", "--data", JSON.stringify({ pr }));
  assert.deepEqual(p.facts().filter((one) => one.kind === "first-use"), [], "no first-use from a spec outside docs/specs");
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

// #732: the Idea button during an open batch writes a plain Inbox idea (no hidden flag), so the board's Inbox column holds it
test("Idea button during an open batch: the idea lands in the Inbox column, not hidden", async (t) => {
  const { storyProject } = require("./helpers/story-mgmt");
  const p = storyProject(t, { project: { name: "shop", owner: "alice" } });
  p.ok("add", "Batch story é", "--done-when", "it works");
  p.ok("batch", "set", "night", "1");
  const dashboard = await serve(t, p.main);
  const added = await post(dashboard, "/api/stories", { text: "Rename the badge ü" }, { headers: BROWSER });
  assert.equal(added.status, 200, added.body);
  const idea = p.byTitle("Rename the badge ü");
  assert.equal(idea.stage, "inbox");
  assert.notEqual(idea.hidden, true);
  assert.equal(byAttr(oneByAttr(await get(dashboard, "/old"), "data-col", "inbox"), "data-story", idea.id).length, 1, "the column holds it");
});

// #732: one writer for a filed idea: the Idea button and `story idea` leave the same record shape, in a batch and outside one
test("an idea filed through the dashboard route and one filed through the CLI carry the same record shape", async (t) => {
  const { storyProject } = require("./helpers/story-mgmt");
  const p = storyProject(t, { project: { name: "shop", owner: "alice" } });
  p.ok("add", "Batch story é", "--done-when", "it works");
  const dashboard = await serve(t, p.main);
  const shape = (title) => Object.keys(p.byTitle(title)).sort();
  const same = async (label) => {
    assert.equal((await post(dashboard, "/api/stories", { text: `Route idea ${label} ü` }, { headers: BROWSER })).status, 200);
    p.ok("idea", `Cli idea ${label} é`);
    assert.deepEqual(shape(`Route idea ${label} ü`), shape(`Cli idea ${label} é`), label);
  };
  await same("open");
  p.ok("batch", "set", "night", "1");
  await same("batched");
});

// #732 round 2: the Idea button honours findings.inboxDays like `story idea`
test("an idea filed through the dashboard route expires after the configured findings.inboxDays", async (t) => {
  const { storyProject } = require("./helpers/story-mgmt");
  const p = storyProject(t, { project: { name: "shop", owner: "alice" }, findings: { inboxDays: 3 } });
  p.ok("add", "Seed story é", "--done-when", "it works");
  const dashboard = await serve(t, p.main);
  assert.equal((await post(dashboard, "/api/stories", { text: "Route idea ü" }, { headers: BROWSER })).status, 200);
  const days = (Date.parse(p.byTitle("Route idea ü").expiresAt) - Date.now()) / 86400000;
  assert.ok(Math.abs(days - 3) < 0.5, `expires in ${days} days`);
});
