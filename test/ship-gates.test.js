// Story #228 (Ship gates; owner's Q&A 28-11): the audit runs before the lanes and the first red lane stops the rest
// (the fallback lane, the full suite, last); ship heals PR body placeholders instead of stopping; a card-reviewer's
// APPROVED ships the builder's hand-off branch through the ship queue without the orchestrator. Two ships at once:
// test/phase5b-ship.test.js. New file: ship-merge.test.js (the merge gate's audit) is at its size limit.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT } = require("./helpers/project");
const { gating, laneOf } = require("./helpers/merge-gate");
const { shipping, until, log, read, put } = require("./helpers/ship");

const SLEEP = "setTimeout(() => {}, 500);\n"; // a literal delay: test-quality finding literal-delay
const SPEC = "<!-- template: spec -->\n## Status\nx\n"; // a spec missing its template's sections: a doc-templates finding
const onRemote = (p, branch) => spawnSync("git", ["--git-dir", p.remote, "rev-parse", "--verify", "--quiet", `refs/heads/${branch}`], { windowsHide: true }).status === 0;
const created = (p) => p.calls().filter((args) => args[0] === "pr" && args[1] === "create");
/** a commit the base has too (feature/x and main alike), pushed: the base's own state */
const seedBase = (p, file, text) => { p.commit(file, text, `base: ${file}`); p.git("merge", "-q", "--ff-only", "feature/x"); p.git("push", "-q", "origin", "main"); };

// ---------- part 1: audit first, fail fast

test("audit first: a new audit finding in a changed file stops the ship before any lane runs; nothing is pushed", (t) => {
  const p = gating(t);
  p.commit("test/slow.test.js", SLEEP);
  const run = p.run("ship", p.args);
  assert.equal(run.status, 4, p.say(run));
  assert.match(p.say(run), /test\/slow\.test\.js:literal-delay/);
  assert.deepEqual(p.ran(), [], "no lane ran");
  assert.equal(onRemote(p, "feature/x"), false, "nothing pushed");
  assert.equal(created(p).length, 0);
});

test("audit first (guard): a finding only in a file the branch leaves untouched does not stop the ship", (t) => {
  const p = gating(t);
  seedBase(p, "docs/specs/untouched.md", SPEC);
  p.commit("A/input.txt", "two");
  const run = p.run("ship", p.args);
  assert.equal(run.status, 0, p.say(run));
  assert.equal(created(p).length, 1);
});

test("fail fast: a red docs lane stops the ship before the fallback lane runs", (t) => {
  const p = gating(t);
  p.commit("docs/guide.md", "# Guide\nBROKEN\n"); p.commit("B/input.txt", "two");
  const run = p.run("ship", p.args);
  assert.equal(run.status, 4, p.say(run));
  assert.deepEqual(p.ran(), ["docs"], "the fallback lane B never ran");
  assert.equal(created(p).length, 0);
});

test("fail fast: the fallback lane (the full suite) runs after the other lanes, even when the config lists it first", (t) => {
  const p = gating(t, { lanes: [laneOf("B", "B", ["B/**"]), laneOf("docs", "docs", ["docs/**", "*.md"]), laneOf("A", "A", ["A/**"])] });
  p.commit("docs/guide.md", "# Guide\nfine\n"); p.commit("B/input.txt", "two");
  const run = p.run("ship", p.args);
  assert.equal(run.status, 0, p.say(run));
  assert.deepEqual(p.ran(), ["docs", "B"]);
});

// ---------- part 2: self-heal

test("self-heal: a template placeholder left in the PR body is dropped (an emptied section reads None.) and the ship goes on", (t) => {
  const p = gating(t);
  p.commit(".github/pull_request_template.md", "## Changes\nDescribe here\n\n## Tests\nDescribe tests\n");
  fs.writeFileSync(p.body, "## Changes\nAdded the requested behavior.\n\n## Tests\nDescribe tests\n");
  const run = p.run("ship", p.args);
  assert.equal(run.status, 0, p.say(run));
  const body = read(p.file)[0].body.replace(/\r\n/g, "\n");
  assert.doesNotMatch(body, /Describe tests/);
  assert.match(body, /## Changes\nAdded the requested behavior\./);
  assert.match(body, /## Tests\n+None\.\n?$/);
});

// ---------- part 3: auto-ship of an APPROVED branch

/** the shipping project with story #1 (a chore) whose builder handed off feature/x; `hook` runs agents-status as Claude Code does */
function approving(t, { handoff = true } = {}) {
  const p = shipping(t);
  p.commit("A/input.txt", "two");
  const story = (args) => p.run("story", args, { cwd: p.main });
  assert.equal(story(["add", "A change", "--kind", "chore"]).status, 0);
  if (handoff) {
    const saved = story(["handoff", "write", "1", "--status", "DONE", "--branch", "feature/x", "--worktree", p.wt, "--pr-body", p.body, "--tests", "1/1"]);
    assert.equal(saved.status, 0, saved.stderr);
  }
  p.hook = (input) => spawnSync(process.execPath, [path.join(ROOT, "scripts", "hooks", "agents-status.js")], {
    input: JSON.stringify({ cwd: p.main, ...input }), cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 60000,
    env: { ...p.env, CLAUDE_PROJECT_DIR: p.main } });
  p.approve = () => {
    assert.equal(p.hook({ hook_event_name: "PreToolUse", tool_name: "Agent", tool_input: { subagent_type: "trickster:card-reviewer",
      prompt: "Job card on story #1, branch feature/x. Read it with: trickster story card show 1" } }).status, 0);
    return p.hook({ hook_event_name: "SubagentStop", agent_type: "trickster:card-reviewer", agent_id: "r1", last_assistant_message: "APPROVED: spec and quality" });
  };
  p.item = () => read(path.join(p.state, "stories.json")).items.find((one) => one.id === 1);
  // the detached ship the hook starts: its pid from the ship queue, stopped in cleanup if a failure leaves it running
  const seen = new Set();
  p.watch = () => { const queue = path.join(p.trust, "ship-queue.json"); if (fs.existsSync(queue)) for (const item of read(queue).items) seen.add(item.pid); return true; };
  // the whole tree: a ship's lane workers and their children too (Windows: taskkill /T; POSIX: the detached ship's group)
  const stopTree = (pid) => { if (process.platform === "win32") spawnSync("taskkill", ["/T", "/F", "/PID", String(pid)], { windowsHide: true, timeout: 10000 }); else process.kill(-pid, "SIGKILL"); };
  t.after(() => { for (const pid of seen) { if (pid === process.pid) continue; try { stopTree(pid); } catch { /* already gone */ } } });
  p.story = story;
  p.notes = () => p.item().log.filter((one) => /^auto-ship/i.test(one.text)).map((one) => one.text);
  return p;
}

test("auto-ship: a card-reviewer's APPROVED ships the hand-off's branch with no orchestrator: PR opened, story linked to it", { timeout: 180000 }, async (t) => {
  const p = approving(t);
  const stop = p.approve();
  assert.equal(stop.status, 0, stop.stderr);
  await until(() => p.watch() && created(p).length > 0);
  assert.equal(created(p)[0][created(p)[0].indexOf("--head") + 1], "feature/x");
  await until(() => p.watch() && p.item().link?.pr === 1);
  await until(() => log(p).some((row) => row.kind === "ship" && row.status === "green"));
  assert.ok(onRemote(p, "feature/x"), "the branch was pushed");
});

test("auto-ship: an APPROVED story with no hand-off is not shipped; its log tells to ship it by hand", (t) => {
  const p = approving(t, { handoff: false });
  assert.equal(p.approve().status, 0);
  const entry = p.item().log.find((one) => /auto-ship/i.test(one.text));
  assert.ok(entry, JSON.stringify(p.item().log));
  assert.match(entry.text, /hand-off/i);
  assert.equal(p.calls().length, 0, "no gh call: nothing shipped");
});

test("auto-ship: a story whose PR is already linked (shipped by hand) is not shipped again", (t) => {
  const p = approving(t);
  const linked = p.story(["fact", "1", "pr", "--force", "test setup: no tool wrote it", "--by", "ship", "--data", JSON.stringify({ pr: 7, branch: "feature/x" })]);
  assert.equal(linked.status, 0, linked.stderr);
  assert.equal(p.approve().status, 0);
  assert.match(p.notes().join("\n"), /already linked/i);
  assert.equal(p.calls().length, 0, "no gh call: nothing shipped");
});

test("auto-ship: a live ship of the branch in the queue (a resumed reviewer) starts no second ship", (t) => {
  const p = approving(t);
  put(p.trust, "ship-queue.json", JSON.stringify({ items: [{ id: "live", pid: process.pid, branch: "feature/x", at: new Date().toISOString() }] }));
  assert.equal(p.approve().status, 0);
  assert.match(p.notes().join("\n"), /already running/i);
  assert.deepEqual(read(path.join(p.trust, "ship-queue.json")).items.map((item) => item.id), ["live"], "no ship joined the queue");
  assert.equal(fs.existsSync(path.join(p.state, "auto-ship-1.log")), false, "no ship started");
});

test("auto-ship: a ship that cannot start is logged as not started (ship it by hand) and holds no queue place", (t) => {
  const p = approving(t);
  p.env.TRICKSTER_AUTO_SHIP_EXEC = path.join(p.dir, "no such node", "node.exe"); // the spawn fails: no executable there
  assert.equal(p.approve().status, 0);
  p.watch();
  const notes = p.notes().join("\n");
  assert.match(notes, /could not start/i); assert.match(notes, /by hand/i);
  assert.doesNotMatch(notes, /\bstarted\b/i);
  const queue = path.join(p.trust, "ship-queue.json");
  assert.equal(fs.existsSync(queue) && read(queue).items.some((item) => item.branch === "feature/x"), false, "no reservation left");
});

test("auto-ship: two APPROVEDs in a row start one ship; the second sees the first before its ship has started", { timeout: 180000 }, async (t) => {
  const p = approving(t);
  assert.equal(p.approve().status, 0);
  // the hook itself holds the branch's place in the queue when it returns, before the ship's own start could
  const queue = path.join(p.trust, "ship-queue.json");
  assert.ok(fs.existsSync(queue) && read(queue).items.some((item) => item.branch === "feature/x"), "the first APPROVED reserved the branch");
  p.watch();
  assert.equal(p.approve().status, 0);
  p.watch();
  const notes = p.notes();
  assert.equal(notes.filter((text) => /started/i.test(text)).length, 1, notes.join("\n"));
  assert.match(notes.at(-1), /already running/i);
  // the one ship runs to its end before cleanup removes the project
  await until(() => p.watch() && fs.existsSync(path.join(p.state, "runs.jsonl")) && log(p).some((row) => row.kind === "ship"));
});

// ---------- #375 (docs/specs/switch-part-a.md, Spec values 2 and 5): the heavy slot of a ship

/** a Light-mode project (one heavy slot) whose feature/x is story #3, a ship blocker: first in the planner's rank */
function lightShip(t) {
  const p = gating(t);
  p.git("config", "trickster.mode", "light");
  const story = (args) => { const done = p.run("story", args, { cwd: p.main }); assert.equal(done.status, 0, p.say(done)); };
  story(["add", "First", "--kind", "chore"]); story(["add", "Second", "--kind", "chore"]);
  story(["add", "Shipped", "--kind", "chore", "--branch", "feature/x", "--tag", "ship-blocker"]);
  p.commit("A/input.txt", "two");
  return p;
}

test("ship --queue lists this clone's ship waiting for a heavy slot (branch, story, rank, since); gone once it shipped", { timeout: 180000 }, async (t) => {
  const p = lightShip(t);
  const held = await require("../scripts/lib/heavy-slot").acquireHeavy({ mode: "Light", job: "codex run", story: 9, onWait: () => {} });
  let released = false;
  const free = async () => { if (!released) { released = true; await held.release(); } };
  t.after(free);
  const ship = p.start("ship", [...p.args, "--story", "3"]);
  let queue;
  await until(() => { queue = p.run("ship", ["--queue"]); return queue.status !== 0 || queue.stdout.includes("feature/x"); });
  assert.equal(queue.status, 0, p.say(queue));
  const line = queue.stdout.split(/\r?\n/).find((one) => one.includes("feature/x"));
  assert.match(line, /feature\/x\D+3\D+1\D+\d/, `branch, story 3, rank 1, then since: ${line}`);
  assert.match(line, /\d\d:\d\d/, `the time it waits since: ${line}`);
  await free();
  const done = await ship.done;
  assert.equal(done.code, 0, done.output);
  const after = p.run("ship", ["--queue"]);
  assert.equal(after.status, 0, p.say(after));
  assert.doesNotMatch(after.stdout, /feature\/x/, "a shipped branch no longer waits");
});

test("Light mode (guard): the check a ship runs uses the ship's heavy slot and takes no second one: the ship finishes", { timeout: 180000 }, (t) => {
  const p = lightShip(t);
  const run = p.run("ship", [...p.args, "--story", "3"]);
  assert.equal(run.status, 0, p.say(run));
  assert.equal(created(p).length, 1);
});
