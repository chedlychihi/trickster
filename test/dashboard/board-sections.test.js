// Journey board-sections (docs/specs/board-sections.md with board-lists.md and board-look.md, #965). Parts 1, 2 and 6 (the name says which).
const { world, stateOf, planOf, open, need, section, words, ago, ask, json, lines, line, notes, building, red, movedAt, summary, put, bytes, sorting } = require("../helpers/board-live-sample");
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT } = require("../helpers/project");

const reports = async (dashboard) => json(await ask(dashboard, "/api/reports"));
test("part 1: the dashboard serves its own font as font/woff2, with its licence beside it", { timeout: 120000 }, async (t) => {
  const got = await bytes(await world(t).server(), "/assets/inter-latin-wght-normal.woff2");
  assert.equal(got.status, 200);
  assert.equal(got.type, "font/woff2");
  assert.equal(got.body.subarray(0, 4).toString("latin1"), "wOF2", "served as bytes, not as text");
  const folder = path.join(ROOT, "scripts", "dashboard", "assets");
  assert.ok(got.body.equals(fs.readFileSync(path.join(folder, "inter-latin-wght-normal.woff2"))));
  assert.match(fs.readFileSync(path.join(folder, "inter-OFL.txt"), "utf8"), /SIL OPEN FONT LICENSE/i);
});

test("#1346 C: the board is five sections in order, Reports inside Agents, and one left open is open again after a reload", { timeout: 120000 }, async (t) => {
  const w = world(t);
  red(w, "main-red", "main"); // something waits, so Needs you stands
  const storage = new Map();
  const dashboard = await w.server();
  const first = await open(t, dashboard, { storage });
  assert.deepEqual(first.$$("[data-section]").map((el) => el.getAttribute("data-section")), ["needs", "checks", "agents", "reports", "plan", "done"]);
  assert.ok(first.$('[data-section="agents"] [data-section="reports"]'), "one section");
  for (const [name, title] of [["needs", "Needs you"], ["checks", "Checks"], ["agents", "Agents"], ["plan", "Plan"], ["done", "Done"]]) assert.ok(summary(first, name).includes(title), `${name}: "${summary(first, name)}"`);
  if (!need(first, '[data-section="checks"]').hasAttribute("open")) await section(first, "checks");
  first.close();
  const again = await open(t, dashboard, { storage });
  assert.ok(need(again, '[data-section="checks"]').hasAttribute("open"), "left open");
});

test("part 2: what waits comes longest wait first, and what has no known time comes last", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const merge = w.add("Ready to merge"), codex = w.add("Codex done"), look = w.add("Screen to look at"), broken = building(w, "Red build", "feature/red");
  w.move(merge, "merge", { branch: "feature/m", pr: 42 });
  movedAt(w, look, "look", { branch: "feature/l", pr: 41 }, 3 * 24 * 60);
  w.write(`codex/${codex}.json`, { id: codex, branch: "feature/c", worktree: "wt", state: "done", changed: true, finishedAt: ago(60) });
  red(w, "old-red", "feature/red", { story: broken, at: ago(24 * 60) });
  const list = (await stateOf(await w.server())).status.needsList.filter((one) => one.kind !== "drift");
  assert.deepEqual(list.map((one) => one.id), [look, broken, codex, merge]);
  assert.deepEqual(list.map((one) => Number.isFinite(Date.parse(one.since))), [true, true, true, false]);
  assert.ok(!("since" in list[3]), "unknown: left out");
});

test("part 2: with nothing waiting there is no Needs you section and the head says so; with a row there is one, and its merge row claims no passed check", { timeout: 120000 }, async (t) => {
  const w = world(t);
  w.add("quiet");
  const dashboard = await w.server();
  const quiet = await open(t, dashboard);
  await quiet.until(() => /Nothing needs you/.test(words(quiet.$("[data-sub]"))), 6000, "the head's quiet words");
  assert.equal(quiet.$('[data-section="needs"]'), null);
  quiet.close();
  const merge = w.add("Ready to merge");
  w.move(merge, "merge", { branch: "feature/m", pr: 42 });
  const page = await open(t, dashboard);
  const box = await section(page, "needs", `[data-need="${merge}"]`);
  const row = words(box.querySelector(`[data-need="${merge}"]`));
  assert.match(row, /waits to merge/i);
  assert.doesNotMatch(row, /passed/i, "a merge row knows no check result yet");
});

test("#1346 A: Needs you counts the rows it cuts in its footer and never a single one; its foot then says 'Show less', never 'Back to top'", { timeout: 120000 }, async (t) => {
  const make = async (count) => {
    const w = world(t);
    for (let i = 0; i < count; i += 1) w.move(w.add(`look ${i}`), "look", { branch: `feature/l${i}`, pr: 40 + i });
    const page = await open(t, await w.server());
    await section(page, "needs", "[data-need]");
    return page;
  };
  const seven = await make(7), foot = () => words(need(seven, '[data-section="needs"] [data-list-foot]'));
  assert.match(foot(), /^2 more/);
  need(seven, '[data-section="needs"] [data-list-foot] button').click();
  await seven.until(() => /^Show less/.test(foot()), 6000, "Show less, not Back to top");
  const six = await make(6);
  assert.equal(six.$$('[data-section="needs"] [data-need]').length, 6, "the one row over 5 is shown");
  assert.equal(six.$('[data-section="needs"] [data-list-foot]'), null);
});

test("part 2: the reports leave out specs, count by kind, name the newest, and a subject has no number, hash or path", { timeout: 120000 }, async (t) => {
  const w = world(t, { config: { devEnv: { worktreeRoot: "trees" } } });
  put(w.main, "trees/one/session-reports/night-report-tree.md", "# Night report: from a worktree\n", 300);
  put(w.main, "session-reports/notes.md", "# My own notes\n", 250);
  put(w.main, "docs/specs/thing.md", "# A spec\n", 1);
  put(w.main, "session-reports/night-report-24.md", "# Night report: all merged\n", 200);
  put(w.main, ".trickster/handoffs/7-security-reviewer.md", "# Round 1 approved\n", 90);
  put(w.main, ".trickster/handoffs/7-builder.md", "# #965 Stopped early at 9c0e1f2a3 (scripts/dashboard/rows.js)\n", 30);
  const got = await reports(await w.server());
  assert.deepEqual(got.rows.map((row) => row.kind), ["handoff", "review", "night", "own", "night"], "newest first, no spec; only night-report-* is a night's, a worktree's too");
  assert.equal(got.total, 5);
  assert.deepEqual(got.counts, { handoff: 1, review: 1, night: 2, own: 1 });
  assert.equal(got.newest.name, "7-builder.md");
  assert.match(got.rows[0].title, /Stopped early/);
  assert.doesNotMatch(got.rows[0].title, /#965|9c0e1f2a3|rows\.js/);
});

test("part 2: the first visit has all read; a new report is counted new until it is opened in this browser", { timeout: 120000 }, async (t) => {
  const w = world(t);
  notes(w, 3);
  const dashboard = await w.server(), storage = new Map();
  const first = await open(t, dashboard, { storage });
  await first.until(() => /All read, 3 documents/.test(summary(first, "reports")), 6000, "All read, 3 documents");
  assert.ok(storage.has("trickster-read:shop"), "kept in the browser");
  first.close();
  put(w.main, "session-reports/fresh.md", "# Fresh night\n", 1);
  const second = await open(t, dashboard, { storage });
  await second.until(() => /1 new, 3 read/.test(summary(second, "reports")), 6000, "1 new, 3 read");
  await section(second, "reports", "[data-doc]");
  second.$$('[data-section="reports"] [data-doc]').find((row) => words(row).includes("Fresh night")).querySelector("[data-doc-open]").click();
  await second.until(() => /All read, 4 documents/.test(summary(second, "reports")), 6000, "read once opened");
  second.close();
  const broken = await open(t, dashboard, { storage: new Map([["trickster-read:shop", "{broken"]]) });
  await broken.until(() => /All read, 4 documents/.test(summary(broken, "reports")), 6000, "an unreadable value: none new");
});

test("part 2: seven reports then a footer; a single extra one is shown; with none the header does not open", { timeout: 120000 }, async (t) => {
  const make = async (count) => {
    const w = world(t);
    notes(w, count);
    return open(t, await w.server());
  };
  const many = await make(14);
  await section(many, "reports", "[data-doc]");
  assert.match(words(need(many, '[data-section="reports"] [data-list-foot]')), /^7 more/);
  const six = await make(6);
  await section(six, "reports", "[data-doc]");
  await six.until(() => six.$$('[data-section="reports"] [data-doc]').length === 6, 6000, "six rows");
  assert.equal(six.$('[data-section="reports"] [data-list-foot]'), null);
  const none = await make(0);
  await none.until(() => /No reports yet/.test(summary(none, "reports")), 6000, "No documents yet");
  need(none, '[data-section="agents"] summary').click();
  assert.ok(!need(none, '[data-section="agents"]').hasAttribute("open"));
});

test("part 6: each story stands in the one list its row of the sorting table says", { timeout: 120000 }, async (t) => {
  const { w, ids } = sorting(t);
  const page = await open(t, await w.server());
  await section(page, "plan", `[data-list="done"] [data-line="${ids.done}"]`);
  const got = Object.fromEntries(["now", "done", "detours", "next", "drift"].map((name) => [name, lines(page, name).sort((a, b) => a - b)]));
  assert.deepEqual(got, {
    now: [ids.agent, ids.flight, ids.belowBusy].sort((a, b) => a - b),
    done: [ids.done, ids.moved, ids.merged].sort((a, b) => a - b),
    detours: [ids.detour],
    next: [ids.openDetour, ids.next].sort((a, b) => a - b),
    drift: [],
  });
  assert.match(words(need(page, `[data-list="now"] [data-line="${ids.flight}"]`)), /Nobody on it/);
});

test("part 6: the plan's shares and the stories below the line are counted", { timeout: 120000 }, async (t) => {
  const { w } = sorting(t);
  const plan = await planOf(await w.server());
  assert.deepEqual(Object.keys(plan.shares).sort(), ["done", "toStart", "waiting", "working"]);
  assert.equal(plan.below, 2);
});

test("part 6: Done and Detours send every finished row with title and PR, none twice, though the page holds no row of them", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const ids = Array.from({ length: 16 }, (_, i) => w.add(`finished ${i}`));
  const side = w.add("side step");
  line(w, [...ids, side]);
  ids.forEach((id) => w.finish(id));
  w.finish(side);
  w.patch(side, { joined: { at: ago(30), why: "urgent" } });
  const dashboard = await w.server();
  assert.ok((await stateOf(dashboard)).stories.every((row) => row.id !== side), "a finished story is no row of the state");
  const plan = await planOf(dashboard);
  assert.equal(plan.done.length, 16, "no cut at 12");
  assert.deepEqual(plan.detours.map((one) => one.id), [side]);
  assert.ok(plan.done.every((one) => one.id !== side), "a detour is not in Done");
  assert.equal(plan.detoursTotal, 1);
  const page = await open(t, dashboard);
  await section(page, "plan", '[data-list="detours"] [data-line]');
  const row = words(need(page, `[data-list="detours"] [data-line="${side}"]`));
  assert.ok(row.includes("side step") && row.includes(String(100 + side)), row);
});

test("part 6: 80 finished stories: the footer counts the cut ones, 20 rows are drawn and 20 more near the end, with no request", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const ids = Array.from({ length: 80 }, (_, i) => w.add(`finished ${i}`));
  line(w, ids);
  ids.forEach((id) => w.finish(id));
  const page = await open(t, await w.server());
  await section(page, "plan", '[data-list="done"] [data-line]');
  assert.equal(lines(page, "done").length, 20);
  assert.match(words(need(page, '[data-list="done"] [data-list-foot]')), /^75 more/);
  const asked = () => page.requests.filter((one) => one.path.startsWith("/api/plan")).length;
  const before = asked();
  const box = need(page, '[data-list="done"] .scroll');
  box.scrollTop = 15 * 51;
  box.dispatchEvent(new page.doc.defaultView.Event("scroll"));
  await page.until(() => lines(page, "done").length === 40, 6000, "20 more rows");
  assert.equal(asked(), before);
});

test("part 6: Detours shows its sixth row instead of a footer, and cuts from the seventh", { timeout: 120000 }, async (t) => {
  const make = async (count) => {
    const w = world(t);
    const ids = Array.from({ length: count }, (_, i) => w.add(`detour ${i}`));
    line(w, ids);
    for (const id of ids) { w.finish(id); w.patch(id, { joined: { at: ago(30), why: "urgent" } }); }
    const page = await open(t, await w.server());
    await section(page, "plan", '[data-list="detours"] [data-line]');
    return page;
  };
  const six = await make(6);
  assert.equal(lines(six, "detours").length, 6);
  assert.equal(six.$('[data-list="detours"] [data-list-foot]'), null);
  assert.match(words(need(await make(7), '[data-list="detours"] [data-list-foot]')), /^2 more/);
});

test("part 6: an empty group is one sentence; without a line Next is all of To do and there is no Done and no Detours", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const first = w.add("first"), second = w.add("second");
  const dashboard = await w.server();
  const bare = await open(t, dashboard);
  await section(bare, "plan", '[data-list="next"] [data-line]');
  assert.deepEqual(lines(bare, "next"), [first, second]);
  assert.match(summary(bare, "plan"), /2 stories to do, no line set/);
  assert.equal(bare.$('[data-list="done"]'), null);
  assert.equal(bare.$('[data-list="detours"]'), null);
  bare.close();
  line(w, [first, second]);
  const page = await open(t, dashboard);
  await section(page, "plan", '[data-list="detours"]');
  for (const [list, sentence] of [["needs", /Nothing waits/], ["now", /Nothing is running/], ["detours", /None/]]) {
    assert.match(words(need(page, `[data-list="${list}"]`)), sentence);
    assert.deepEqual(lines(page, list), []);
  }
});

test("part 6: a line with nothing left to start says All started and how many stand below", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const done = w.add("done"), one = w.add("below one"), two = w.add("below two");
  line(w, [done]);
  w.finish(done);
  const page = await open(t, await w.server());
  await section(page, "plan", '[data-list="next"]');
  assert.match(words(need(page, '[data-list="next"]')), /All started, 2 below the line/);
  assert.deepEqual(lines(page, "next"), [], `${one} and ${two} are not in the plan`);
});

test("part 6: a plan that cannot be read says so and the other sections stand", { timeout: 120000 }, async (t) => {
  const w = world(t);
  line(w, [w.add("one")]);
  notes(w, 1);
  const page = await open(t, await w.server());
  page.fail.add("/api/plan");
  await section(page, "plan");
  await page.until(() => /Could not load the plan/.test(words(page.$('[data-section="plan"]'))), 6000, "the failure line");
  assert.ok(need(page, '[data-section="agents"] [data-section="reports"] .gl'));
});
