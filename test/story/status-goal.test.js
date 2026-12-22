// #698 part 3 (docs/specs/status-and-tracks-parts.md values 27-28; rows 39-43 of status-and-tracks-tests.md): the current
// goal's steps stored in <state>/plan.json `goal`, their verbs and their table. A temp project (spaces, non-ASCII letters).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { simplify, story, CLI } = require("../helpers/simplify");
const { statusModel } = require("../../scripts/story/status");

const AT = new Date().toISOString();
const batchOf = (name, ids) => ({ name, goal: "The goal", ids, at: AT });
const merged = (id) => story(id, { doneAt: AT, resolution: { kind: "done", merged: true, pr: 900 + id, by: "merge", at: AT } });
const shipped = (id) => story(id, { link: { pr: 100 + id, branch: `feature/s${id}` } });
const stored = (text, fields = {}) => ({ n: 1, text, story: null, pr: null, state: "", done: false, ...fields });

/** `items` in the open batch B; `prs`: the view's PRs besides the stories' own */
function project(t, items = [story(1), story(2)], prs = {}) {
  const p = simplify(t);
  p.seed(items, { batch: batchOf("B", items.map((one) => one.id)) });
  p.view({ prs: { ...Object.fromEntries(items.filter((one) => one.link).map((one) => [one.link.pr, { state: "OPEN", branch: one.link.branch }])), ...prs } });
  p.planFile = path.join(p.state, "plan.json");
  p.bytes = () => (fs.existsSync(p.planFile) ? fs.readFileSync(p.planFile, "utf8") : null);
  p.plan = () => JSON.parse(p.bytes() ?? "{}");
  p.step = (...args) => p.ok("status", "step", ...args);
  p.goal = () => JSON.parse(p.ok("status", "--json")).goal;
  p.texts = () => p.goal().steps.map((one) => one.text);
  /** the number of a step by its text, so no test depends on how numbers move */
  p.n = (text) => String(p.goal().steps.find((one) => one.text === text)?.n);
  p.table = () => p.ok("status", "--no-file").replace(/\r/g, "").split(/^(?=## )/m).find((part) => part.startsWith("## B:")) || "";
  /** exit 1, a message of the verb's own, plan.json and the list byte for byte the same */
  p.denied = (args, pattern = /\S/) => {
    const before = p.bytes();
    p.refuses(["status", "step", ...args], pattern);
    assert.equal(p.bytes(), before, `${args.join(" ").slice(0, 60)} wrote plan.json`);
  };
  return p;
}

test("step add stores the steps and the table shows them, in order, above the computed ones; step clear leaves those", { timeout: 120000 }, (t) => {
  const p = project(t);
  fs.writeFileSync(p.planFile, JSON.stringify({ version: 1, tracks: [{ id: "a", name: "a", direction: "d", stories: [1, 2], retiredAt: null }], needs: [] }));
  const computed = p.texts(); // the tracks' rows, under the typed steps (#981)
  assert.deepEqual(p.goal().steps.map((one) => one.story), [1, 2]);
  const list = fs.readFileSync(p.listFile, "utf8");
  assert.equal(p.step("add", "Build it").trim().split("\n").length, 1);
  p.step("add", "Ship it");
  p.step("add", "Review it", "--before", p.n("Ship it"));
  assert.deepEqual(p.texts(), ["Build it", "Review it", "Ship it", ...computed]);
  assert.deepEqual([p.plan().goal.batch, p.plan().goal.steps.length], ["B", 3]);
  assert.match(p.table(), /^## B: 5 steps left\nStep \| State\n--- \| ---\nBuild it \| not started\nReview it \| not started\nShip it \| not started\n/m);
  assert.equal(fs.readFileSync(p.listFile, "utf8"), list, "a step write wrote the list");
  p.step("clear");
  assert.deepEqual(p.goal().steps.map((one) => one.story), [1, 2]);
});

test("a step tied to a story follows its state and counts done at merged", { timeout: 120000 }, (t) => {
  const p = project(t, [shipped(1), merged(2)]);
  p.step("add", "Part A", "--story", "1");
  p.step("add", "Part B", "--story", "2");
  const goal = p.goal();
  assert.deepEqual(goal.steps.map((one) => [one.text, one.story, one.state.text, one.done]), [["Part A", 1, "shipped, PR #101 open", false], ["Part B", 2, "merged", true]]);
  assert.equal(goal.left, 1);
  assert.match(p.table(), /^## B: 1 steps left$/m);
});

test("a step tied to a PR says open, merged, closed or not in the view", { timeout: 120000 }, (t) => {
  const p = project(t, [story(1)], { 7: { state: "OPEN", branch: "x" }, 8: { state: "MERGED", branch: "y" }, 10: { state: "CLOSED", branch: "z" } });
  for (const pr of ["7", "8", "9", "10"]) p.step("add", `Pull ${pr}`, "--pr", pr);
  const goal = p.goal();
  assert.deepEqual(goal.steps.map((one) => [one.pr, one.state.text, one.done]), [[7, "PR #7 open", false], [8, "merged", true], [9, "PR #9 not in the view", false], [10, "closed", false]]);
  assert.equal(goal.left, 3);
});

test("a typed state prints as typed and a step's text and state print cleaned; step done and step drop", { timeout: 120000 }, (t) => {
  const p = project(t);
  p.step("add", `Pick a|b${String.fromCharCode(0x202e)} way`);
  p.step("add", "Other");
  p.step("state", p.n("Pick a/b way"), "waiting [on] <check>");
  assert.match(p.table(), /^Pick a\/b way \| waiting \/on\/ \/check\/$/m);
  p.step("done", p.n("Pick a/b way"));
  assert.deepEqual(p.goal().steps.map((one) => [one.state.text, one.done]), [["done", true], ["not started", false]]);
  assert.match(p.table(), /^## B: 1 steps left$/m);
  p.step("drop", p.n("Other"));
  assert.deepEqual(p.texts(), ["Pick a/b way"]);
});

test("the state of a stored step is the first that holds: typed done, its story, its PR, the typed state, not started", { timeout: 60000 }, () => {
  const items = [story(1, { stage: "merge", link: { pr: 101, branch: "feature/a" } }), story(2, { stage: "done", resolution: { kind: "wont-do" } })];
  const steps = [stored("a", { story: 1, done: true }), stored("b", { story: 1, state: "typed" }), stored("c", { story: 2 }),
    stored("d", { pr: 7, state: "typed" }), stored("e", { state: "typed" }), stored("f")].map((one, at) => ({ ...one, n: at + 1 }));
  const model = statusModel({ list: { items, next: 9, batch: batchOf("B", [1, 2]) }, view: { at: AT, prs: { 7: { state: "OPEN" } } }, plan: { tracks: [], needs: [], goal: { batch: "B", steps } } });
  assert.deepEqual(model.goal.steps.map((one) => [one.state.text, one.done]), [["done", true], ["shipped, PR #101 open", false], ["ended: wont-do", true], ["PR #7 open", false], ["typed", false], ["not started", false]]);
  assert.equal(model.goal.left, 4);
});

test("a refused step write exits 1 and leaves plan.json and the list as they were", { timeout: 120000 }, (t) => {
  const p = project(t, [shipped(1)]);
  p.denied(["add", "x".repeat(101)]);
  p.step("add", "x".repeat(100)); // at the limit: accepted
  p.step("add", "Tied", "--story", "1");
  const free = p.n("x".repeat(100));
  const tied = p.n("Tied");
  p.denied(["state", tied, "typed"], new RegExp(`step ${tied} follows [^\\n]*\\(#1\\)`));
  p.denied(["state", free, "y".repeat(41)]);
  p.step("state", free, "y".repeat(40));
  for (const verb of [["state", "99", "x"], ["done", "99"], ["drop", "99"]]) p.denied(verb);
  for (let at = 3; at <= 12; at++) p.step("add", `Step ${at}`);
  p.denied(["add", "one too many"]);
});

test("step add works with no open batch", { timeout: 120000 }, (t) => {
  const p = project(t);
  p.seed([story(1)]);
  p.step("add", "Build it");
  assert.deepEqual(p.texts(), ["Build it"]);
});

test("typed steps are kept and printed through a batch change and a later plan write", { timeout: 120000 }, (t) => {
  const p = project(t);
  p.step("add", "Old step");
  p.ok("batch", "add", "1", "--why", "owner");
  p.ok("status", "need", "add", "A note");
  assert.equal(p.texts()[0], "Old step");
  assert.match(p.bytes(), /Old step/);
});

test("step done and step drop of one step at the same moment leave it gone, the others kept and the file whole", { timeout: 120000 }, async (t) => {
  const p = project(t);
  for (const text of ["one", "two", "three"]) p.step("add", text);
  assert.deepEqual(p.texts(), ["one", "two", "three"]);
  const two = p.n("two");
  const children = [];
  t.after(() => children.forEach((child) => child.kill()));
  const [done, dropped] = await Promise.all(["done", "drop"].map((verb) => new Promise((resolve) => {
    const child = spawn(process.execPath, [CLI, "story", "status", "step", verb, two], { cwd: p.wt, windowsHide: true, env: { ...process.env, ...p.env } });
    children.push(child);
    let said = "";
    for (const stream of [child.stdout, child.stderr]) stream.on("data", (data) => { said += data; });
    child.on("close", (status) => resolve({ status, said }));
  })));
  // drop always succeeds: it runs after `done`, or first and `done` then finds no such step (or the one that took its number)
  assert.equal(dropped.status, 0, dropped.said);
  assert.ok([0, 1].includes(done.status), done.said);
  const left = p.plan().goal.steps.map((one) => one.text);
  assert.ok(!left.includes("two") && left.includes("one") && left.includes("three"), `left: ${left}`);
});

const numbers = (p) => p.plan().goal.steps.map((one) => one.n);

test("a step's number is never reused: not after drop, clear or a new batch", { timeout: 120000 }, (t) => {
  const p = project(t);
  p.step("add", "one");
  p.step("add", "two");
  p.step("drop", "2");
  p.step("add", "three");
  assert.deepEqual(numbers(p), [1, 3]);
  p.step("clear");
  p.step("add", "four");
  assert.deepEqual(numbers(p), [4]);
  p.ok("batch", "add", "1", "--why", "owner");
  p.step("add", "five");
  assert.deepEqual(numbers(p), [4, 5]); // typed steps stay through a batch change (#981 value 8)
});

test("two step adds at the same moment lose neither and give two numbers", { timeout: 120000 }, async (t) => {
  const p = project(t);
  const children = [];
  t.after(() => children.forEach((child) => child.kill()));
  const ends = await Promise.all(["left", "right"].map((text) => new Promise((resolve) => {
    const child = spawn(process.execPath, [CLI, "story", "status", "step", "add", text], { cwd: p.wt, windowsHide: true, env: { ...process.env, ...p.env } });
    children.push(child);
    child.on("close", resolve);
  })));
  assert.deepEqual(ends, [0, 0]);
  assert.deepEqual(p.texts().sort(), ["left", "right"]);
  assert.deepEqual(numbers(p).sort(), [1, 2]);
});
