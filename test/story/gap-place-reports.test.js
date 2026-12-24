// docs/specs/gap-place.md (#1190 part G), journey gap-place, Test plan points 2, 4 and the report half of 5: `gap:` lines of
// agents' reports through the real hooks, a review with its merge and the fix-round call. The CLI half: gap-place.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const { world, running, CARD, contextOf } = require("../helpers/facts-kept");
const { gitIn } = require("../helpers/project");
const { gating } = require("../helpers/merge-gate");
const { reviewing, routeOf } = require("../helpers/review-hook");
const { needsLines } = require("../../scripts/story/needs-you");
const { openStore } = require("../../scripts/story/store");

const T = { timeout: 300000 };
const ok = (run) => { assert.equal(run.status, 0, run.stderr); return run; };
/** story #1 with a builder, whose built needs no end check: the report alone decides */
const building = (t) => world(t, { config: { prGate: { ci: "github", requiredChecks: ["check (ubuntu-latest)"] }, work: { profiles: { normal: { builderCheck: "none" } } } } });
const gapsOf = (p) => openStore(p.main).read().items.filter((item) => item.gap);
const titles = (p) => gapsOf(p).map((item) => item.title).sort();
const findings = (p, id = 1) => (openStore(p.main).read().items.find((item) => item.id === id).log || []).filter((entry) => entry.type === "finding");

/** a builder's report on story #1: the gap lines, "Processes left", the fact line last */
const built = (p, ...gaps) => [`DONE: built é`, ...gaps, "Not run: none", "Processes left: none",
  `fact: built branch=${gitIn(p.wt, "rev-parse", "--abbrev-ref", "HEAD").trim()} commit=${p.head()}`].join("\n");
const TWO = ["gap: The hook drops a line é [scripts/a.js, scripts/b.js]", "gap: The brief has no branch é"];

function assertBuiltAndTwoGaps(p) {
  assert.deepEqual(titles(p), ["The brief has no branch é", "The hook drops a line é"]);
  assert.deepEqual(gapsOf(p).find((item) => item.title === "The hook drops a line é").files, ["scripts/a.js", "scripts/b.js"]);
  assert.equal(p.factsOf("built", 1).length, 1, "fact: built survives beside the gap lines, once");
}

test("gap-place 4: a builder's stop with 2 gap lines and fact: built records all three, once each when the hook runs twice", T, (t) => {
  const p = building(t);
  const agent = running(p, "builder", "b-1");
  const report = built(p, ...TWO);
  ok(agent.stop(report));
  ok(agent.stop(report));
  assertBuiltAndTwoGaps(p);
});

test("gap-place 4: a handed-back report keeps its gap lines", T, (t) => {
  const p = building(t);
  const agent = running(p, "builder", "b-1");
  ok(agent.handBack("call-1", built(p, ...TWO)));
  ok(agent.stop(""));
  assertBuiltAndTwoGaps(p);
});

test("gap-place 4: the gap of an agent without a story is on the list", T, (t) => {
  const p = world(t);
  ok(p.hook("agents-status", { hook_event_name: "SubagentStop", session_id: "session-1", agent_id: "r-1", agent_type: "trickster:researcher",
    last_assistant_message: "DONE: looked é\ngap: The research has no home é\nProcesses left: none" }));
  assert.deepEqual(titles(p), ["The research has no home é"]);
});

test("gap-place 4: a fourth gap line and an unreadable one are findings, the first three are filed", T, (t) => {
  const p = world(t);
  const agent = running(p, "pr-shipper", "s-1");
  ok(agent.stop(["DONE: shipped é", "gap: [scripts/a.js]", ...[1, 2, 3, 4].map((n) => `gap: Gap ${n} é`), "Processes left: none"].join("\n")));
  assert.deepEqual(titles(p), ["Gap 1 é", "Gap 2 é", "Gap 3 é"]);
  assert.ok(findings(p).some((entry) => /gap/i.test(entry.text)), JSON.stringify(findings(p)));
});

test("gap-place 5: a gap?: line goes to the gaps list with its question in Needs you", T, (t) => {
  const p = world(t);
  const agent = running(p, "pr-shipper", "s-1");
  ok(agent.stop("DONE: shipped é\ngap?: Drop the second review é? [scripts/a.js]\nProcesses left: none"));
  const [gap] = gapsOf(p);
  assert.ok(gap, "filed as a gap");
  const needs = needsLines(openStore(p.main).read());
  assert.ok(needs.some((one) => one.story === gap.id && one.text.includes("Drop the second review é?")), JSON.stringify(needs));
});

test("gap-place 2: a gap a reviewer reports does not stop the merge and is on the list", T, (t) => {
  const p = reviewing(gating(t));
  p.commit("A/input.txt", "two");
  ok(p.run("story", ["add", "A change", "--kind", "chore", "--branch", "feature/x"], { cwd: p.main }));
  const sha = p.publish();
  const agent = { hook_event_name: "PreToolUse", tool_name: "Agent", tool_input: { subagent_type: "trickster:card-reviewer", prompt: CARD(1) } };
  ok(p.hook(agent));
  ok(p.hook({ hook_event_name: "SubagentStop", agent_type: "trickster:card-reviewer", agent_id: "rev-1",
    last_assistant_message: `APPROVED: reviewed é\ngap: The gate reads slowly é [A/input.txt]\nProcesses left: none\nverdict: APPROVED sha=${sha}` }));
  const merge = p.merge();
  assert.ok(p.merged(), p.say(merge));
  assert.deepEqual(titles(p), ["The gate reads slowly é"]);
});

// The next-step world arrives with "A finished step starts the next one by itself" (#1256), which merges first.
test("gap-place 2: after CHANGES the fix-round call names the open gap on the story's file with its command", T, (t) => {
  const { world: next } = require("../helpers/next-step");
  const p = next(t);
  routeOf(p, 1);
  p.work("two"); p.push();
  p.idle({ agentId: "b1" });
  p.pull([p.check("pass")]);
  p.fact(1, "built", { branch: "feature/x", commit: p.head() });
  p.row({ kind: "ship", story: "1", sha: p.head(), status: "green" });
  for (const kind of ["pr", "shipped"]) p.fact(1, kind, { pr: 1, branch: "feature/x" }, 0, "ship");
  p.story("idea", "The input is read twice é", "--gap", "--file", "A/input.txt");
  const gap = gapsOf(p)[0].id;
  p.review("card-reviewer", { verdict: "CHANGES", sha: p.head() });
  p.doctor();
  const said = p.next();
  assert.ok(said.includes("The input is read twice é"), said);
  assert.match(said.split("\n").find((line) => line.includes("Fix round on #1")) || "", /story put \d+ into 1(?!\d)/, "the fix-round message names it");
  assert.match(said, new RegExp(`trickster story put ${gap} into 1(?!\\d)`));
});

test("gap-place 2: an open CHANGES of the spec-reviewer alone is no fix round: next names no gap", T, (t) => {
  const { world: next } = require("../helpers/next-step");
  const p = next(t);
  routeOf(p, 1);
  p.work("two"); p.push();
  p.story("idea", "The input is read twice é", "--gap", "--file", "A/input.txt");
  p.fact(1, "verdict", { role: "spec-reviewer", verdict: "CHANGES", sha: p.head() });
  assert.doesNotMatch(p.next(), /open gap on its files/);
  p.fact(1, "verdict", { role: "card-reviewer", verdict: "CHANGES", sha: p.head() });
  assert.match(p.next(), /open gap on its files: The input is read twice é/);
});
