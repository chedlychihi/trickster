// Story #228 (Ship gates; owner's Q&A 28-11): the audit runs before the lanes and the first red lane stops the rest
// (the fallback lane, the full suite, last); ship heals PR body placeholders instead of stopping; a card-reviewer's
// APPROVED ships the builder's hand-off branch through the ship queue without the orchestrator. Two ships at once:
// test/ship/phase5b-ship.test.js. New file: ship-merge.test.js (the merge gate's audit) is at its size limit.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { gating, laneOf } = require("../helpers/merge-gate");
const { until, log, read, put } = require("../helpers/ship");
const { templateSet, gitIn } = require("../helpers/project");
const { approving } = require("../helpers/review-hook");

const SLEEP = "setTimeout(() => {}, 500);\n"; // a literal delay: test-quality finding literal-delay
const templates = templateSet(); // the draft case takes its copy from one build (#711)
test.after(() => { try { templates.check(); } finally { templates.dispose(); } });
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

// approving(): test/helpers/review-hook.js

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

test("auto-ship: an APPROVED story with no hand-off is not shipped; its log tells to ship it by hand", { timeout: 120000 }, (t) => {
  const p = approving(t, { handoff: false });
  assert.equal(p.approve().status, 0);
  const entry = p.item().log.find((one) => /auto-ship/i.test(one.text));
  assert.ok(entry, JSON.stringify(p.item().log));
  assert.match(entry.text, /hand-off/i);
  assert.match(entry.text, /trickster ship --title "[^"]+" --body "[^"]+" --story 1\)/); // #426: the command ship accepts
  assert.equal(p.calls().length, 0, "no gh call: nothing shipped");
});

test("auto-ship: a story whose PR is already linked is shipped again: linked is not done (#1256 value 1)", (t) => {
  const p = approving(t);
  const linked = p.story(["fact", "1", "pr", "--force", "test setup: no tool wrote it", "--by", "ship", "--data", JSON.stringify({ pr: 7, branch: "feature/x" })]);
  assert.equal(linked.status, 0, linked.stderr);
  p.env.TRICKSTER_AUTO_SHIP_EXEC = path.join(p.dir, "no such node", "node.exe"); // reaching the spawn is the proof
  assert.equal(p.approve().status, 0);
  assert.match(p.notes().join("\n"), /could not start/i);
});

test("auto-ship: a live ship of the branch in the queue (a resumed reviewer) starts no second ship", (t) => {
  const p = approving(t);
  put(p.trust, "ship-queue.json", JSON.stringify({ items: [{ id: "live", pid: process.pid, branch: "feature/x", at: new Date().toISOString() }] }));
  assert.equal(p.approve().status, 0);
  assert.match(p.notes().join("\n"), /already running/i);
  assert.deepEqual(read(path.join(p.trust, "ship-queue.json")).items.map((item) => item.id), ["live"], "no ship joined the queue");
  assert.equal(fs.existsSync(path.join(p.state, "auto-ship-1.log")), false, "no ship started");
});

test("auto-ship: a ship that cannot start is logged as not started (ship it by hand) and holds no queue place", { timeout: 120000 }, (t) => {
  const p = approving(t);
  p.env.TRICKSTER_AUTO_SHIP_EXEC = path.join(p.dir, "no such node", "node.exe"); // the spawn fails: no executable there
  assert.equal(p.approve().status, 0);
  p.watch();
  const notes = p.notes().join("\n");
  assert.match(notes, /could not start/i); assert.match(notes, /by hand/i);
  const body = read(path.join(p.state, "handoffs", "1.json")).prBody;
  assert.ok(/trickster ship --title "[^"]+" --body "[^"]+" --story 1\)/.test(notes) && notes.includes(`--body "${body}"`), notes);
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
  // the reviewer's next end asks again (a second reviewer start at this head is refused, #1256 value 6)
  assert.equal(p.hook({ hook_event_name: "SubagentStop", agent_type: "trickster:card-reviewer", agent_id: "r1", last_assistant_message: `APPROVED: spec and quality\nProcesses left: none\nverdict: APPROVED sha=${gitIn(p.wt, "rev-parse", "HEAD").trim()}` }).status, 0);
  p.watch();
  const notes = p.notes();
  assert.equal(notes.filter((text) => /started/i.test(text)).length, 1, notes.join("\n"));
  assert.match(notes.at(-1), /already running/i);
  // the one ship runs to its end before cleanup removes the project
  await until(() => p.watch() && fs.existsSync(path.join(p.state, "runs.jsonl")) && log(p).some((row) => row.kind === "ship"));
});

test("auto-ship: a built story with an open draft PR is shipped, not skipped (#956)", (t) => {
  const p = approving(t, { template: templates });
  fs.writeFileSync(p.env.FAKE_GH_FILE, JSON.stringify([{ number: 1, state: "OPEN", isDraft: true, headRefName: "feature/x", isCrossRepository: false }]));
  p.env.TRICKSTER_AUTO_SHIP_EXEC = path.join(p.dir, "no such node", "node.exe"); // reaching the spawn is the proof
  assert.equal(p.approve().status, 0);
  assert.match(p.notes().join("\n"), /could not start/i);
});

// ---------- #375 (docs/specs/switch-part-a.md, Spec values 2 and 5): the heavy slot of a ship

/** a Light-mode project (one heavy slot) whose feature/x is story #3, a ship blocker moved to the top of the one list: rank 1 (#1191) */
function lightShip(t) {
  const p = gating(t);
  p.git("config", "trickster.mode", "light");
  const story = (args) => { const done = p.run("story", args, { cwd: p.main }); assert.equal(done.status, 0, p.say(done)); };
  story(["add", "First", "--kind", "chore"]); story(["add", "Second", "--kind", "chore"]);
  story(["add", "Shipped", "--kind", "chore", "--branch", "feature/x", "--tag", "ship-blocker"]);
  story(["move", "3", "first"]);
  p.commit("A/input.txt", "two");
  return p;
}

test("ship --queue lists this clone's ship waiting for a heavy slot (branch, story, rank, since); gone once it shipped", { timeout: 180000 }, async (t) => {
  const p = lightShip(t);
  const held = await require("../../scripts/lib/heavy-slot").acquireHeavy({ mode: "Light", job: "codex run", story: 9, root: p.main, onWait: () => {} }); // this session's own job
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

// #671 (docs/specs/merge-base-holes.md): --base never narrows the secret scan below the configured base
test("ship --base <parent>: a secret in the parent branch's commit stops the ship, nothing pushed", { timeout: 180000 }, (t) => {
  const p = gating(t);
  p.commit("A/secret.txt", `token = "${"ghp_" + "a".repeat(30)}"\n`, "parent work");
  p.git("push", "-q", "origin", "feature/x:parent");
  p.commit("A/input.txt", "two");
  const run = p.run("ship", [...p.args, "--base", "parent"]);
  assert.notEqual(run.status, 0, p.say(run));
  assert.match(p.say(run), /A\/secret\.txt/);
  assert.equal(onRemote(p, "feature/x"), false, "nothing pushed");
  assert.equal(created(p).length, 0);
});
