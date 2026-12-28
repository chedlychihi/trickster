// #1288 (docs/features/ship-and-merge.md, Test plan): while main's own push run is red only its repair merges, and the repair ships
// by itself. Journeys repair (steps 1 to 9) and rerun (1 to 4), one test a step. Helper: test/helpers/red-main.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT } = require("../helpers/project");
const H = require("../helpers/red-main");
const { both } = require("../helpers/ci-clock");

const { redWorld, repairing, runs, held, addRepair, repairPr, approve, autoReady, events, mergedOnce, merges, rowOf, FAILING } = H;
test.after(() => { try { H.tpls.check(); } finally { H.tpls.dispose(); } });
const T = { timeout: 120000 };
const RED = "Check every lane serially";
const callLine = (p) => new RegExp(`main is red at ${H.sha7(p)}[0-9a-f]* \\(check \\(ubuntu-latest\\), test "${FAILING}"\\): start its repair: trickster story add "Main is green again: ${FAILING}" --kind fix --repair`);
const merged = (p, id) => { const done = p.merge(id); assert.equal(done.status, 0, p.say(done)); assert.equal(H.stateOfPr(p, id), "MERGED"); };
const listOf = (p) => require("../../scripts/story/store").openStore(p.main);
const item = (p, id) => listOf(p).read().items.find((one) => one.id === id);

test("repair 1: on a red main an approved PR gets the hold line, nothing merges, and the repair is asked for", T, (t) => {
  const p = redWorld(t);
  runs(p, { red: RED });
  assert.match(held(p), /run it again when main is green/);
  assert.match(p.next(), callLine(p));
});

test("repair 2: the repair goes above the line, asks no tests fact, and its reviewer is told the failing test", T, (t) => {
  const p = redWorld(t);
  runs(p, { red: RED });
  held(p);
  p.story("line", "after", "1");
  const added = addRepair(p);
  assert.equal(added.status, 0, p.say(added));
  const list = listOf(p).read();
  assert.ok(list.items.find((one) => one.id === 2).order < list.line.order, "above the line");
  H.route(p, 2, "risky"); // the route that asks the most
  repairPr(p);
  assert.deepEqual(require("../../scripts/story/cards").gateReasons(listOf(p), item(p, 2), { start: false }), []);
  const checked = p.cli("check-tests", "2");
  assert.equal(checked.status, 0, p.say(checked));
  p.doctor();
  assert.match(p.next(), new RegExp(`\\(#2\\): [\\s\\S]*trickster:card-reviewer[\\s\\S]*${FAILING}`));
});

test("repair 3: a repair with a green check and an approval at its head merges, with no test of its own", T, (t) => {
  const p = repairing(t);
  approve(p, 2, repairPr(p));
  merged(p, 2);
});

test("repair 4: main's next run is green: the held --auto merge starts, once", T, async (t) => {
  const p = redWorld(t);
  autoReady(p);
  runs(p, { red: RED });
  held(p, 1, "--auto");
  assert.deepEqual([rowOf(p)?.held, rowOf(p)?.pid], ["red", 0]);
  // a red job that is not required holds nothing
  runs(p, { id: 11, extra: "check (macos-latest)" }, { red: RED });
  events(p);
  await mergedOnce(p);
});

test("repair 5: refused: a mark on a green main, a mark on older work, a repair nobody approved", T, (t) => {
  const green = redWorld(t);
  runs(green, {});
  const refused = addRepair(green);
  assert.notEqual(refused.status, 0, green.say(refused));
  assert.match(green.say(refused), /not red/i);
  const older = repairing(t);
  approve(older, 2, repairPr(older, { min: 60 })); // built and its PR made before main turned red
  held(older, 2);
  const unread = repairing(t);
  repairPr(unread); // the fixture's profile asks no review
  const done = unread.merge(2);
  assert.equal(done.status, 1, unread.say(done));
  assert.match(unread.say(done), /card-reviewer's APPROVED/);
  assert.equal(merges(unread).length, 0);
});

test("repair 6: main turns red while the merge waits for CI: nothing merges", T, (t) => {
  // the hook runs inside the CLI process: `fs` and `file` are its own
  const p = redWorld(t, { checks: both("pending"), on: (n, tools) => {
    if (n === 1) { fs.copyFileSync(`${file}.later`, `${file}.runs`); tools.green(); }
  } });
  runs(p, { red: RED });
  fs.renameSync(path.join(p.dir, "github.json.runs"), path.join(p.dir, "github.json.later"));
  runs(p, {});
  held(p);
  assert.ok(p.waits() > 0, "it waited for CI first");
});

test("repair 7: a risky PR held by red waits with no command, and merges once only when red and risk are both clear", T, async (t) => {
  const p = redWorld(t);
  H.route(p, 1, "risky");
  p.owner("riskyMerge", "on");
  autoReady(p, ["security-reviewer", "card-reviewer"]);
  runs(p, { red: RED });
  held(p, 1, "--auto");
  const line = p.next().split("\n").find((one) => one.includes("(#1)")) || "";
  assert.match(line, /main is red at/);
  assert.doesNotMatch(line, /merge refused|trickster merge 1/);
  p.owner("riskyMerge", "off");
  runs(p, { id: 11 }, { red: RED });
  events(p);
  assert.equal(merges(p).length, 0, "green, but risky work waits");
  assert.ok(rowOf(p)?.held, "still held");
  p.owner("riskyMerge", "on");
  events(p);
  await mergedOnce(p);
});

test("repair 8: a second repair while one is open is refused and named", T, (t) => {
  const p = repairing(t);
  const second = addRepair(p, "Another repair");
  assert.notEqual(second.status, 0, p.say(second));
  assert.match(p.say(second), /#2\b/);
  assert.equal(item(p, 3), undefined);
});

test("repair 9: the repair is merged and main's run still open: nobody is called again", T, (t) => {
  const p = repairing(t, { ended: 120 });
  approve(p, 2, repairPr(p));
  merged(p, 2);
  runs(p, { id: 11, status: "in_progress" }, { red: RED, ended: 120 });
  p.doctor();
  assert.doesNotMatch(p.next(), /main is red/);
});

test("rerun 1: an outage asks for a rerun, not a repair; held while it runs; green starts the held merge", T, async (t) => {
  const p = redWorld(t);
  autoReady(p);
  runs(p, { red: "Set up job" });
  held(p, 1, "--auto");
  const said = p.next();
  assert.match(said, /gh run rerun 10 --failed/);
  assert.doesNotMatch(said, /--repair/);
  runs(p, { attempt: 2, status: "in_progress" });
  held(p);
  runs(p, { attempt: 2 });
  events(p);
  await mergedOnce(p);
});

test("rerun 2: a cancelled newest run or a failing gh keeps the saved red", T, (t) => {
  const p = redWorld(t);
  runs(p, { red: RED });
  held(p);
  runs(p, { id: 11, conclusion: "cancelled" }, { red: RED });
  held(p);
  p.env.FAKE_GH_RUNS_DOWN = "1";
  held(p);
});

test("rerun 3: a flaky red asks for a repair, in a command no shell reads; main green first, the mark stays", T, (t) => {
  const p = redWorld(t);
  runs(p, { red: RED, log: "test/a$(x)`y`.test.js" });
  held(p);
  const call = p.next().split("\n").find((one) => one.includes("--repair")) || "";
  assert.match(call, /trickster story add "Main is green again: test\/a/);
  assert.doesNotMatch(call, /[$`]/);
  const added = addRepair(p);
  assert.equal(added.status, 0, p.say(added));
  runs(p, { id: 11 }, { red: RED });
  approve(p, 2, repairPr(p));
  merged(p, 2);
});

test("rerun 4: a rerun red again keeps redSince and the mark: the repair built meanwhile still merges", T, (t) => {
  const p = repairing(t, { ended: 30 });
  approve(p, 2, repairPr(p, { min: 10 }));
  runs(p, { attempt: 2, red: RED, ended: 1 });
  held(p);
  merged(p, 2);
});

for (const [flag, value] of [["--branch", "feature/x"], ["--pr", "1"]]) test(`repair add refuses existing work via ${flag}`, { timeout: 120000 }, (t) => {
  const p = redWorld(t);
  runs(p, { red: RED });
  const done = p.cli("add", "Main is green again", "--kind", "fix", "--repair", flag, value);
  assert.notEqual(done.status, 0, p.say(done));
  assert.match(p.say(done), new RegExp(`${flag}.*new.*(?:branch|work)|new.*${flag}`, "i"));
  assert.match(p.say(done), /without --branch.*--pr|leave.*--branch.*--pr/i);
  assert.equal(item(p, 2), undefined);
});

test("repair age: an old own commit with new built and PR facts stays held", { timeout: 120000 }, (t) => {
  const p = repairing(t);
  approve(p, 2, repairPr(p, { committed: new Date(Date.now() - 3600000).toISOString() }));
  held(p, 2);
});

test("old work under the mark is refused without tests once main is green again", T, (t) => {
  const p = repairing(t);
  approve(p, 2, repairPr(p, { committed: new Date(Date.now() - 3600000).toISOString() }));
  runs(p, { id: 11 }, { red: RED });
  const done = p.merge(2);
  assert.equal(done.status, 1, p.say(done));
  assert.match(p.say(done), /before its first code commit/);
  assert.equal(merges(p).length, 0);
});

test("a mark without its red time is held, and the line says to add the repair again", T, (t) => {
  const p = repairing(t);
  approve(p, 2, repairPr(p));
  listOf(p).change((list) => { delete list.items.find((one) => one.id === 2).repair.redSince; return { list }; });
  assert.match(held(p, 2), /#2 [^\n]*add[^\n]*--kind fix --repair/);
});

test("Stop asks for the watch while a red-held merge has a green run", T, (t) => {
  const p = redWorld(t);
  p.fact(1, "agent-started", { role: "builder", session: "s1", branch: "feature/x" });
  runs(p, { red: RED }); autoReady(p); held(p, 1, "--auto");
  const hook = spawnSync(process.execPath, [path.join(ROOT, "scripts/hooks/watch-ask.js")], { cwd: p.main, env: { ...p.env, CLAUDE_PROJECT_DIR: p.main }, input: JSON.stringify({ session_id: "s1" }), encoding: "utf8", windowsHide: true });
  assert.match(hook.stdout, /waits for a green main[\s\S]*trickster agents --watch --session s1/);
});

test("watch keeps this session's red hold alive without agents and green starts it once", { timeout: 120000 }, async (t) => {
  const p = redWorld(t);
  p.fact(1, "agent-started", { role: "builder", session: "s1", branch: "feature/x" });
  runs(p, { red: RED }); autoReady(p); held(p, 1, "--auto");
  const results = require("../../scripts/story/watch-results"), store = listOf(p);
  results.fresh(store.dir, "told", "s1", results.openOf(store, "s1").map((one) => one.key));
  const before = p.calls().filter((args) => args[0] === "run" && args[1] === "list").length;
  const watching = p.watching();
  await require("../helpers/next-step").until(() => watching.child.exitCode !== null || p.calls().filter((args) => args[0] === "run" && args[1] === "list").length >= before + 2);
  assert.equal(watching.child.exitCode, null, "a red-held merge is still waiting");
  const other = await p.watching("another-session").done;
  assert.equal(other.code, 2, other.output);
  runs(p, { id: 11 }, { red: RED });
  await mergedOnce(p);
  watching.child.kill(); await watching.done;
  assert.equal(merges(p).length, 1);
});

test("watch leaves a red hold when automatic merging is off", { timeout: 120000 }, async (t) => {
  const p = redWorld(t);
  p.fact(1, "agent-started", { role: "builder", session: "s1", branch: "feature/x" });
  runs(p, { red: RED }); autoReady(p); held(p, 1, "--auto"); p.owner("autoMerge", "off");
  const results = require("../../scripts/story/watch-results"), store = listOf(p);
  results.fresh(store.dir, "told", "s1", results.openOf(store, "s1").map((one) => one.key));
  assert.equal((await p.watching().done).code, 2);
  assert.equal(merges(p).length, 0);
});
