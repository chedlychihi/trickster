// #997 Part A (docs/features/reviews-and-building.md, Test plan): what the validator keeps per builderCheck value, on the tiny route, under
// light, with no link and on the Codex path, plus the branch rules (a link on another branch, the base, a missing branch). The real
// agents-status hook is run as Claude Code runs it (test/helpers/review-gate.js: story #1 linked to feature/x, a chore).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gitIn } = require("../helpers/project");
const { gating } = require("../helpers/review-gate");
const { REPORTS, handBack } = require("../helpers/built-hook");
const { onBase, patchItem } = require("../helpers/builder-profile");

const texts = (p) => p.findings().map((one) => String(one.text)).join("\n");
const line = (p, sha = p.head(), branch = "feature/x") => `DONE: built é\nNot run: none\nProcesses left: none\nfact: built branch=${branch} commit=${sha}`;
/** a builder's start, hand-back and stop with `report` */
function build(p, report, { branch = "feature/x" } = {}) {
  assert.equal(p.start("builder", { branch }).status, 0);
  return { hand: handBack(p, report), stop: p.stop("builder", report) };
}
/** the first commit of a new branch `name` from main (the worktree goes back to feature/x) */
function branchOf(p, name, file, subject) {
  gitIn(p.wt, "switch", "-q", "-c", name, "main");
  const sha = p.commit(file, "é", subject);
  gitIn(p.wt, "switch", "-q", "feature/x");
  return sha;
}

test("related: built needs no check row, at the head or at an older commit", { timeout: 180000 }, (t) => {
  const p = gating(t);
  onBase(p, "related", "local");
  const old = p.head();
  p.commit("A/later.txt", "later\n");
  const { hand } = build(p, line(p, old));
  assert.equal(hand.status, 0, hand.stderr);
  assert.equal(p.factsOf("built").length, 1, texts(p));
});

test("none: built at the head needs no row; an older commit is refused with the head and the branch", { timeout: 180000 }, (t) => {
  const p = gating(t);
  onBase(p, "none");
  const old = p.head();
  p.commit("A/later.txt", "later\n");
  const { hand } = build(p, line(p, old));
  assert.equal(hand.status, 2, hand.stderr);
  assert.match(hand.stderr, new RegExp(`current branch head ${p.head().slice(0, 9)}`));
  assert.match(texts(p), new RegExp(`commit ${old.slice(0, 9)} is not the head ${p.head().slice(0, 9)} of feature/x`));
  assert.equal(p.factsOf("built").length, 0);
});

test("new: built needs the green row at the commit", { timeout: 180000 }, (t) => {
  const p = gating(t);
  onBase(p, "new");
  assert.equal(build(p, line(p)).hand.status, 2);
  assert.equal(p.factsOf("built").length, 0);
  assert.match(texts(p), /no green check at/);
});

for (const value of ["touched", "all"]) test(`${value}: an older built commit with a green row at that commit is still proven`, { timeout: 180000 }, (t) => {
  const p = gating(t);
  onBase(p, value, "local");
  const old = p.head();
  p.addRuns([p.checkRow({ sha: old })]);
  p.commit("A/later.txt", "later\n");
  const { hand } = build(p, line(p, old));
  assert.equal(hand.status, 0, hand.stderr);
  assert.equal(p.factsOf("built").length, 1, texts(p));
});

test("tiny route: a tests-written line for a made-up commit is recorded", { timeout: 180000 }, (t) => {
  const p = gating(t);
  patchItem(p, (item) => { item.route = { path: "tiny", by: "owner", why: "x" }; });
  assert.equal(p.start("test-writer").status, 0);
  assert.equal(p.stop("test-writer", "DONE: tests é\nNot run: none\nProcesses left: none\nfact: tests-written branch=feature/x commit=abc1234 failing=2").status, 0);
  assert.equal(p.factsOf("tests-written").length, 1, texts(p));
});

test("a clone still on light: a screen change is asked for its After picture like any other (#1078)", { timeout: 180000 }, (t) => {
  const p = gating(t);
  const file = path.join(p.main, "trickster.config.json");
  fs.writeFileSync(file, JSON.stringify({ ...JSON.parse(fs.readFileSync(file, "utf8")), ui: { files: ["**/*.css"] }, work: { profiles: { normal: { builders: 1 } } } }, null, 2));
  p.git("config", "trickster.work", "light");
  p.commit("A/look.css", "a {}\n");
  p.addRuns([p.checkRow()]);
  const { hand } = build(p, line(p));
  assert.equal(hand.status, 2, `refused: ${hand.stdout}${hand.stderr}`);
  assert.match(hand.stderr, /After/);
  assert.equal(p.factsOf("built").length, 0, texts(p));
});

test("no link: story #2 has no branch link, so its built line needs no row", { timeout: 180000 }, (t) => {
  const p = gating(t);
  assert.equal(p.story(["add", "Other é", "--kind", "chore"]).status, 0);
  assert.equal(p.start("builder", { text: "Job card on story #2. Read it with: trickster story card show 2" }).status, 0);
  const report = line(p);
  const hand = handBack(p, report);
  assert.equal(hand.status, 0, hand.stderr);
  assert.equal(p.stop("builder", report).status, 0);
  assert.equal(p.allFacts().filter((one) => one.kind === "built" && one.story === "2").length, 1, JSON.stringify(p.allFacts().slice(-4)));
});

test("Codex collect path: a codex job's built needs no row", { timeout: 180000 }, (t) => {
  const p = gating(t);
  assert.equal(p.start("codex").status, 0);
  assert.equal(p.stop("codex", REPORTS.fact(p)).status, 0);
  assert.equal(p.factsOf("built").length, 1, texts(p));
});

test("a test-writer's line for its own branch is recorded although the story is linked to another", { timeout: 180000 }, (t) => {
  const p = gating(t);
  const sha = branchOf(p, "feature/t", "A/first.test.js", "Tests first: cart (failing)");
  assert.equal(p.start("test-writer", { branch: "feature/t" }).status, 0);
  assert.equal(p.stop("test-writer", `DONE: tests é\nNot run: none\nProcesses left: none\nfact: tests-written branch=feature/t commit=${sha} failing=2`).status, 0);
  assert.equal(p.factsOf("tests-written").length, 1, texts(p));
});

test("a refused test-writer hand-back offers BLOCKED without the fact line", { timeout: 180000 }, (t) => {
  const p = gating(t);
  const sha = branchOf(p, "feature/t", "A/first.test.js", "Tests first: cart (failing)");
  assert.equal(p.start("test-writer", { branch: "feature/t" }).status, 0);
  const hand = p.hook({ hook_event_name: "PreToolUse", tool_name: "SubagentHandback", agent_type: "trickster:test-writer", agent_id: "tw-hb",
    tool_input: { message: `DONE: tests é\nNot run: none\nProcesses left: none\nfact: tests-written branch=feature/t commit=${sha} failing=0` } });
  assert.equal(hand.status, 2, hand.stderr);
  assert.match(hand.stderr, /failing=0/);
  assert.match(hand.stderr, /or report BLOCKED without the fact line/);
});

test("a line naming the base branch is refused, for a test-writer and a builder", { timeout: 180000 }, (t) => {
  const p = gating(t);
  for (const [role, kind, extra] of [["test-writer", "tests-written", " failing=2"], ["builder", "built", ""]]) {
    assert.equal(p.start(role, { branch: "main" }).status, 0);
    assert.equal(p.stop(role, `DONE: x é\nNot run: none\nProcesses left: none\nfact: ${kind} branch=main commit=${p.head()}${extra}`).status, 0);
    assert.equal(p.factsOf(kind).length, 0);
  }
  assert.match(texts(p), /names branch main, the base, a protected branch or HEAD/);
});

test("related with a brief and a line naming a branch that does not exist: no crash, built recorded", { timeout: 180000 }, (t) => {
  const p = gating(t);
  onBase(p, "related", "local");
  const { stop } = build(p, line(p, p.head(), "feature/gone"), { branch: "feature/gone" });
  assert.equal(stop.status, 0, stop.stderr);
  assert.equal(p.factsOf("built").length, 1, texts(p));
});
