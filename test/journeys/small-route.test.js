// #438 Fix 6 (docs/specs/workflow-simplify-part2.md "Fix 6: the small route by default"): a `normal` story is built by one
// builder that writes the failing tests (first commit `Tests first: ...`) and then the code, and reviewed by one
// card-reviewer; a `risky` story keeps the full chain and the tests-written gate. The agents-status hook is run as Claude
// Code runs it, in a shipping project (temp folder with spaces and non-ASCII letters, fake gh).
// Choices of these tests (not fixed by the spec): the brief a builder gets (`story card brief <id>`) carries one line
// `Chain: <roles, comma separated>`; the tests-written line a normal-route builder reports sits with its built line.
const test = require("node:test");
const os = require("node:os");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gitIn } = require("../helpers/project");
const { commitSpec } = require("../helpers/probe-spec");
const { shipping } = require("../helpers/ship");
const { reviewing } = require("../helpers/review-hook");

const T = { timeout: 180000 };
const SECTIONS = ["Problem", "Tests", "Spec values", "Don't touch", "Done", "You'd accept when"];
const cardOf = (file, extra = "") => [`## Files\n- \`${file}\`\n`, "## Build\n- The change\n", ...SECTIONS.map((name) => `## ${name}\n- text for ${name} é\n`), extra].join("\n");
const FIRST_RUN = "## First real run\n- a stale-branch test: a branch behind its base\n";

/** A feature story #1 on feature/x (no route yet); p.story(args) runs the story CLI from the main checkout */
function setup(t) {
  const p = reviewing(shipping(t));
  p.story = (...args) => p.run("story", args, { cwd: p.main });
  assert.equal(p.story("add", "Cart é", "--kind", "feature").status, 0);
  commitSpec(p, 1); // a feature card needs its spec on the story's branch (#675)
  p.card = (file, extra) => { const target = path.join(p.dir, "card.md"); fs.writeFileSync(target, cardOf(file, extra)); return target; };
  p.head = () => gitIn(p.wt, "rev-parse", "HEAD").trim();
  p.builder = (report) => {
    const started = p.hook({ hook_event_name: "PreToolUse", tool_name: "Agent", tool_input: { subagent_type: "trickster:builder", prompt: "Job card on story #1, branch feature/x. Read it with: trickster story card show 1" } });
    if (started.status !== 0) return started;
    return p.hook({ hook_event_name: "SubagentStop", agent_type: "trickster:builder", agent_id: "b1", last_assistant_message: report });
  };
  return p;
}

test("a normal-route feature story's card and brief need no tests-written fact, and the brief names one builder and one reviewer", T, (t) => {
  const p = setup(t);
  const saved = p.story("card", "save", "1", p.card("src/cart.js"), "--for", "builder");
  assert.equal(saved.status, 0, saved.stdout + saved.stderr);
  const brief = p.story("card", "brief", "1");
  assert.equal(brief.status, 0, brief.stdout + brief.stderr);
  assert.match(brief.stdout, /^Chain: builder, card-reviewer$/m);
});

test("a risky story keeps the gate and the full chain: no brief before tests-written, then the brief names every role", T, (t) => {
  const p = setup(t);
  assert.equal(p.story("fact", "1", "tests-written", "--force", "test setup: no tool wrote it", "--by", "test-writer", "--data", JSON.stringify({ branch: "feature/x", commit: "abc1234", failing: 2 })).status, 0);
  commitSpec(p, 1, { branch: "feature/x" }); // the fact names feature/x: the card's spec is read there (#675)
  const saved = p.story("card", "save", "1", p.card("scripts/git-guard.js", FIRST_RUN));
  assert.equal(saved.status, 0, saved.stdout + saved.stderr);
  const brief = p.story("card", "brief", "1");
  assert.equal(brief.status, 0, brief.stdout + brief.stderr);
  assert.match(brief.stdout, /^Chain: security-reviewer, test-writer, builder, card-reviewer, security-reviewer$/m);
});

test("a normal story whose only full-chain fact is an old isolation-reviewer start keeps the test-writer in its chain", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster chain é "));
  const file = path.join(dir, "facts.jsonl");
  try {
    fs.writeFileSync(file, `${JSON.stringify({ story: "1", kind: "agent-started", by: "hook", via: "hook", data: { role: "isolation-reviewer" } })}\n`);
    const chain = require("../../scripts/story/cards").chainOf({ factsFile: file, clone: () => null }, { id: 1 });
    assert.equal(chain, "spec-reviewer, test-writer, builder, card-reviewer");
  } finally { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); } catch { /* left in temp */ } }
});

test("a normal-route builder whose first commit is `Tests first:` records tests-written at its stop", T, (t) => {
  const p = setup(t);
  const tests = p.commit("A/cart.test.js", "failing é", "Tests first: cart total (failing)");
  const built = p.commit("A/cart.js", "the code", "Cart total");
  const stop = p.builder(`DONE: built it\nProcesses left: none\nfact: tests-written branch=feature/x commit=${tests} failing=2\nfact: built branch=feature/x commit=${built}`);
  assert.equal(stop.status, 0, stop.stderr);
  assert.equal(p.factsOf("tests-written").length, 1);
  assert.equal(p.factsOf("tests-written")[0].by, "hook");
});

test("a normal-route builder with no failing-first commit records no tests-written, only a finding", T, (t) => {
  const p = setup(t);
  const first = p.commit("A/cart.js", "the code first", "Cart total");
  const stop = p.builder(`DONE: built it\nProcesses left: none\nfact: tests-written branch=feature/x commit=${first} failing=2\nfact: built branch=feature/x commit=${first}`);
  assert.equal(stop.status, 0, stop.stderr);
  assert.equal(p.factsOf("tests-written").length, 0);
  const item = JSON.parse(fs.readFileSync(path.join(p.state, "stories.json"), "utf8")).items.find((one) => one.id === 1);
  assert.ok(item.log.some((entry) => entry.type === "finding" && /tests-written/.test(entry.text)), JSON.stringify(item.log.map((entry) => entry.text)));
});
