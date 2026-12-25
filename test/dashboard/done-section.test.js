// Journey done-section (docs/specs/done-section.md with done-section-data.md, "Test cases", #1194): merged or closed, the head, groups,
// the answers, the head; the rows stand in done-section-list.test.js. The name says the part. Hooks: test/helpers/done-sample.js.
const h = require("../helpers/done-sample");
const test = require("node:test");
const assert = require("node:assert/strict");

const { MIN, HOUR, DAY, S, ago, need, ask, json } = h;
const ids = (list) => list.map((one) => one.id).sort((a, b) => a - b);
const yesterday = (hours, minutes = 0) => { const d = new Date(); d.setDate(d.getDate() - 1); d.setHours(hours, minutes, 0, 0); return d.getTime(); };

test("part A: every ended story stands in Done once, merged or closed as value 1 says, with its merge's own time", { timeout: 120000 }, async (t) => {
  const w = h.world(t, { extensions: [{ kind: "fact", name: "signed-off" }, { kind: "stage", name: "Sign-off", after: "merge", endsWith: "signed-off" }] });
  const host = w.add("Host story");
  const put = w.add("Put away"), dropped = w.add("Dropped one"), answered = w.add("Answered one"), plain = w.add("Done without a merge");
  h.end(w, put, { kind: "put into", to: host }, 50);
  h.end(w, dropped, { kind: "dropped", reason: "stale" }, 51);
  h.end(w, answered, { kind: "answered", reason: "yes" }, 52);
  h.end(w, plain, { kind: "done", reason: "not needed" }, 53);
  const byFact = w.add("Merge fact"), byPr = w.add("A pr on the end"), byMerged = w.add("Merged on the end"), own = w.add("Fact without a time");
  const at = ago(40);
  h.end(w, byFact, { kind: "done", merged: true, pr: 601 }, 10);
  w.fact(byFact, "merged", { pr: 601, at }, 10);
  h.end(w, byPr, { kind: "done", pr: 602 }, 20);
  h.end(w, byMerged, { kind: "done", merged: true }, 30);
  h.end(w, own, { kind: "done" }, 1);
  w.fact(own, "merged", { pr: 604 }, 25);
  const github = w.add("Merged on GitHub");
  w.patch(github, { link: { branch: "feature/g", pr: 605 } });
  const mergedAt = ago(15);
  w.view({ prs: { 605: { state: "MERGED", branch: "feature/g", mergedAt } } });
  const reopened = w.add("Came back", { kind: "chore" });
  w.move(reopened, "building", { branch: "chore/back", pr: 606 });
  w.fact(reopened, "merged", { pr: 606 }, 20);
  w.view({ prs: { 605: { state: "MERGED", branch: "feature/g", mergedAt }, 606: { state: "MERGED" } } });
  assert.equal(h.lib("story", "reopen.js").run([String(reopened), "not done"], { store: w.store, env: {}, out: () => {}, err: () => {}, local: (ref) => ({ id: ref }), caller: () => false }), 0, "fixture: reopened");
  const staged = w.add("Waits for sign-off");
  w.move(staged, "merge", { branch: "feature/s", pr: 607 });
  h.end(w, staged, { kind: "done", merged: true, pr: 607 }, 5);
  // the project's stage holds every ended story that has not its fact (board-sections' record): the others are signed off
  for (const id of [put, dropped, answered, plain, byFact, byPr, byMerged, own, github]) w.fact(id, "signed-off");
  const dashboard = await w.server();

  const body = await h.done(dashboard);
  const closed = (await h.done(dashboard, "list=closed&since=1")).rows;
  assert.deepEqual(ids(body.rows), [byFact, byPr, byMerged, own, github].sort((a, b) => a - b), "merged");
  assert.deepEqual(ids(closed), [put, dropped, answered, plain].sort((a, b) => a - b), "closed");
  assert.equal(body.merged, 5);
  assert.equal(body.closed, 4);
  const time = Object.fromEntries(body.rows.map((row) => [row.id, Date.parse(row.at)]));
  assert.equal(time[byFact], Date.parse(at), "data.at");
  assert.equal(time[github], Date.parse(mergedAt), "view.json's mergedAt");
  assert.ok(Math.abs(time[own] - (Date.now() - 25 * MIN)) < MIN, "no data.at: the fact's own time");
  assert.deepEqual(body.rows.map((row) => row.id), [github, byPr, own, byMerged, byFact], "newest merge first");
  const found = json(await ask(dashboard, "/api/find?q=merge")).rows.map((row) => row.id);
  assert.deepEqual(found.filter((id) => [byMerged, byFact].includes(id)), [byMerged, byFact], "the search has the same order");
});

test("part A: a dropped or put-into story waits for no later stage: Done, the head and the columns say finished; a merged one still waits", { timeout: 120000 }, async (t) => {
  const w = h.world(t, { extensions: [{ kind: "fact", name: "signed-off" }, { kind: "stage", name: "Sign-off", after: "merge", endsWith: "signed-off" }] });
  const host = w.add("Host story"), put = w.add("Put away"), dropped = w.add("Dropped one"), staged = w.add("Waits for sign-off");
  h.end(w, put, { kind: "put into", to: host }, 50);
  h.end(w, dropped, { kind: "dropped" }, 51);
  h.end(w, staged, { kind: "done", merged: true, pr: 607 }, 5);
  for (const id of [put, dropped, staged]) w.fact(id, "agent-stopped", { role: "builder" }, 3);
  const dashboard = await w.server();
  assert.deepEqual(ids((await h.done(dashboard, "list=closed&since=1")).rows), [put, dropped].sort((a, b) => a - b));
  const head = await h.head(dashboard);
  assert.deepEqual([head.total, head.open.all], [2, 1], "only the merged one is not finished");
  const views = json(await ask(dashboard, "/api/state")).views;
  assert.deepEqual([views[put], views[dropped], views[staged].stage], [undefined, undefined, "ext-sign-off"]);
});

test("part A: doneHead counts the merged ones since `since` and the unfinished, without `since` the last 24 hours, and its rev moves with the list and a recap line", { timeout: 120000 }, async (t) => {
  const w = h.world(t);
  const better = h.merged(w, "Better one", 60, ["better", "Better thing"]);
  const fresh = h.merged(w, "New one", 90, ["new", "New thing"]);
  h.merged(w, "Old one", 3 * 24 * 60);
  h.end(w, w.add("Dropped"), { kind: "dropped" }, 30);
  const started = h.unfinished(w, "Half done", 10);
  const waiting = h.unfinished(w, "Waits for you", 10);
  w.move(waiting, "look", { branch: `feature/s${waiting}`, pr: 41 });
  w.patch(started, { hold: { reason: "later", at: ago(1) } });
  const dashboard = await w.server();
  const day = await h.head(dashboard);
  assert.equal(day.merged, 2, "the last 24 hours");
  assert.equal(day.total, 4, "every finished story");
  assert.deepEqual([day.open.all, day.open.waits], [2, 1]);
  assert.equal(day.newest.id, fresh, "the newest of kind New before a newer Better");
  assert.equal((await h.head(dashboard, Date.now() - 70 * MIN)).merged, 1);
  const open = (await h.done(dashboard, `since=${Date.now() - DAY}`)).open;
  assert.deepEqual(open.map((one) => [one.id, one.hold === true, one.waits === true]).sort((a, b) => a[0] - b[0]), [[started, true, false], [waiting, false, true]]);
  assert.ok(open.every((one) => one.title && one.stage), "each with title and stage");
  h.describe(w, better, "fixed", "A small thing");
  const described = await h.head(dashboard);
  assert.notEqual(described.rev, day.rev, "a recap line");
  h.merged(w, "One more", 1);
  assert.notEqual((await h.head(dashboard)).rev, described.rev, "the list");
});

test("part A: the answer of /api/done carries the kinds, two names of the small fixes and a row's fields; an unknown list or day has no rows", { timeout: 120000 }, async (t) => {
  const w = h.world(t);
  const one = h.merged(w, "A long title of the new one", 30, ["new", "New thing", "you get it"]);
  w.patch(one, { short: "Short one", pictures: [{ path: "a.png", label: "After, the board", at: ago(9) }, { path: "b.png", label: "Before", at: ago(9) }] });
  h.merged(w, "Better", 20, ["better", "Better thing"]);
  h.merged(w, "Fix one", 15, ["fixed", "fix one"]);
  h.merged(w, "Fix two", 10, ["fixed", "fix two"]);
  h.merged(w, "Fix three", 5, ["fixed", "fix three"]);
  h.merged(w, "No line", 1);
  const dashboard = await w.server();
  const body = await h.done(dashboard);
  assert.deepEqual(body.kinds, { new: 1, better: 1, fixed: 3, none: 1 });
  assert.deepEqual(body.fixed, ["fix three", "fix two"]);
  assert.deepEqual(body.rows.map((row) => row.title), ["A long title of the new one", "Better", "No line"], "New, Better, then without a line");
  const row = body.rows[0];
  assert.deepEqual([row.id, row.short, row.pr, row.recap.what, row.recap.gives, row.pictures], [one, "Short one", 100 + one, "New thing", "you get it", 1]);
  assert.equal((await h.done(dashboard, "list=fixed&since=1")).rows.length, 3);
  assert.deepEqual((await h.done(dashboard, "list=nothing&since=1")).rows, []);
  assert.deepEqual((await h.done(dashboard, "list=merged&day=1999-01-01")).rows, []);
});

test("part A: Done stands right under the Plan; the old section and the head's link are gone", { timeout: 120000 }, async (t) => {
  const w = h.world(t);
  h.merged(w, "Finished", 5);
  const page = await h.board(t, await w.server(), { storage: h.seen(Date.now() - HOUR) });
  const order = page.$$("[data-section]").map((el) => el.getAttribute("data-section"));
  assert.deepEqual(order.slice(order.indexOf("plan"), order.indexOf("plan") + 2), ["plan", "done"]);
  assert.ok(!page.$("[data-done]"), "the old Done under the columns");
  assert.ok(!page.$("[data-jump]"), "n finished since you left");
});

test("part A: the closed head says how many since you last looked, one green piece a merged story, blue for one not finished, or all finished", { timeout: 120000 }, async (t) => {
  const make = async (started) => {
    const w = h.world(t);
    for (let i = 0; i < 13; i += 1) h.merged(w, `Result ${i}`, 5 + i);
    h.end(w, w.add("Dropped"), { kind: "dropped" }, 3);
    if (started) h.unfinished(w, "Half done", 4);
    return h.board(t, await w.server(), { storage: h.seen(yesterday(23)) });
  };
  const page = await make(true);
  assert.match(h.headWords(page), /13 since yesterday 23:00/);
  assert.match(h.headWords(page), /1 not finished/);
  assert.match(h.headWords(page), /Result 0/, "the newest");
  assert.deepEqual(h.pieces(page), [...Array(13).fill("green"), "work"]);
  assert.ok(!h.box(page).hasAttribute("open"), "closed until opened");
  page.close();
  const all = await make(false);
  assert.match(h.headWords(all), /all finished/);
  assert.doesNotMatch(h.headWords(all), /not finished/);
});

test("part A: over 20 pieces are shares, one a colour", { timeout: 120000 }, async (t) => {
  const w = h.world(t);
  for (let i = 0; i < 25; i += 1) h.merged(w, `Result ${i}`, 5);
  h.unfinished(w, "Half done", 4);
  const page = await h.board(t, await w.server(), { storage: h.seen(Date.now() - HOUR) });
  assert.match(h.headWords(page), /25 since/);
  assert.deepEqual(h.pieces(page), ["green", "work"]);
});

test("part A: nothing new says None since and the last one, with the piece of an unfinished story, on a first visit too", { timeout: 120000 }, async (t) => {
  const make = async ({ started, storage }) => {
    const w = h.world(t);
    h.merged(w, "Last result", 3 * 24 * 60);
    if (started) h.unfinished(w, "Half done", 4);
    return h.board(t, await w.server(), { storage });
  };
  const quiet = await make({ storage: h.seen(Date.now() - HOUR) });
  assert.match(h.headWords(quiet), /None since/);
  assert.match(h.headWords(quiet), /Last result/);
  assert.deepEqual(h.pieces(quiet), []);
  await h.openDone(quiet);
  await quiet.until(() => /Last result/.test(h.textOf(quiet, '[data-half="left"]')), 6000, "the newest day at the left");
  quiet.close();
  for (const storage of [h.seen(Date.now() - HOUR), new Map()]) {
    const page = await make({ started: true, storage });
    assert.match(h.headWords(page), /None since/);
    assert.match(h.headWords(page), /1 not finished/);
    assert.deepEqual(h.pieces(page), ["work"]);
    page.close();
  }
});

test("part A: a project with no finished story says Nothing finished yet and the section does not open; one story opens it", { timeout: 120000 }, async (t) => {
  const w = h.world(t);
  const id = w.add("To do");
  const dashboard = await w.server();
  const page = await h.board(t, dashboard);
  assert.match(h.headWords(page), /Nothing finished yet/);
  need(page, `${S} summary`).click();
  assert.ok(!h.box(page).hasAttribute("open"));
  page.close();
  w.finish(id, 5);
  const one = await h.board(t, dashboard);
  await h.openDone(one, `[data-line="${id}"]`);
});

test("part B: the open section is two halves in one grid with a line between, each with its own scroll and footer; narrow is one column", { timeout: 120000 }, async (t) => {
  const w = h.world(t);
  for (let i = 0; i < 25; i += 1) h.merged(w, `Result ${i}`, 5 + i, ["new", `Thing ${i}`]);
  for (let i = 1; i <= 22; i += 1) h.end(w, w.add(`Old ${i}`), { kind: "done", merged: true, pr: 900 + i }, new Date(Date.now() - i * DAY - 2 * HOUR).toISOString());
  const page = await h.board(t, await w.server(), { storage: h.seen(Date.now() - HOUR) });
  await h.openDone(page, "[data-day]");
  const halves = page.$$(`${S} .done-cols [data-half]`);
  assert.deepEqual(halves.map((el) => el.getAttribute("data-half")), ["left", "right"]);
  for (const half of halves) assert.ok(half.querySelector("[data-done-scroll]") && half.querySelector("[data-list-foot]"), "own scroll and footer");
  assert.match(h.textOf(page, '[data-half="left"] [data-list-foot]'), /^5 more new$/);
  assert.match(h.textOf(page, '[data-half="right"] [data-list-foot]'), /^2 more days$/);
  assert.match(h.textOf(page, '[data-half="right"]'), /Earlier.*22 days/);
  assert.ok(need(page, `${S} .done-cols [role="separator"][aria-orientation="vertical"]`));
  const css = require("node:fs").readFileSync(require("node:path").join(__dirname, "..", "..", "dashboard-src", "board", "done", "done.css"), "utf8");
  assert.match(css, /\.done-cols\{[^}]*grid-template-columns:minmax\(360px,var\(--left\)\) 32px minmax\(360px,var\(--right\)\)/);
  assert.match(css, /@container s4 \(max-width:1000px\)\{[\s\S]*?\.done-cols>\.split,\.done-half>\.lf\{display:none\}/);
});

test("part B: with nothing new the newest day takes the left half, the earlier ones the right", { timeout: 120000 }, async (t) => {
  const w = h.world(t);
  for (const i of [1, 2, 3]) h.end(w, w.add(`Old ${i}`), { kind: "done", merged: true, pr: 900 + i }, new Date(Date.now() - i * DAY).toISOString());
  const page = await h.board(t, await w.server(), { storage: h.seen(Date.now() - HOUR) });
  await h.openDone(page, '[data-half="right"] [data-day]');
  assert.equal(page.$$(`${S} [data-half="left"] [data-day]`).length, 1);
  assert.equal(page.$$(`${S} [data-half="right"] [data-day]`).length, 2);
  assert.match(h.textOf(page, '[data-half="right"]'), /Earlier.*2 days/);
  await page.until(() => page.$(`${S} [data-half="left"] [data-line]`), 6000, "its stories");
});

test("nothing new, a day open, then a story merges: the newest day stays at the left until the day closes (#1316)", { timeout: 120000 }, async (t) => {
  const w = h.world(t);
  for (const i of [1, 2, 3]) h.end(w, w.add(`Old ${i}`), { kind: "done", merged: true, pr: 900 + i }, new Date(Date.now() - i * DAY).toISOString());
  const page = await h.board(t, await w.server(), { storage: h.seen(Date.now() - HOUR) });
  await h.openDone(page, '[data-half="right"] [data-day]');
  const day = () => need(page, `${S} [data-half="right"] [data-day] [data-done-open]`);
  day().click();
  await page.until(() => page.$(`${S} [data-half="right"] [data-day][data-open] [data-line]`), 6000, "the day open");
  const id = h.merged(w, "Arrives later", 1, ["new", "Later thing"]);
  await page.untilAdvancing(() => /1 since/.test(h.headWords(page)), 90, "the new count");
  await page.advance(2000);
  await page.until(() => !page.pending(), 6000, "the reads");
  assert.ok(page.$(`${S} [data-half="left"] [data-done-group="today"]`), "the newest day still stands at the left");
  assert.doesNotMatch(h.textOf(page, `${S} [data-half="left"]`), /more new/);
  day().click();
  await page.untilAdvancing(() => h.rowIds(page, '[data-half="left"]').includes(id), 90, "the new story at the left");
});
