// Workflow gaps run 22-12, starts and stops (docs/specs/workflow-gaps-run-22-12.md, values 21, 24 and 25, story #1172): the
// running list's readers see no finished agent, a blocked hand-back counts for nothing, and a reviewer does not start on a
// head origin lacks. The entries themselves (value 21): test/story/gaps-run-22-12-loops.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { gitIn } = require("../helpers/project");
const { CARD, world, agentOf, running } = require("../helpers/facts-kept");
const { testsLine } = require("../helpers/tests-first-line");
const { gating } = require("../helpers/review-gate");
const { CLI } = require("../helpers/story-mgmt");

const T = { timeout: 180000 };
const SHIPPED = "DONE: shipped é\nNot run: none\nProcesses left: none";
const ok = (run) => { assert.equal(run.status, 0, run.stderr); return run; };

// ---------- value 24: the readers of the running list

test("value 24: after a late PostToolUse event the agents list is empty and the in-flight cap lets a builder start", T, (t) => {
  const p = world(t, { n: 2 });
  const file = path.join(p.main, "trickster.config.json");
  fs.writeFileSync(file, JSON.stringify({ ...JSON.parse(fs.readFileSync(file, "utf8")), stories: { caps: { inFlight: 1 } } }, null, 2));
  const agent = running(p, "pr-shipper", "ship-1");
  assert.equal(p.start("builder", CARD(2)).status, 2, "the running agent's story fills the cap");
  ok(agent.pre(SHIPPED));
  ok(agent.stop(""));
  ok(agent.post(SHIPPED));
  assert.equal(spawnSync(process.execPath, [CLI, "agents"], { cwd: p.main, env: { ...process.env, ...p.env }, encoding: "utf8", windowsHide: true, timeout: 60000 }).stdout.trim(), "Nothing runs.");
  ok(p.start("builder", CARD(2)));
});

test("value 24: a late PostToolUse event lists no agent that is on no story", T, (t) => {
  const p = world(t);
  const prompt = "Look up the reference é";
  ok(p.start("scout", prompt));
  const agent = agentOf(p, "scout", "scout-1");
  agent.brief(prompt);
  ok(agent.begin());
  ok(agent.pre(SHIPPED));
  ok(agent.stop(""));
  ok(agent.post(SHIPPED));
  assert.deepEqual(p.listed(), []);
});

// ---------- value 21: a blocked hand-back

/** A test-writer on story #1 and two reports with its fact line: `first` says failing=9, `second` failing=3 */
function writer(t) {
  const p = world(t, { kind: "feature" });
  require("../helpers/spec-ready").readySpec(p, 1);
  const agent = running(p, "test-writer", "tw-1");
  const line = testsLine(p);
  const report = (failing) => `DONE: tests failing é\nNot run: none\nProcesses left: none\n${line.replace("failing=3", `failing=${failing}`)}`;
  return { p, agent, first: report(9), second: report(3) };
}
const failing = (p) => p.factsOf("tests-written", 1).map((one) => String(one.data.failing));

test("value 21: a hand-back retried after a blocked one records the delivered report's fact at the stop", T, (t) => {
  const { p, agent, first, second } = writer(t);
  ok(agent.handBack("call-1", first, { blocked: true }));
  ok(agent.handBack("call-2", second));
  ok(agent.stop(""));
  assert.deepEqual(failing(p), ["3"]);
});

// guard: passes today; it fails when the kept report is used without reading the hand-back's result
test("value 21 (guard): a hand-back another hook blocked, then a stop: no fact of it", T, (t) => {
  const { p, agent, first } = writer(t);
  ok(agent.handBack("call-1", first, { blocked: true }));
  ok(agent.stop("PARTIAL: the hand-back was blocked é"));
  assert.deepEqual(failing(p), []);
});

// guard: passes today; it fails when the kept report beats a last message that has its own lines
test("value 21 (guard): a last message with its own fact line wins over the kept report", T, (t) => {
  const { p, agent, first, second } = writer(t);
  ok(agent.handBack("call-1", first));
  ok(agent.stop(second));
  assert.deepEqual(failing(p), ["3"]);
});

// ---------- value 25: a reviewer start on a head origin lacks

/** story #1 built on feature/x, never pushed; the base on origin says `prGate.ci: github` */
function built(t) {
  const p = gating(t);
  assert.equal(p.build().status, 0);
  p.baseGate();
  p.push = () => gitIn(p.wt, "push", "-q", "origin", "feature/x");
  return p;
}
function refused(p, role) {
  const run = p.start(role);
  assert.equal(run.status, 2, `${role}: ${run.stderr}`);
  assert.ok(run.stderr.includes(`#1: ${p.sha9()} of feature/x is not on origin: ship it first (trickster ship --story 1), then start the ${role}`), run.stderr);
}

test("value 25: a card- or security-reviewer start on a branch never pushed is refused naming the ship", T, (t) => {
  const p = built(t);
  refused(p, "card-reviewer");
  refused(p, "security-reviewer");
});

test("value 25: a commit after the push is refused until it is pushed too", T, (t) => {
  const p = built(t);
  p.push();
  ok(p.start("card-reviewer"));
  p.commit("A/input.txt", "three é");
  refused(p, "card-reviewer");
  p.push();
  ok(p.start("card-reviewer", { lens: "edges" })); // #1101: one card-reviewer per story and lens
});

// guards: each passes today; each fails when the refusal asks more than the spec says
test("value 25 (guard): an unpushed head passes for a `Spec pass:` brief and for a fetch setting that does not cover the branch", T, (t) => {
  const p = built(t);
  ok(p.start("card-reviewer", { text: `${CARD(1)}\nSpec pass: docs/specs/a.md` }));
  p.git("config", "remote.origin.fetch", "+refs/heads/main:refs/remotes/origin/main");
  ok(p.start("card-reviewer", { lens: "edges" })); // #1101: one card-reviewer per story and lens
});

test("value 25 (guard): an unpushed head passes when git cannot read the tracking ref", T, (t) => {
  const p = built(t);
  // every git call that names the tracking ref fails with git's own error code
  const broken = path.join(p.dir, "broken-git.js");
  fs.writeFileSync(broken, `const cp = require("node:child_process");
for (const name of ["execFileSync", "spawnSync"]) {
  const real = cp[name];
  cp[name] = (file, args, options) => {
    if (file !== "git" || !(args || []).some((one) => String(one).includes("origin/feature/x"))) return real(file, args, options);
    if (name === "spawnSync") return { status: 128, stdout: "", stderr: "fatal: broken é" };
    throw Object.assign(new Error("fatal: broken é"), { status: 128 });
  };
}
`);
  p.env.NODE_OPTIONS = `--require "${broken.replace(/\\/g, "/")}"`;
  ok(p.start("card-reviewer"));
});

test("value 25 (guard): a reviewer whose start was lost is not asked about origin: its stop is recorded", T, (t) => {
  const p = built(t);
  p.env.CLAUDE_CONFIG_DIR = path.join(p.dir, "claude é");
  const own = path.join(p.env.CLAUDE_CONFIG_DIR, "projects", "a folder é", "session-1", "subagents", "agent-lost-1.jsonl");
  fs.mkdirSync(path.dirname(own), { recursive: true });
  fs.writeFileSync(own, `${JSON.stringify({ type: "user", message: { role: "user", content: CARD(1) } })}\n`);
  ok(p.hook({ hook_event_name: "SubagentStop", session_id: "session-1", agent_type: "trickster:card-reviewer", agent_id: "lost-1", agent_transcript_path: own,
    last_assistant_message: "PARTIAL: reviewed é\nNot run: none\nProcesses left: none" }));
  assert.equal(p.factsOf("agent-stopped").filter((one) => one.data.role === "card-reviewer").length, 1);
});
