// Journey board-one-record (docs/specs/board-cards.md, "One record a story"; #965). Part 5; the drawn Plan and card (part 8) stand in board-cards.test.js.
// `views` of /api/state is read from a real server; the cost test calls `viewsOf` (scripts/dashboard/story-view.js) itself.
const git = require("../helpers/git-count"); // before any module that takes execFileSync
const next = require("../../scripts/story/next-list");
let ordered = 0;
const real = next.orderOf;
next.orderOf = (...args) => { ordered += 1; return real(...args); }; // before story-view takes it
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const { world, github, pr, poll, ago, views, stateOf, lib } = require("../helpers/board-sections-sample");
const { big } = require("../helpers/new-state-sample");
const { ROOT } = require("../helpers/project");

const NO_PID = 2147483646; // no process can hold it
const SIGN_OFF = [{ kind: "fact", name: "signed-off" }, { kind: "stage", name: "Sign-off", after: "merge", endsWith: "signed-off" }];

test("part 5: every story stands in the column the store's stage gives, a finished one in none", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const at = (title, set) => { const id = w.add(title); set?.(id); return id; };
  const ids = {
    todo: at("plain"), inbox: at("idea", (id) => w.patch(id, { inbox: true })),
    critic: at("critic read", (id) => w.fact(id, "agent-started", { role: "spec-reviewer" })), agreed: at("agreed", (id) => w.fact(id, "spec-agreed")),
    tests: at("tests", (id) => w.move(id, "tests", { branch: "feature/t" })), building: at("building", (id) => w.move(id, "building", { branch: "feature/b" })),
    checks: at("checks", (id) => w.move(id, "checks", { branch: "feature/c" })), look: at("look", (id) => w.move(id, "look", { branch: "feature/l", pr: 41 })),
    merge: at("merge", (id) => w.move(id, "merge", { branch: "feature/m", pr: 42 })), draft: at("draft", (id) => w.patch(id, { link: { branch: "feature/d", pr: 43 } })),
    shipped: at("shipped draft", (id) => { w.patch(id, { link: { branch: "feature/s", pr: 44 } }); w.fact(id, "shipped", { pr: 44, branch: "feature/s" }); }),
    done: at("done", (id) => w.finish(id)),
  };
  const view = lib("story", "view.js").readView(w.dir);
  w.view({ ...view, prs: { ...view.prs, 43: { state: "OPEN", draft: true, branch: "feature/d" }, 44: { state: "OPEN", draft: true, branch: "feature/s" } } });
  const record = await views(await w.server());
  const got = Object.fromEntries(Object.entries(ids).map(([name, id]) => [name, record[id]?.stage]));
  assert.deepEqual(got, { todo: "todo", inbox: "inbox", critic: "spec", agreed: "spec", tests: "tests", building: "building", checks: "checks", look: "look", merge: "merge", draft: "building", shipped: "checks", done: undefined });
  assert.ok(record[ids.tests].testsAt, "a story in Tests says when the tests were written");
  assert.equal(record[ids.building].testsAt, undefined, "only there");
});

test("part 5: a story on hold stands in the stage it has without the hold, with hold true", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const todo = w.add("held in To do"), built = w.add("held while building"), merged = w.add("held with a merged PR");
  w.move(built, "building", { branch: "feature/b" });
  w.patch(merged, { link: { branch: "feature/m", pr: 9 } });
  w.view({ prs: { 9: { state: "MERGED" } }, branches: { "feature/b": { head: "a".repeat(40), ahead: 1 } } });
  for (const id of [todo, built, merged]) w.patch(id, { hold: { reason: "later", at: ago(1) } });
  const record = await views(await w.server());
  assert.deepEqual([todo, built, merged].map((id) => [record[id].stage, record[id].hold]), [["todo", true], ["building", true], ["merge", true]]);
});

test("part 5: a Part 2: line is a step and a part; a question, a report, a moved and a dropped line are no steps", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const id = w.add("steps"), plain = w.add("no parts");
  const step = (n, text, more) => ({ id: n, text, type: "task", done: false, ...more });
  w.patch(id, { steps: [step(1, "done", { done: true }), step(2, "Which colour?", { type: "question" }), step(3, `Part 2: ${"x".repeat(200)}`),
    step(4, "moved away", { resolution: { kind: "moved" } }), step(5, "dropped", { resolution: { kind: "wont-do" } }), step(6, "builder: DONE"),
    step(7, "Part 1: the frame", { done: true }), step(8, "from #12: a wish")] });
  w.patch(plain, { steps: [step(1, "one")] });
  const record = await views(await w.server());
  const { steps, parts } = record[id];
  assert.deepEqual([steps.done, steps.all], [2, 4]);
  assert.ok(steps.next.startsWith("xxx") && steps.next.length <= 120, steps.next);
  assert.deepEqual(parts.map((one) => [one.text.slice(0, 9), one.done]), [["xxxxxxxxx", false], ["the frame", true]]);
  assert.ok(parts[0].text.length <= 120, parts[0].text);
  assert.deepEqual([record[plain].steps.all, record[plain].parts], [1, undefined]);
});

test("part 5: a reopened story does not show the stage of facts from before its last merge", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const id = w.add("came back", { kind: "chore" });
  w.move(id, "building", { branch: "chore/back", pr: 11 });
  w.fact(id, "tests-written", { branch: "chore/back" }, 30);
  w.fact(id, "merged", { pr: 11 }, 20);
  w.view({ prs: { 11: { state: "MERGED" } }, branches: { "chore/back": { head: "a".repeat(40), ahead: 1 } } });
  const done = [];
  assert.equal(lib("story", "reopen.js").run([String(id), "not done"], { store: w.store, env: {}, out: () => {}, err: (line) => done.push(line), local: (ref) => ({ id: ref }), caller: () => false }), 0, done.join());
  const record = await views(await w.server());
  assert.equal(record[id].stage, "building");
});

test("part 5: places follow the list above the line; To do's groups name the rest, a story below the line is Later or Not in a track", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const above = Array.from({ length: 8 }, (_, i) => w.add(`planned ${i}`)), held = w.add("held"), tracked = w.add("below, in a track"), loose = w.add("below, in none");
  w.patch(held, { hold: { reason: "later", at: ago(1) } });
  w.track("Speed", ...above, held, tracked);
  const dashboard = await w.server();
  const free = await views(dashboard);
  assert.deepEqual([...above, held, tracked, loose].map((id) => free[id].place), [1, 2, 3, 4, 5, 6, 7, 8, undefined, 9, 10], "no line: every story that is not on hold");
  assert.deepEqual([above[5], above[6], held, loose].map((id) => free[id].group), ["next", "later", "hold", "later"]);
  w.line([...above.slice(0, 2), held]);
  const record = await poll(async () => { const got = await views(dashboard); return got[tracked].place === undefined && got; }, "the places of the line");
  assert.deepEqual([above[0], above[1], above[2], held, tracked, loose].map((id) => record[id].place), [1, 2, undefined, undefined, undefined, undefined]);
  assert.deepEqual([above[0], above[2], held, tracked, loose].map((id) => record[id].group), ["next", "later", "next", "later", "loose"]);
  w.line([]);
  const none = await poll(async () => { const got = await views(dashboard); return got[above[0]].place === undefined && got; }, "nothing above the line");
  assert.deepEqual([above[0], tracked].map((id) => [none[id].place, none[id].group]), [[undefined, "later"], [undefined, "later"]]);
});

test("part 5: a story's track shows while it is active; a project without plan, tracks or GitHub has no track, check or merging", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const mine = w.add("mine"), alone = w.add("alone");
  const dashboard = await w.server();
  const bare = (await views(dashboard))[alone];
  assert.deepEqual(Object.keys(bare).filter((key) => !["from", "stage", "place", "group"].includes(key)), [], "a left-out field means none");
  assert.equal(bare.from, "todo");
  w.track("Speed", mine);
  const record = await poll(async () => { const got = await views(dashboard); return got[mine].track && got; }, "the track");
  assert.equal(record[mine].track.name, "Speed");
  assert.equal(record[alone].track, undefined);
  const tracks = lib("story", "tracks.js");
  assert.ok(!tracks.write(w.store, (plan, list) => tracks.VERBS.retire({ words: ["speed"], now: Date.now() }, plan, list)).error, "fixture: retire");
  await poll(async () => !(await views(dashboard))[mine].track, "a retired track to go");
});

test("part 5: a finished story a project's own stage after Merge still draws has its record, another finished one none", { timeout: 120000 }, async (t) => {
  const w = world(t, { config: { extensions: SIGN_OFF } });
  const waits = w.add("waits for sign-off"), signed = w.add("signed off");
  w.finish(waits);
  w.finish(signed);
  w.fact(signed, "signed-off");
  const dashboard = await w.server();
  const record = await views(dashboard);
  const own = (await stateOf(dashboard)).columns.find((column) => column.extension);
  assert.ok(own, "fixture: the project's column");
  assert.equal(record[waits]?.stage, own.id);
  assert.equal(record[signed]?.stage, undefined);
});

const mergeRows = async (dashboard) => (await stateOf(dashboard)).status.needsList.filter((row) => row.kind === "merge").map((row) => row.id).sort((a, b) => a - b);
const inMerge = (w, number, fields) => { const id = w.add(`pr ${number}`, fields); w.move(id, "merge", { branch: `feature/${number}`, pr: number }); return id; };
const green = [["unit", "SUCCESS"]];

test("part 5: merging is true under a live lock, in its queue or in a running train, and Needs you asks only for the other; a dead lock or a queue without one does not count", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const [queued, locked, trained, waiting] = [51, 52, 53, 54].map((number) => inMerge(w, number));
  const folder = path.join(w.main, ".git", "trickster");
  const lock = (pid) => { fs.mkdirSync(folder, { recursive: true }); fs.writeFileSync(path.join(folder, "merge"), JSON.stringify({ pid, prs: "#52", startedAt: ago(1) })); };
  lock(process.pid);
  fs.mkdirSync(path.join(folder, "merge-queue"), { recursive: true });
  fs.writeFileSync(path.join(folder, "merge-queue", "000000000000001-51.json"), JSON.stringify({ args: ["51"], by: null }));
  w.check("train", { kind: "train", prs: [53], pid: process.pid, at: ago(0), lanes: [{ name: "train", status: "running", seconds: 0 }] });
  const dashboard = await w.server();
  const merging = async () => { const record = await views(dashboard); return [queued, locked, trained, waiting].map((id) => Boolean(record[id].merging)); };
  assert.deepEqual(await merging(), [true, true, true, false]);
  assert.deepEqual(await mergeRows(dashboard), [waiting]);
  lock(NO_PID);
  await poll(async () => (await merging()).join() === "false,false,true,false", "a dead lock and its queue to stop counting");
  fs.rmSync(path.join(folder, "merge"));
  assert.deepEqual(await merging(), [false, false, true, false], "a queue with no lock");
});

test("part 5: in Merge, open steps are counted and take the Needs-you row away; a pull request of only specs is judged by its files", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const done = inMerge(w, 61), open = inMerge(w, 62), specsOnly = inMerge(w, 63), unread = inMerge(w, 64), guide = inMerge(w, 65, { kind: "docs" }), ownSpec = inMerge(w, 66, { kind: "docs" });
  for (const id of [open, specsOnly, unread, guide, ownSpec]) w.patch(id, { steps: [{ id: 1, text: "one", type: "task", done: false }] });
  w.fact(ownSpec, "spec-agreed", { spec: "docs/specs/own.md" });
  github(t, w, [pr(61, "feature/61", green, ["a.js"]), pr(62, "feature/62", green, ["a.js", "docs/specs/a.md"]), pr(63, "feature/63", green, ["docs/specs/a.md", "docs/changes/a.md"]),
    pr(64, "feature/64", green), pr(65, "feature/65", green, ["docs/guide.md"]), pr(66, "feature/66", green, ["docs/specs/own.md"])]);
  const dashboard = await w.server();
  const record = await poll(async () => { const got = await views(dashboard); return got[done].check && got[specsOnly].open === undefined && got[ownSpec].open === undefined && got; }, "GitHub's checks and files");
  assert.deepEqual([done, open, specsOnly, unread, guide, ownSpec].map((id) => record[id].open || 0), [0, 1, 0, 1, 1, 0]);
  assert.deepEqual(await mergeRows(dashboard), [done, specsOnly, ownSpec]);
});

test("part 5: in Merge a low without an answer is counted and takes the Needs-you row away, for a pull request of only specs too", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const code = inMerge(w, 71), specs = inMerge(w, 72), answered = inMerge(w, 73);
  for (const id of [code, specs, answered]) w.fact(id, "low", { file: "a.js", text: "a small thing", sha: "a".repeat(40) }, 3);
  w.fact(answered, "low-answer", { id: 1, answer: "idea" });
  github(t, w, [pr(71, "feature/71", green, ["a.js"]), pr(72, "feature/72", green, ["docs/specs/a.md"]), pr(73, "feature/73", green, ["a.js"])]);
  const dashboard = await w.server();
  const record = await views(dashboard);
  assert.deepEqual([code, specs, answered].map((id) => record[id].lows || 0), [1, 1, 0]);
  assert.deepEqual(await mergeRows(dashboard), [answered]);
});

test("part 5: a reopened story in Merge ignores the look asked before its last merge", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const back = w.add("came back"), asked = w.add("asked now");
  w.move(back, "building", { branch: "feature/back", pr: 11 });
  w.fact(back, "look-asked", {}, 30);
  w.fact(back, "merged", { pr: 11 }, 20);
  w.view({ prs: { 11: { state: "MERGED" } }, branches: {} });
  assert.equal(lib("story", "reopen.js").run([String(back), "not done"], { store: w.store, env: {}, out: () => {}, err: () => {}, local: (ref) => ({ id: ref }), caller: () => false }), 0, "fixture: reopen");
  w.patch(back, { link: { branch: "feature/again", pr: 12 } });
  w.view({ prs: { 11: { state: "MERGED" }, 12: { state: "OPEN", branch: "feature/again" } }, branches: {} });
  w.move(asked, "look", { branch: "feature/asked", pr: 13 });
  const record = await views(await w.server());
  assert.deepEqual([record[back].stage, record[asked].stage], ["merge", "look"]);
});

test("part 5: a run of this PC is a card's check only while it runs or at the branch head", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const make = (name, record) => {
    const id = w.add(name), branch = `feature/${name}`, sha = w.branch(branch);
    w.move(id, "building", { branch });
    w.check(name, { branch, story: id, sha, ...record(sha) });
    return id;
  };
  const red = [{ name: "unit", status: "green", seconds: 1 }, { name: "docs", status: "red", seconds: 1 }];
  const head = make("head", () => ({ lanes: red }));
  const old = make("old", () => ({ sha: "0".repeat(40), lanes: red }));
  const stopped = make("stopped", () => ({ stopped: true, lanes: red }));
  const running = make("running", () => ({ sha: "0".repeat(40), pid: process.pid, at: ago(0), lanes: [{ name: "unit", status: "running", seconds: 0 }] }));
  const dashboard = await w.server();
  const record = await poll(async () => { const got = await views(dashboard); return got[head].check && got; }, "the check at the branch head");
  assert.deepEqual([record[head].check.state, record[head].check.done, record[head].check.all, record[head].check.part], ["failed", 1, 2, "docs"]);
  assert.equal(record[running].check.state, "running");
  assert.equal(record[old].check, undefined, "a run of an older commit is no answer");
  assert.equal(record[stopped].check, undefined, "a stopped run is no answer");
});

test("part 5: an open PR takes GitHub's check, the passed one too", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const green = w.add("green"), red = w.add("red");
  w.move(green, "merge", { branch: "feature/g", pr: 61 });
  w.move(red, "merge", { branch: "feature/r", pr: 62 });
  github(t, w, [pr(61, "feature/g", [["unit", "SUCCESS"]]), pr(62, "feature/r", [["unit", "SUCCESS"], ["docs", "FAILURE"]])]);
  const dashboard = await w.server();
  const record = await poll(async () => { const got = await views(dashboard); return got[green].check && got[red].check && got; }, "GitHub's checks");
  assert.equal(record[green].check.state, "passed");
  assert.deepEqual([record[red].check.state, record[red].check.part], ["failed", "docs"]);
});

test("part 5: cost: at 1,000 stories no redraw starts git, only a changed story and a hold's day work out the order", { timeout: 120000 }, (t) => {
  const where = big(t, { stories: 1000, facts: 2000 });
  const held = where.items.find((one) => one.stage === "todo" && !one.inbox && !one.link), { plusDays, dayOf, offsetOf } = lib("story", "waits.js");
  const hold = { reason: "later", at: ago(1), until: plusDays(dayOf(Date.now(), offsetOf(Date.now())), 1) };
  assert.equal(where.store.change((list) => ({ status: 200, list: { ...list, items: list.items.map((one) => (one.id === held.id ? { ...one, hold } : one)) } })).status, 200);
  const clockNames = ["TRICKSTER_GH", "TRICKSTER_NOW"], before = clockNames.map((name) => process.env[name]); // the store takes its clock from these two
  t.after(() => clockNames.forEach((name, at) => { if (before[at] === undefined) delete process.env[name]; else process.env[name] = before[at]; }));
  const { viewsOf } = require(path.join(ROOT, "scripts", "dashboard", "story-view.js"));
  const { readState } = lib("dashboard", "data.js");
  let place;
  const redraw = () => {
    const state = readState(where.main), from = ordered;
    const { starts, value } = git.counted(() => viewsOf(state));
    place = value[held.id]?.place;
    return { starts, runs: ordered - from };
  };
  redraw(); // the first read after a start may wait for git
  const write = (name, value) => { const file = path.join(where.store.dir, name); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(value)); };
  write("agents-active.json", [{ role: "builder", job: `#${where.building[0].id} x`, since: ago(1), doingAt: ago(0) }]);
  assert.deepEqual(redraw(), { starts: [], runs: 0 }, "a sign of life");
  write("checks/new.json", { at: ago(0), lanes: [{ name: "unit", status: "green", seconds: 1 }] });
  assert.deepEqual(redraw(), { starts: [], runs: 0 }, "a new check");
  assert.equal(where.store.change((list) => ({ status: 200, list: { ...list, items: list.items.map((one) => (one.id === where.items[0].id ? { ...one, title: "changed" } : one)) } })).status, 200);
  assert.deepEqual(redraw(), { starts: [], runs: 1 }, "a changed story");
  assert.equal(place, undefined, "still on hold");
  Object.assign(process.env, { TRICKSTER_GH: path.join(where.store.dir, "no gh.js"), TRICKSTER_NOW: new Date(Date.now() + 2 * 86400000).toISOString() });
  assert.deepEqual(redraw(), { starts: [], runs: 1 }, "the hold's day, no file written");
  assert.ok(place, "it has its place");
});
