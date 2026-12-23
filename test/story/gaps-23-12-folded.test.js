// Workflow gaps run 23-12 (#1189), Spec value 1 (docs/specs/workflow-gaps-run-23-12.md): a story folded into another
// stays a step `from #<id>: <title>` there; the target's merge reopens what was not built. Real CLI in a temp project.
const test = require("node:test");
const assert = require("node:assert/strict");
const { inbox, idea, story } = require("../helpers/inbox-work");
const { pile, open } = require("../helpers/triage-pass");
const { applyDuplicates } = require("../../scripts/story/related");

const AT = "2026-10-01T09:00:00.000Z";
const target = (fields = {}) => story(1, { title: "Board é", link: { pr: 9, branch: "feature/board" }, ...fields });
const wish = (id, fields = {}) => story(id, { title: `Wish ${id} é`, ...fields });
const tasks = (n) => Array.from({ length: n }, (_, at) => ({ id: at + 1, type: "task", text: `Task ${at + 1}`, serves: 1, done: false, at: AT, addedAt: AT }));
const ok = (p, ...args) => { const done = p.cli(args); assert.equal(done.status, 0, `${args.join(" ")}: ${done.stdout}${done.stderr}`); return done; };
const folded = (p, id = 1) => p.item(id).steps.filter((step) => step.from !== undefined).map((step) => [step.from, step.text, step.done]);
const merged = (p) => p.record(1, "merged", { pr: 9 });

test("folded: moved, duplicate, story merge and an Inbox duplicate each add one open step naming the wish", { timeout: 240000 }, (t) => {
  const p = inbox(t, [target(), wish(2), wish(3), wish(4), idea(5, { title: "Wish 5 é" })]);
  ok(p, "resolve", "2", "moved", "--to", "1");
  ok(p, "resolve", "3", "duplicate", "--to", "1");
  ok(p, "merge", "4", "1");
  ok(p, "triage", "5", "duplicate", "1");
  assert.deepEqual(folded(p), [2, 3, 4, 5].map((id) => [id, `from #${id}: Wish ${id} é`, false]));
});

test("folded: the sweep's step exit marks its own step instead of adding a second", { timeout: 240000 }, (t) => {
  const p = pile(t, [open(1, { title: "Board é" }), open(2, { title: "Wish 2 é" })]);
  p.pack();
  const lines = [{ id: 2, exit: "step", story: 1 }];
  const checked = p.check(lines);
  assert.equal(checked.status, 0, `${checked.stdout}${checked.stderr}`);
  const done = p.apply(lines);
  assert.equal(done.status, 0, `${done.stdout}${done.stderr}`);
  assert.equal(p.item(2).resolution?.kind, "moved", `the exit was applied:\n${done.stdout}`);
  assert.deepEqual(p.item(1).steps.map((step) => step.from), [2]);
});

test("folded: no step for a built story, a done target or a duplicate found by its words", { timeout: 240000 }, (t) => {
  const built = { resolution: { kind: "done", merged: true, pr: 7, by: "merge", at: AT }, doneAt: AT, link: { pr: 7, branch: "fix/seven" } };
  const p = inbox(t, [target(), wish(2, built), wish(3), wish(4, { resolution: { kind: "done", by: "you", at: AT }, doneAt: AT }), wish(5)]);
  ok(p, "merge", "2", "1");
  ok(p, "resolve", "3", "duplicate", "--to", "4");
  applyDuplicates(p.store(), p.item(1), [{ id: 5, duplicate: true }], () => {});
  assert.equal(p.item(5).resolution?.kind, "duplicate");
  assert.deepEqual([folded(p, 1), folded(p, 4)], [[], []]);
});

test("folded: the target's merge reopens the story of each step still open, and says the PR", { timeout: 240000 }, (t) => {
  const p = inbox(t, [target(), wish(2), wish(3), idea(4, { title: "Wish 4 é" })]);
  ok(p, "resolve", "2", "moved", "--to", "1");
  ok(p, "triage", "4", "duplicate", "1");
  ok(p, "merge", "3", "1");
  merged(p);
  assert.equal(p.item(1).resolution?.kind, "done", "the target closes as today");
  for (const id of [2, 4]) {
    assert.equal(p.item(id).resolution, undefined, `#${id} is open again`);
    assert.notEqual(p.stage(id), "done", `#${id}`);
    assert.ok(p.item(id).log.some((entry) => entry.text.includes("not built in PR 9")), `#${id} says why: ${JSON.stringify(p.item(id).log)}`);
  }
  const home = p.item(1).log.find((entry) => entry.type === "proposal");
  assert.match(home?.text || "", /from #3: Wish 3 é/, "a merged-away story is asked for in today's question");
});

test("folded: a wish reopened by hand and merged by its own PR stays done at the target's merge", { timeout: 120000 }, (t) => {
  const step = { id: 1, type: "task", text: "from #2: Wish 2 é", from: 2, done: false, at: AT, addedAt: AT };
  const built = { resolution: { kind: "done", merged: true, pr: 7, by: "merge", at: AT }, doneAt: AT, stage: "done", link: { pr: 7, branch: "fix/seven" } };
  const p = inbox(t, [target({ steps: [step] }), wish(2, built)]);
  merged(p);
  assert.equal(p.item(2).resolution?.pr, 7, JSON.stringify(p.item(2)));
  assert.equal(p.stage(2), "done");
});

test("folded: a ticked or a dropped wish stays closed after the merge; a drop needs its reason", { timeout: 240000 }, (t) => {
  const p = inbox(t, [target(), wish(2), wish(3)]);
  ok(p, "resolve", "2", "moved", "--to", "1");
  ok(p, "resolve", "3", "moved", "--to", "1");
  assert.equal(folded(p).length, 2);
  const [ticked, dropped] = p.item(1).steps.map((step) => step.id);
  ok(p, "tick", "1", String(ticked));
  assert.notEqual(p.cli(["resolve", `1.${dropped}`, "wont-do"]).status, 0, "no reason");
  ok(p, "resolve", `1.${dropped}`, "wont-do", "--reason", "the board shows it already é");
  merged(p);
  assert.deepEqual([p.item(2).resolution?.kind, p.item(3).resolution?.kind], ["moved", "moved"]);
});

test("folded: a subagent neither ticks nor drops a folded wish, even on its own story", { timeout: 240000 }, (t) => {
  const p = inbox(t, [target({ agent: "builder" }), wish(2)]);
  ok(p, "resolve", "2", "moved", "--to", "1");
  assert.equal(folded(p).length, 1);
  const [step] = p.item(1).steps.map((one) => one.id);
  const agent = { TRICKSTER_AGENT: "builder" };
  const tick = p.cli(["tick", "1", String(step)], agent);
  assert.notEqual(tick.status, 0, tick.stdout);
  p.cli(["resolve", `1.${step}`, "wont-do", "--reason", "not needed"], agent);
  p.cli(["resolve", `1.${step}`, "done", "--no-pr", "--reason", "built"], agent);
  assert.deepEqual([p.item(1).steps[0].done, p.item(1).steps[0].resolution], [false, undefined]);
});

test("folded: the wish is kept at 10 open steps with no Done-when line, and counts in no limit", { timeout: 240000 }, (t) => {
  const p = inbox(t, [target({ steps: tasks(10), nextStep: 11, doneWhen: [] }), wish(2), story(3, { steps: tasks(9), nextStep: 10 }), wish(4)]);
  ok(p, "resolve", "2", "moved", "--to", "1");
  assert.deepEqual(folded(p).map(([from]) => from), [2]);
  ok(p, "resolve", "4", "moved", "--to", "3");
  assert.equal(folded(p, 3).length, 1);
  ok(p, "step", "add", "3", "task", "The tenth é", "--serves", "1");
});

test("folded: a story folded before this version stays closed when its target merges", { timeout: 240000 }, (t) => {
  const p = inbox(t, [target(), wish(2, { resolution: { kind: "moved", to: 1, by: "you", at: AT }, doneAt: AT })]);
  merged(p);
  assert.deepEqual([p.item(2).resolution?.kind, p.item(1).steps], ["moved", []]);
});

test("folded: direct accept --story marks the transferred step and reopens its idea at merge", { timeout: 120000 }, (t) => {
  const p = inbox(t, [target(), idea(2, { details: "The wish itself\n\nWhy: keep the reason here" })]);
  ok(p, "triage", "2", "accept", "--story", "1");
  assert.deepEqual(p.item(1).steps.map(({ from, text }) => [from, text]), [[2, "The wish itself"]]);
  merged(p);
  assert.equal(p.item(2).resolution, undefined);
});

test("folded: closure and step commit in one list write, and replay recovers an interrupted commit", { timeout: 120000 }, (t) => {
  const fs = require("node:fs");
  const { resolve } = require("../../scripts/story/resolve");
  const p = inbox(t, [target(), wish(2), wish(3)]), store = p.store();
  const rename = fs.renameSync, saved = fs.realpathSync.native(p.file);
  let writes = 0, crash = false;
  fs.renameSync = (from, to) => {
    if (fs.existsSync(to) && fs.realpathSync.native(to) === saved) {
      writes++;
      if (crash) throw new Error("interrupted list commit");
      const list = JSON.parse(fs.readFileSync(from, "utf8"));
      assert.equal(list.items.find((one) => one.id === 2).resolution?.kind, "moved");
      assert.equal(list.items.find((one) => one.id === 1).steps[0]?.from, 2);
    }
    return rename(from, to);
  };
  try {
    assert.equal(store.change((list) => resolve(list, 2, "moved", { to: 1 }, { now: store.now() })).error, undefined);
    assert.equal(writes, 1);
    const before = p.raw();
    crash = true;
    assert.throws(() => store.change((list) => resolve(list, 3, "moved", { to: 1 }, { now: store.now() })), /interrupted list commit/);
    assert.equal(p.raw(), before);
  } finally { fs.renameSync = rename; }
  assert.equal(store.reconcile().error, undefined);
  assert.deepEqual(folded(p).map(([from]) => from), [2, 3]);
  assert.equal(p.item(3).resolution?.kind, "moved");
  store.reconcile();
  assert.equal(folded(p).length, 2, "replayed once");
});

test("folded: simultaneous folds of the same story make one step", { timeout: 120000 }, async (t) => {
  const { spawn } = require("node:child_process");
  const { CLI } = require("../helpers/inbox-work");
  const p = inbox(t, [target(), wish(2)]);
  const run = () => new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [CLI, "story", "resolve", "2", "moved", "--to", "1"], { cwd: p.wt, env: p.env, windowsHide: true });
    t.after(() => { if (child.exitCode === null) child.kill(); });
    let output = "";
    child.stdout.on("data", (part) => { output += part; });
    child.stderr.on("data", (part) => { output += part; });
    child.on("error", reject);
    child.on("close", (code) => resolve({ code, output }));
  });
  for (const result of await Promise.all([run(), run()])) assert.equal(result.code, 0, result.output);
  assert.deepEqual(folded(p).map(([from]) => from), [2]);
});

test("folded: merge reconciliation reads late ticks and late folds from the current list", { timeout: 120000 }, (t) => {
  const p = inbox(t, [target(), wish(2), wish(3)]), store = p.store();
  ok(p, "resolve", "2", "moved", "--to", "1");
  assert.equal(store.record({ story: "1", kind: "merged", by: "hook", via: "tool", data: { pr: 9 } }, { reconcile: false }).error, undefined);
  ok(p, "tick", "1", String(p.item(1).steps[0].id));
  // A stale caller's snapshot cannot hide a wish added while it waited to reconcile.
  const fs = require("node:fs"), list = p.saved();
  list.items.find((one) => one.id === 1).steps.push({ id: 2, type: "task", text: "from #3: late wish", from: 3, done: false, at: AT, addedAt: AT });
  list.items.find((one) => one.id === 3).resolution = { kind: "moved", to: 1, by: "you", at: AT };
  fs.writeFileSync(p.file, JSON.stringify(list));
  store.reconcile();
  assert.equal(p.item(2).resolution?.kind, "moved");
  assert.equal(p.item(3).resolution, undefined);
});

test("folded: a resumed caller cannot tick or resolve a folded step without its environment", { timeout: 120000 }, (t) => {
  const { logCall } = require("../../scripts/story/call-log");
  const p = inbox(t, [target({ agent: "builder" }), wish(2)]);
  ok(p, "resolve", "2", "moved", "--to", "1");
  const step = p.item(1).steps[0]?.id || 1;
  logCall(p.state, { agent: "builder", cwd: p.wt, cmd: ["story set 1 --title resumed"] });
  assert.notEqual(p.cli(["tick", "1", String(step)]).status, 0);
  assert.notEqual(p.cli(["resolve", `1.${step}`, "done", "--no-pr", "--reason", "built"]).status, 0);
  assert.equal(p.item(1).steps[0]?.done, false);
});

test("folded: invariant and part limits exclude folded steps, including when unticked", { timeout: 120000 }, (t) => {
  const { checkInvariants } = require("../../scripts/story/check-invariants");
  const p = inbox(t, [target({ steps: tasks(10), nextStep: 11 }), wish(2)]);
  ok(p, "resolve", "2", "moved", "--to", "1");
  const item = p.store().read().items.find((one) => one.id === 1);
  assert.deepEqual(checkInvariants({ items: [item] }).filter((one) => one.invariant === 4), []);
  const step = item.steps.at(-1).id;
  ok(p, "tick", "1", String(step));
  ok(p, "untick", "1", String(step));
});
