// #1172 values 9 and 14 (docs/specs/workflow-gaps-run-22-12.md, Test plan): `trickster verdict … --as <role>` picks the logged line
// of that role; a builder, codex or test-writer start on an open round-cap question is refused and `next` says so first.
// Real hooks and CLI; the fixtures are test/helpers/review-gate.js and guardrails.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const { gating } = require("../helpers/review-gate");
const { logCall } = require("../helpers/verdict-command");

const say = (run) => `${run.stdout}\n${run.stderr}`;

/** a reviewer started through the hooks: the job card start, then the agent's own start event */
function begin(p, role, agentId) {
  assert.equal(p.start(role).status, 0, `start ${role}`);
  assert.equal(p.hook({ hook_event_name: "SubagentStart", agent_type: `trickster:${role}`, agent_id: agentId }).status, 0);
}
const args = (p, as) => ["APPROVED", "--as", as, "--sha", p.head()];
const run = (p, as) => p.run("verdict", args(p, as), { cwd: p.main, env: p.env });

test("two reviewers typing the same APPROVED at one sha with --as each record under their own role", { timeout: 120000 }, (t) => {
  const p = gating(t);
  begin(p, "card-reviewer", "card-1");
  begin(p, "security-reviewer", "sec-1");
  // both calls are logged before either runs, the security-reviewer's last: the card's run must not take it
  logCall(p, "card-reviewer", "card-1", args(p, "card-reviewer"));
  logCall(p, "security-reviewer", "sec-1", args(p, "security-reviewer"));
  for (const as of ["card-reviewer", "security-reviewer"]) { const done = run(p, as); assert.equal(done.status, 0, `${as}: ${say(done)}`); }
  assert.deepEqual(p.verdicts().map((one) => [one.data.role, one.data.agentId]).sort(), [["card-reviewer", "card-1"], ["security-reviewer", "sec-1"]]);
});

test("--as of a role with no logged line is refused and records nothing", { timeout: 120000 }, (t) => {
  const p = gating(t);
  begin(p, "card-reviewer", "card-1");
  logCall(p, "card-reviewer", "card-1", args(p, "security-reviewer"));
  const done = run(p, "security-reviewer");
  assert.notEqual(done.status, 0, say(done));
  assert.doesNotMatch(say(done), /unknown or empty flag/, "refused for the role, not for the flag");
  assert.equal(p.verdicts().length, 0);
});

/** story #1 with an open round-cap question: three CHANGES heads */
function capped(t) {
  const p = gating(t);
  p.rounds(2);
  p.fix();
  p.changes(["src/f3.js:3 problem 3"]);
  assert.equal(p.open().length, 1, "the question is open");
  return p;
}

for (const role of ["builder", "test-writer", "codex"]) {
  test(`a ${role} start on a story with an open round-cap question is refused, naming the way out`, { timeout: 120000 }, (t) => {
    const p = capped(t);
    const started = p.start(role);
    assert.equal(started.status, 2, say(started));
    assert.ok(started.stderr.includes("#1 has an open round-cap question: answer it first (trickster next 1)"), started.stderr);
  });
}

test("after the question is answered the builder starts", { timeout: 120000 }, (t) => {
  const p = capped(t);
  assert.equal(p.answer("more").status, 0);
  const started = p.start("builder");
  assert.equal(started.status, 0, say(started));
});

test("trickster next prints the open round-cap question first", { timeout: 120000 }, (t) => {
  const p = capped(t);
  const done = p.run("next", ["1"], { cwd: p.main, env: p.env });
  assert.equal(done.status, 0, say(done));
  assert.match(done.stdout.split("\n")[0], /Round cap: .*src\/f3\.js:3 problem 3/, "the whole question, not a cut title line");
});
