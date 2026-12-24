// #1028 part D (notes 13 and 16): a forced accept releases a non-isolation role's open CHANGES (a non-forced approved does not);
// a builder or test-writer stop with no verdict line settles the approval (written, stands, held). Proven by mutation: docs/changes/1028-punch-list-speed.md.
const test = require("node:test");
const assert = require("node:assert/strict");
const { gitIn, templateSet } = require("../helpers/project");
const { train } = require("../helpers/merge-train");
const { routeOf, reviewing } = require("../helpers/review-hook");
const { put } = require("../helpers/ship");
const { openChanges } = require("../../scripts/ship/approval-carry");
const T = { timeout: 300000 };

test("an own agent's CHANGES is open only while the base has its stop entry", { timeout: 120000 }, () => {
  const list = [verdict("command-tester", "CHANGES", OLD)];
  const open_ = (extensions) => openChanges(list, ["1"], __dirname, HEAD, { config: { extensions } }).length;
  assert.equal(open_([{ kind: "agent", name: "command-tester", result: "stop" }]), 1);
  assert.equal(open_([]), 0);
  assert.equal(open_([{ kind: "agent", name: "command-tester" }]), 0);
});

// ---------- note 13: openChanges

const HEAD = "b".repeat(40), OLD = "a".repeat(40);
const verdict = (role, value, sha) => ({ story: "1", kind: "verdict", by: "hook", via: "hook", data: { role, verdict: value, sha } });
const later = (kind, via) => ({ story: "1", kind, by: "owner", via, data: { sha: HEAD } }); // #1307: an accept names its commit
const open = (...rest) => openChanges([verdict("card-reviewer", "CHANGES", OLD), ...rest], ["1"], __dirname, HEAD);

test("a card-reviewer CHANGES is released by a forced accept", () => {
  assert.equal(open(later("approved", "forced")).length, 0);
});

test("a card-reviewer CHANGES stays open after a non-forced approved fact", () => {
  for (const via of ["hook", "check", undefined]) {
    const left = open(later("approved", via));
    assert.equal(left.length, 1, String(via));
    assert.deepEqual([left[0].data.role, left[0].data.sha], ["card-reviewer", OLD]);
  }
});

// ---------- note 16: the stop of a builder or a test-writer

const tpls = templateSet();
test.after(() => { try { tpls.check(); } finally { tpls.dispose(); } });

/** risky story #1: card and security APPROVED at the first head, then one follow-up commit of `file`; p.stop runs a builder's stop as the hook runs it */
function project(t, file) {
  // #1265: the security approval stays only on a branch with a risky file
  const p = reviewing(train(t, [{ files: { "app/hooks/guard.js": "// guard\n" }, story: { approved: false } }], { template: tpls }));
  routeOf(p, 1, "risky");
  for (const role of ["card-reviewer", "security-reviewer"]) p.fact(1, "verdict", "hook", { role, verdict: "APPROVED", sha: p.heads[0] });
  gitIn(p.wt, "checkout", "-q", "feature/pr1");
  put(p.wt, file, "follow-up\n");
  gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", "follow-up");
  p.head = gitIn(p.wt, "rev-parse", "HEAD").trim();
  p.stop = (agent, agentId) => {
    const started = p.hook({ hook_event_name: "PreToolUse", tool_name: "Agent", tool_input: { subagent_type: `trickster:${agent}`,
      prompt: "Job card on story #1, branch feature/pr1. Read it with: trickster story card show 1" } });
    assert.equal(started.status, 0, started.stderr);
    const stop = p.hook({ hook_event_name: "SubagentStop", agent_type: `trickster:${agent}`, agent_id: agentId, last_assistant_message: "built\nProcesses left: none" });
    assert.equal(stop.status, 0, stop.stderr);
  };
  return p;
}
const approvedAt = (p) => p.facts("approved").filter((one) => one.data.sha === p.head);

for (const agent of ["builder", "test-writer"]) {
  test(`${agent} stop with no verdict line: written at a carried head, then stands`, T, (t) => {
    const p = project(t, "CHANGELOG.md");
    assert.equal(approvedAt(p).length, 0);
    put(p.trust, "checks.json", JSON.stringify({ sha: p.head, greens: { [p.head]: { at: new Date().toISOString(), lanes: [] } } })); // a builder stop asks for the check at the head
    p.stop(agent, `${agent}-1`);
    const written = approvedAt(p);
    assert.equal(written.length, 1);
    assert.deepEqual([written[0].by, written[0].data.agentId], ["hook", `${agent}-1`]);
    p.stop(agent, `${agent}-2`); // an approval already stands: no second fact
    assert.equal(approvedAt(p).length, 1);
  });

  test(`${agent} stop with no verdict line: held when the code at the head has no green check`, T, (t) => {
    const p = project(t, "src/app.js");
    for (const role of ["card-reviewer", "security-reviewer"]) p.fact(1, "verdict", "hook", { role, verdict: "APPROVED", sha: p.head });
    const notes = () => JSON.stringify(require("../../scripts/story/store").openStore(p.wt).read().items.find((one) => one.id === 1).log);
    p.stop(agent, `${agent}-3`);
    assert.equal(approvedAt(p).length, 0);
    assert.ok(!/held|approved at/i.test(notes()), "a held approval of a stop with no role adds no note");
  });
}
