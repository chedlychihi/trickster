// #1142 Part D (workflow-gaps-run-21-12-hook-caller-iden spec, folded, Spec values 7 to 10): a story agreed on a shared docs branch gets
// its own branch at `card brief` and `story set --branch` accepts the move; a punch list's spec is found by its heading; `ship` links a
// PR by the heading of the spec files its branch adds. Real CLI in temp projects (spaces and non-ASCII letters). GUARD marks a test that
// passes today; the others are red today. The shared-branch fixture: story 1 has link.branch docs/specs-21-12 (not named by the story's
// own pattern), no link.pr, no tests-written or built fact; story 2 is on its own branch name.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { intake } = require("../helpers/retro-intake");
const { bareRemote, gitIn } = require("../helpers/project");
const { CARD: JOB_CARD } = require("../helpers/codex");
const { readySpec } = require("../helpers/spec-ready");
const { gating } = require("../helpers/merge-gate");
const { put } = require("../helpers/ship");
const { openStore } = require("../../scripts/story/store");
const { saveCard } = require("../../scripts/story/cards");
const { branchName } = require("../../scripts/story/clone");

const SHARED = "docs/specs-21-12";
const logOf = (p, id) => (p.item(id).log || []).map((entry) => entry.text).join("\n");
const own = (p, id) => branchName(p.item(id), openStore(p.main).clone());

/** story 1 on the shared docs branch (its spec committed there), story 2 on its own branch name, both with a saved card; origin exists */
function shared(t) {
  const p = intake(t, { story: false });
  bareRemote(p);
  p.ok("add", "Shared é", "--kind", "docs");
  p.ok("add", "Own é", "--kind", "docs");
  readySpec(p, 1, { branch: SHARED, file: "shared-21-12.md" });
  p.ok("set", "1", "--branch", SHARED);
  p.ok("set", "2", "--branch", `docs/${openStore(p.main).clone() ? `${openStore(p.main).clone()}-` : ""}2-own`);
  for (const id of [1, 2]) saveCard(openStore(p.main).dir, id, JOB_CARD.replace("`value.js`", `\`docs/x${id}.md\``), { for: "either" });
  return p;
}

test("D2: card brief of a story agreed on a shared docs branch opens its own branch with the spec as the first commit, moves the link with a note, and prints it", { timeout: 180000 }, (t) => {
  const p = shared(t);
  const done = p.run("card", "brief", "1");
  assert.equal(done.status, 0, done.stderr);
  const branch = own(p, 1);
  assert.ok(done.stdout.includes(branch), `the brief names ${branch}: ${done.stdout}`);
  assert.ok(!done.stdout.includes(SHARED), done.stdout);
  assert.equal(gitIn(p.main, "rev-parse", "--verify", `refs/heads/${branch}`).trim().length, 40);
  const [first] = gitIn(p.main, "log", "--format=%s", "--reverse", "origin/main..", branch).trim().split("\n"); // the branch's first commit past origin/main
  assert.match(first, /^Spec: Shared é \(\S*1\)$/);
  assert.ok(gitIn(p.main, "show", `${branch}:docs/specs/shared-21-12.md`).includes("(story #1)"));
  assert.equal(p.item(1).link.branch, branch);
  assert.ok(logOf(p, 1).includes(SHARED), logOf(p, 1));
});

test("D2: the own branch's first commit, which no hook sees, is chore: in a strict project (#1307)", { timeout: 180000 }, (t) => {
  const p = shared(t);
  require("../helpers/commit-hook").commitHook(p.main);
  const done = p.run("card", "brief", "1");
  assert.equal(done.status, 0, done.stderr);
  const [first] = gitIn(p.main, "log", "--format=%s", "--reverse", "origin/main..", own(p, 1)).trim().split("\n");
  assert.match(first, /^chore: spec: Shared é \(\S*1\)$/);
});

test("D2: card brief of a story on its own branch name prints that branch and moves nothing (GUARD)", { timeout: 180000 }, (t) => {
  const p = shared(t);
  const before = p.item(2).link.branch;
  const done = p.run("card", "brief", "2");
  assert.equal(done.status, 0, done.stderr);
  assert.ok(done.stdout.includes(before), done.stdout);
  assert.equal(p.item(2).link.branch, before);
});

test("D2: set --branch is refused for a story with a PR or on its own branch, as today (GUARD)", { timeout: 180000 }, (t) => {
  const p = shared(t);
  const onOwn = p.run("set", "2", "--branch", "feature/other");
  assert.notEqual(onOwn.status, 0, onOwn.stdout);
  assert.match(onOwn.stderr, /one story, one branch/);
  p.ok("add", "With a PR é", "--kind", "docs");
  p.ok("set", "3", "--branch", "feature/3-with-a-pr", "--pr", "7");
  const withPr = p.run("set", "3", "--branch", "feature/other");
  assert.notEqual(withPr.status, 0, withPr.stdout);
  assert.match(withPr.stderr, /one story, one PR/);
});

test("D2: set --branch on a story on a shared branch is accepted without --force, and a log note records the old branch", { timeout: 180000 }, (t) => {
  const p = shared(t);
  const done = p.run("set", "1", "--branch", "docs/1-moved");
  assert.equal(done.status, 0, done.stderr);
  assert.equal(p.item(1).link.branch, "docs/1-moved");
  assert.ok(logOf(p, 1).includes(SHARED), logOf(p, 1));
});

test("moveOwn keeps a hand-named branch that holds no spec of the story", { timeout: 180000 }, (t) => {
  const p = intake(t, { story: false });
  bareRemote(p);
  p.ok("add", "Hand named é", "--kind", "docs");
  gitIn(p.main, "update-ref", "refs/heads/dev", "HEAD"); // the base this project names
  gitIn(p.main, "branch", "claude/hand-named");
  p.ok("set", "1", "--branch", "claude/hand-named");
  const moved = require("../../scripts/story/shared-branch").moveOwn(openStore(p.main), p.item(1));
  assert.equal(moved.link.branch, "claude/hand-named");
  assert.equal(p.item(1).link.branch, "claude/hand-named");
});

// ---------- a punch list's spec is found by its heading

test("D1: a spec headed with a punch list's id is found: spec-ready reads it, and the plan still lists no punch list", { timeout: 180000 }, (t) => {
  const p = intake(t, { story: false });
  p.ok("add", "Punch list: tests é", "--kind", "feature"); // a feature needs an agreed spec (a chore is exempt)
  readySpec(p, 1, { branch: "docs/specs-punch", file: "punch-21-12.md" });
  p.ok("set", "1", "--branch", "docs/specs-punch");
  const done = p.run("spec-ready", "1");
  assert.ok(!/no spec found/.test(`${done.stdout}${done.stderr}`), `${done.stdout}${done.stderr}`);
  assert.equal(done.status, 0, `${done.stdout}${done.stderr}`);
  const plan = p.run("plan");
  assert.ok(!/Punch list/.test(plan.stdout), plan.stdout); // a punch list stays in no plan
});

// ---------- ship links a PR by the heading of the spec files its branch adds

/** a ship fixture with story 1 (a docs story, no link), branch feature/x adding docs/specs/linked.md headed `heading` → ship's run */
function shipped(t, heading, { stories = 1 } = {}) {
  const p = gating(t);
  const add = (title) => assert.equal(p.run("story", ["add", title, "--kind", "docs"], { cwd: p.main }).status, 0);
  for (let at = 1; at <= stories; at += 1) add(at === 1 ? "Punch list: tests é" : `Story ${at} é`);
  p.commit("docs/specs/linked.md", `# ${heading}\n\nA spec.\n`);
  return { p, done: p.run("ship", p.args) };
}
const linkOf = (p, id) => openStore(p.main).read().items.find((one) => one.id === id).link;
const factsOf = (p, kind) => fs.readFileSync(path.join(p.state, "facts.jsonl"), "utf8").split("\n").filter(Boolean).map(JSON.parse).filter((one) => one.kind === kind);

test("D1: ship of a branch that adds a spec headed with one story's id (a punch list) links the PR and records pr and shipped", { timeout: 240000 }, (t) => {
  const { p, done } = shipped(t, "Linked é: a change (#1)");
  assert.equal(done.status, 0, `${done.stdout}${done.stderr}`);
  assert.equal(linkOf(p, 1)?.pr, 1, JSON.stringify(linkOf(p, 1)));
  assert.equal(factsOf(p, "pr").length, 1);
  assert.equal(factsOf(p, "shipped").length, 1);
});

test("D1: a heading that names two stories links none; a heading naming a story this clone has not links none (GUARD)", { timeout: 240000 }, (t) => {
  const two = shipped(t, "Linked é: a change (#1 and #2)", { stories: 2 });
  assert.equal(two.done.status, 0, `${two.done.stdout}${two.done.stderr}`);
  assert.deepEqual([linkOf(two.p, 1)?.pr ?? null, linkOf(two.p, 2)?.pr ?? null], [null, null]);
  assert.equal(factsOf(two.p, "pr").length, 0);
  const foreign = shipped(t, "Linked é: a change (#99)");
  assert.equal(foreign.done.status, 0, `${foreign.done.stdout}${foreign.done.stderr}`);
  assert.equal(linkOf(foreign.p, 1)?.pr ?? null, null);
});

test("D1: a heading naming a story that already has a PR, or another branch, links nothing (a spec that merely mentions it)", { timeout: 240000 }, (t) => {
  for (const link of [{ pr: 5, branch: "feature/1-old" }, { branch: "feature/1-elsewhere" }]) {
    const p = gating(t);
    assert.equal(p.run("story", ["add", "Punch list: tests é", "--kind", "docs"], { cwd: p.main }).status, 0);
    assert.equal(p.run("story", ["set", "1", "--branch", link.branch, ...(link.pr ? ["--pr", String(link.pr)] : [])], { cwd: p.main }).status, 0);
    p.commit("docs/specs/linked.md", "# Follow-up of #1\n\nA spec.\n");
    const done = p.run("ship", p.args);
    assert.equal(linkOf(p, 1).pr ?? null, link.pr ?? null, `${done.stdout}${done.stderr}`);
    assert.ok(!factsOf(p, "pr").some((one) => String(one.story).endsWith("1") && one.data?.branch === "feature/x"), JSON.stringify(factsOf(p, "pr")));
  }
});
