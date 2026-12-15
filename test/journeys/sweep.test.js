// The board sweep's journey (docs/specs/board-sweep.md, Flow 3 and 6-8, "Shows in", Test plan 4-7 and 9; story #283):
// a throwaway project (spaces and non-ASCII letters in its path, helpers/project.js), `trickster story sweep` and
// `story sweep apply <file.json>` run as the user would, and the dashboard on port 0 (helpers/dashboard-live.js),
// stopped by its test. No gh: the sweep makes no gh call (Flow 2). Apply items follow Spec values "Apply file"; a
// rehome item without `target` moves the step to a new Inbox item; a batch item is { kind: "batch", ids }.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { storyProject } = require("../helpers/story-mgmt");
const { serve, ask, elements, text, partOf, EVIL, sleep } = require("../helpers/board3");

const bytes = (p) => ["stories.json", "facts.jsonl"].map((name) => { const file = path.join(p.state, name); return fs.existsSync(file) ? fs.readFileSync(file, "utf8") : ""; });
const logs = (p, ...ids) => ids.map((id) => (p.item(id).log || []).length);
/** The apply file in the project's temp folder; items get the story's current updatedAt unless they carry one */
function applyFile(p, items, goal = "Clean board Ã©") {
  const file = path.join(p.dir, "sweep apply Ã©.json");
  const stamped = items.map((item) => (item.kind === "batch" || item.updatedAt ? item : { ...item, updatedAt: p.item(item.id).updatedAt }));
  fs.writeFileSync(file, JSON.stringify({ sweepAt: new Date().toISOString(), goal, items: stamped }));
  return file;
}
const said = (done) => `${done.stdout}\n${done.stderr}`;

test("sweep: never writes; --json has the 4 sections, Auto and counts; its Path is plan --path's", { timeout: 120000 }, (t) => {
  const p = storyProject(t);
  p.ok("main", "add", "Checkout");
  p.ok("idea", "Inbox Ã© one");
  p.ok("add", "Holder", "--size", "M");
  reportStep(p, 3, "later: try a cache");
  reportStep(p, 3, "auto: lane timing 3s"); // #276: the CLI refuses a report as a step; an old store can hold one
  p.ok("add", "Base work", "--size", "S");
  const before = bytes(p);
  const shown = p.ok("sweep");
  const json = JSON.parse(p.ok("sweep", "--json"));
  assert.deepEqual(bytes(p), before, "the store's bytes unchanged");
  // #713 (triage-pass.md value 15, Contract): the Triage section is the triage pass now; --json keeps `triage` as an empty list for one release
  for (const name of ["Re-home", "Quick wins", "Path", "Auto"]) assert.match(shown, new RegExp(name), name);
  assert.doesNotMatch(shown, /^Triage \(/m, "no Triage section");
  assert.ok(shown.includes(p.ok("plan", "--path").trim()), `the Path section is plan --path's:\n${shown}`);
  for (const key of ["triage", "rehome", "quickWins", "path", "auto", "counts"]) assert.ok(key in json, key);
  assert.deepEqual(json.triage, []);
  assert.equal(json.counts.triage, 0);
  assert.equal(json.counts.rehome, 1);
  assert.equal(typeof json.counts.quickWins, "number");
  assert.deepEqual(json.auto.map((entry) => [entry.id, entry.step]), [[3, 2]]);
});

test("apply: an accept with Done when, a re-home to a new idea, a decline and the batch write together, one log entry each", { timeout: 120000 }, (t) => {
  const p = storyProject(t);
  p.ok("main", "add", "Checkout");
  p.ok("idea", "Accept me");
  p.ok("idea", "Decline me");
  p.ok("add", "Holder");
  reportStep(p, 4, "later: try a cache");
  p.ok("add", "Next work");
  const before = logs(p, 2, 3, 4);
  const file = applyFile(p, [
    { kind: "triage", id: 2, exit: "accept", main: 1, doneWhen: ["Totals add up"] },
    { kind: "triage", id: 3, exit: "decline", reason: "not needed" },
    { kind: "rehome", id: 4, step: 1, exit: "moved" },
    { kind: "batch", ids: [2, 5] }]);
  p.ok("sweep", "apply", file);
  assert.deepEqual([p.item(2).stage, p.item(2).parent, p.item(2).doneWhen], ["todo", 1, ["Totals add up"]]);
  assert.deepEqual([p.item(3).stage, p.item(3).resolution?.kind], ["done", "wont-do"]);
  const made = p.list().items.find((item) => item.inbox === true && /try a cache/.test(item.title));
  assert.ok(made, "the step's new Inbox item");
  const moved = p.item(4).steps.find((one) => one.id === 1);
  assert.deepEqual([moved.resolution?.kind, moved.resolution?.to], ["moved", made.id]);
  assert.deepEqual([p.list().batch?.ids, p.list().batch?.goal], [[2, 5], "Clean board Ã©"]);
  assert.deepEqual(logs(p, 2, 3, 4), before.map((n) => n + 1), "one log entry per applied item");
});

test("apply: six accepts into one main story are all written in To do (planned stories are uncapped)", { timeout: 120000 }, (t) => {
  const p = storyProject(t);
  p.ok("main", "add", "Checkout");
  const ids = [2, 3, 4, 5, 6, 7];
  for (const id of ids) p.ok("idea", `Idea ${id} in`);
  const done = p.run("sweep", "apply", applyFile(p, ids.map((id) => ({ kind: "triage", id, exit: "accept", main: 1, doneWhen: [`Done ${id}`] }))));
  assert.deepEqual(ids.map((id) => [p.item(id).stage, p.item(id).parent]), ids.map(() => ["todo", 1]), "no cap on planned stories: the sixth is accepted too");
  assert.doesNotMatch(said(done), /unknown command/);
});

test("apply: a stale updatedAt drops only that item, named; the others are written", { timeout: 120000 }, (t) => {
  const p = storyProject(t);
  p.ok("main", "add", "Checkout");
  p.ok("idea", "Changed since");
  p.ok("idea", "Still the same");
  const done = p.run("sweep", "apply", applyFile(p, [
    { kind: "triage", id: 2, exit: "accept", main: 1, doneWhen: ["x"], updatedAt: "2020-01-01T00:00:00.000Z" },
    { kind: "triage", id: 3, exit: "decline", reason: "not needed" }]));
  assert.equal(p.item(2).stage, "inbox", "the stale item is not written");
  assert.equal(p.item(3).stage, "done");
  assert.match(said(done), /#2\b/);
  assert.doesNotMatch(said(done), /unknown command/);
});

test("apply as an agent is refused and writes nothing", { timeout: 120000 }, (t) => {
  const p = storyProject(t, {}, { TRICKSTER_AGENT: "builder" });
  p.ok("idea", "Agent idea");
  const file = applyFile(p, [{ kind: "triage", id: 1, exit: "decline", reason: "not needed" }]);
  const before = bytes(p);
  const done = p.run("sweep", "apply", file);
  assert.notEqual(done.status, 0);
  assert.match(done.stderr, /agent/i);
  assert.deepEqual(bytes(p), before);
});

test("apply in Away writes `later` proposals only: nothing triaged", { timeout: 120000 }, (t) => {
  const p = storyProject(t);
  p.ok("main", "add", "Checkout");
  p.ok("idea", "Away idea");
  p.git("config", "--local", "trickster.mode", "away");
  p.git("config", "--local", "trickster.awayUntil", new Date(Date.now() + 3600e3).toISOString());
  p.ok("sweep", "apply", applyFile(p, [{ kind: "triage", id: 2, exit: "accept", main: 1, doneWhen: ["x"] }]));
  assert.equal(p.item(2).stage, "inbox");
  assert.ok(p.item(2).log.some((entry) => entry.kind === "later"), "a later proposal");
  assert.ok(!p.facts().some((fact) => fact.kind === "triaged"), "no triaged fact");
});

test("dashboard: Needs you's Sweep row has zero triage and counts re-home, links /sweep, no id pill, hidden at 0; /sweep is escaped", { timeout: 120000 }, async (t) => {
  const p = storyProject(t);
  p.ok("idea", `${EVIL} idea`);
  p.ok("idea", "Snoozed idea");
  p.ok("triage", "2", "snooze", "--until", "2099-01-01");
  p.ok("add", `${EVIL} Holder`, "--size", "L");
  reportStep(p, 3, "later: try a cache");
  const dashboard = await serve(t, p.main);
  const board = await ask(dashboard, "/old");
  const row = elements(partOf(board.body, "top-needs"), '<div\\b[^>]*class="need\\b').find((one) => /Sweep:/.test(text(one)));
  assert.ok(row, "a Sweep row in Needs you");
  assert.match(text(row), /Sweep: 0 triage, 1 re-home, \d+ quick wins?/);
  assert.match(row, /href="\/sweep"/);
  assert.doesNotMatch(row, /id-pill/);
  const page = await ask(dashboard, "/sweep");
  assert.equal(page.status, 200);
  assert.ok(page.body.includes("&lt;img src=x onerror=alert(1)&gt;") && !page.body.includes(EVIL), "the re-home story's title, escaped");
  p.ok("triage", "1", "decline", "--reason", "not needed");
  p.ok("resolve", "3.1", "wont-do", "--reason", "not needed");
  let board2 = "";
  // the server reads the store on its own tick: poll with a deadline, never a fixed wait
  for (const end = Date.now() + 10000; Date.now() < end; await sleep(50)) if (!/Sweep:/.test(board2 = (await ask(dashboard, "/old")).body)) break;
  assert.doesNotMatch(board2, /Sweep:/, "every count 0: the row is hidden");
});

// Fix round 1 (owner rulings 28-11). A report step is written into stories.json directly: once #276 lands, `story step`
// refuses an agent-name prefix, and these tests stay about the sweep.
function reportStep(p, id, text) {
  const file = path.join(p.state, "stories.json");
  const list = JSON.parse(fs.readFileSync(file, "utf8"));
  const item = list.items.find((one) => one.id === id);
  const n = item.nextStep || (item.steps || []).length + 1;
  item.steps = [...(item.steps || []), { id: n, text, done: false, at: item.updatedAt, addedAt: item.updatedAt, type: "task", serves: 1 }];
  item.nextStep = n + 1;
  fs.writeFileSync(file, JSON.stringify(list));
  return n;
}
const movedToLog = (p, id, n, text) => {
  const item = p.item(id);
  return [item.steps.find((one) => one.id === n)?.resolution?.kind, item.log.some((entry) => entry.kind === "report" && entry.text === text)];
};

test("apply --auto with no file moves each Auto step to its story's log as a report and resolves it moved", { timeout: 120000 }, (t) => {
  const p = storyProject(t);
  p.ok("add", "Holder");
  const n = reportStep(p, 1, "builder: DONE Ã©, 3/3 pass");
  p.ok("sweep", "apply", "--auto");
  assert.deepEqual(movedToLog(p, 1, n, "builder: DONE Ã©, 3/3 pass"), ["moved", true], "the step kept, resolved moved; its text in the log");
  assert.equal(JSON.parse(p.ok("sweep", "--json")).auto.length, 0, "not listed again");
});

test("apply with a file also moves the Auto steps", { timeout: 120000 }, (t) => {
  const p = storyProject(t);
  p.ok("idea", "Decline me");
  p.ok("add", "Holder");
  const n = reportStep(p, 2, "auto: lane timing 3s");
  p.ok("sweep", "apply", applyFile(p, [{ kind: "triage", id: 1, exit: "decline", reason: "not needed" }]));
  assert.deepEqual(movedToLog(p, 2, n, "auto: lane timing 3s"), ["moved", true]);
});

test("apply --auto in Away moves nothing", { timeout: 120000 }, (t) => {
  const p = storyProject(t);
  p.ok("add", "Holder");
  const n = reportStep(p, 1, "auto: lane timing 3s");
  p.git("config", "--local", "trickster.mode", "away");
  p.git("config", "--local", "trickster.awayUntil", new Date(Date.now() + 3600e3).toISOString());
  p.ok("sweep", "apply", "--auto");
  assert.deepEqual(movedToLog(p, 1, n, "auto: lane timing 3s"), [undefined, false]);
});

test("apply: an accept saves its proposed size and tag; an accept as a step writes Done when on the target story", { timeout: 120000 }, (t) => {
  const p = storyProject(t);
  p.ok("main", "add", "Checkout");
  p.ok("idea", "Sized idea");
  p.ok("add", "Target", "--done-when", "Old line");
  p.ok("idea", "Step idea");
  p.ok("sweep", "apply", applyFile(p, [
    { kind: "triage", id: 2, exit: "accept", main: 1, size: "S", tag: "leverage", doneWhen: ["Works"] },
    { kind: "triage", id: 4, exit: "accept", target: 3, doneWhen: ["Step done"] }]));
  assert.deepEqual([p.item(2).size, p.item(2).tag], ["S", "leverage"]);
  assert.deepEqual(p.item(3).doneWhen, ["Old line", "Step done"]);
  assert.deepEqual(p.item(4).doneWhen || [], [], "not on the Inbox item");
});

// The spec-aware planner (docs/specs/spec-aware-planner.md, "Shows in", story #326): the sweep's Path is plan --path's
// text, and its --json Path part carries the clashes and the merged ids.
const { specProject } = require("../helpers/planner-specs");

test("sweep (#326): the Path text has Merged, not moved and Clashes as plan --path; --json path has clashes and merged", { timeout: 120000 }, (t) => {
  const p = specProject(t);
  const before = p.snapshot();
  const shown = p.ok("sweep");
  const plan = p.ok("plan", "--path").trim();
  assert.ok(shown.includes(plan), `the Path section is plan --path's:\n${shown}`);
  assert.doesNotMatch(shown, /^Merged, not moved$/m); // #438 Fix 7: the merged fact closes #223 itself, so none is merged and not moved
  assert.match(shown, /^Clashes$/m);
  const json = JSON.parse(p.ok("sweep", "--json"));
  assert.deepEqual(json.path.merged, []);
  const format = json.path.clashes.find((clash) => clash.a === 300 && clash.b === 313);
  assert.equal(format?.format, 4, JSON.stringify(json.path.clashes));
  const files = json.path.clashes.find((clash) => clash.a === 227 && clash.b === 313);
  assert.deepEqual(files?.files, ["rules/stories.md"]);
  assert.equal(p.snapshot(), before, "the sweep never writes");
});
