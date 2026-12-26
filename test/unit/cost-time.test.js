// Rules of docs/specs/cost-on-screen.md (#1312): each role's step, "runs and answers", and `built` after a failed count.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const H = require("../helpers/story-time");
const C = require("../helpers/cost");
const { project } = require("../helpers/project");

const { run, github, codex, served } = H;

test("every role counts to its step, in the steps' order, an unknown one to Other", { timeout: 120000 }, async (t) => {
  const { where, time } = await served(t);
  const roles = ["spec-writer", "spec-reviewer", "test-writer", "builder", "cavecrew-builder", "card-reviewer", "security-reviewer", "isolation-reviewer",
    "module-reviewer", "cavecrew-reviewer", "screens-checker", "pr-shipper", "ci-fixer", "our-own-agent"];
  roles.forEach((role, at) => run(where, role, 2 ** at, 600 - at * 30));
  codex(where, { seconds: 2 ** 14, from: 420 });
  github(where, 2 ** 15, 20);
  H.append(where, { kind: "check", on: "local", story: 1, sha: "l", status: "green", seconds: 9, at: H.ago(60000) });
  const got = await time(1);
  const sum = (from, to) => 2 ** (to + 1) - 2 ** from; // the seconds of roles[from..to]
  assert.deepEqual(got?.steps.map((one) => [one.step, one.seconds]), [["Spec", sum(0, 1)], ["Tests", sum(2, 2)], ["Building", sum(3, 4) + 2 ** 14],
    ["Review", sum(5, 9)], ["Checks", 2 ** 15], ["Look", sum(10, 10)], ["Merge", sum(11, 12)], ["Other", sum(13, 13)]]);
  assert.equal(got.agentSeconds, sum(0, 14));
});

test("ux-reviewer is Spec before the build and Look from it on, also resumed across it and after a built fact alone", { timeout: 120000 }, async (t) => {
  const { where, time } = await served(t);
  run(where, "ux-reviewer", 100, 100, { id: "u" });
  run(where, "builder", 1000, 60);
  run(where, "ux-reviewer", 10, 30, { id: "u" });
  run(where, "ux-reviewer", 200, 100, { story: 3, id: "v" });
  H.fact(where, 3, "built", { ago: 60 * 60000 });
  run(where, "ux-reviewer", 20, 30, { story: 3, id: "w" });
  const of = async (id) => Object.fromEntries(((await time(id))?.steps ?? []).map((one) => [one.step, one.seconds]));
  assert.deepEqual(await of(1), { Spec: 100, Building: 1000, Look: 10 });
  assert.deepEqual(await of(3), { Spec: 200, Look: 20 });
});

test("a sum names the runs it lacks and, for the main conversation, the answers", { timeout: 120000 }, (t) => {
  const p = project(t);
  const state = path.join(p.main, "state é");
  const main = (answers, missing) => ({ kind: "main", story: 1, at: H.ago(60000), seconds: 5, tokens: C.tokens(10, 20), answers, missingTokens: missing, missingSeconds: 0 });
  C.addRows(state, C.agentRow({ agentId: "a", tokens: C.tokens(1, 2) }), C.agentRow({ agentId: "b" }), main(5, 3));
  const ctx = { root: p.main, state, config: { state: { retentionDays: 30 }, work: { profiles: { normal: { runTokens: "on" } } } } };
  const cost = require("../../scripts/lib/cost");
  const report = `${cost.report(ctx, { stories: [1] })}\n${cost.report(ctx)}`;
  assert.match(report, /main subtotal: without 3 answers\b/);
  assert.match(report, /\(without 1 run and 3 answers\)/);
  assert.match(cost.tokenLine(ctx, cost.readCosts(ctx)), /\(without 1 run and 3 answers\)/);
  assert.match(cost.tokenLine(ctx, [{ ...main(2, 1), tokens: C.tokens(1, 2) }, { kind: "agent", tokens: null }]), /\(without 1 run and 1 answer\)/);
});

test("built in the main conversation says not measured when the count fails, never the time since the first row", { timeout: 120000 }, (t) => {
  const p = project(t);
  C.claudeHome(t);
  const state = C.stories(p.main);
  C.addRows(state, C.agentRow({ role: "test-writer", seconds: 0 }, 30));
  fs.mkdirSync(path.join(state, "main-read.json"), { recursive: true }); // the count cannot keep its position: it fails
  const done = C.cli(p.main, ["story", "fact", "1", "built", "--force", "built in the main conversation"], { CLAUDE_CODE_SESSION_ID: "chat" });
  assert.equal(done.status, 0, done.stderr);
  const file = require("../../scripts/hooks/agents-status-lib").queueOf(state, "chat");
  assert.match(fs.readFileSync(file, "utf8"), /built in not measured/);
});
