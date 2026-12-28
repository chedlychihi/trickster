// #420 Part 1, as #715 changed it (docs/features/reviews-and-building.md): a card-reviewer or security-reviewer start on a built story
// is no longer refused for a missing green (rows 1-5 below); the start still refuses the base, a protected branch, HEAD and a brief
// branch other than the built fact's, records the full head, and gates no other role. The approval's green is in review-release*.test.js.
// Hooks run through stdin as Claude Code runs them; greens come from the real Status writer or a real check.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gitIn } = require("../helpers/project");
const { gating } = require("../helpers/review-gate");

const T = { timeout: 180000 };
const OTHER = /brief names feature\/other, built fact says feature\/x/;
const built = (t) => { const p = gating(t); assert.equal(p.build().status, 0); assert.equal(p.factsOf("built").length, 1); return p; };

test("ux-reviewer and builder starts are never gated by it", T, (t) => {
  const p = built(t);
  for (const role of ["ux-reviewer", "builder"]) assert.equal(p.start(role).status, 0, role);
});

test("the isolation-reviewer's start gate is gone: a brief naming another branch is not refused (#1092)", T, (t) => {
  const p = built(t);
  p.branch("feature/other");
  const run = p.start("isolation-reviewer", { branch: "feature/other" });
  assert.equal(run.status, 0, run.stderr);
});

test("a tag named like the branch never stands for it: the head recorded is the branch's", T, (t) => {
  const p = built(t);
  gitIn(p.main, "tag", "feature/x", "main");
  assert.equal(p.start("card-reviewer").status, 0);
  assert.equal(p.startedHeads().at(-1), p.head());
});

test("no brief branch: the builder's agent-started branch decides, and its head is recorded", T, (t) => {
  const p = built(t);
  assert.equal(p.start("card-reviewer", { text: "Review the finished work of story #1 (no branch named)." }).status, 0);
  assert.equal(p.startedHeads().at(-1), p.head());
});

test("brief branch nope: the start is allowed; its APPROVED at the real head approves nothing (guard)", T, (t) => {
  const p = built(t);
  assert.equal(p.start("card-reviewer", { branch: "nope" }).status, 0);
  assert.equal(p.approve().status, 0);
  assert.equal(p.factsOf("approved").length, 0);
  assert.ok(p.findings().length > 0, JSON.stringify(p.item().log));
});

// ---------- what triggers it (A5)

test("a built fact under the clone ref a-1 triggers it; a brief naming another story id is judged on that story only", T, (t) => {
  const p = gating(t);
  p.cloneLetter();
  assert.equal(p.story(["add", "Another é", "--kind", "chore"]).status, 0);
  require("../../scripts/story/facts").appendFact(path.join(p.state, "facts.jsonl"), { story: "a-1", kind: "built", by: "hook", via: "tool", data: { branch: "feature/x", commit: p.head() } });
  require("../../scripts/story/store").openStore(p.main).reconcile();
  p.branch("feature/other");
  assert.match(p.start("card-reviewer", { branch: "feature/other" }).stderr, OTHER);
  assert.equal(p.start("card-reviewer", { story: 2 }).status, 0, "story #2 has no build");
});

test("only a tests-written fact does not trigger it", T, (t) => {
  const p = gating(t);
  const told = p.story(["fact", "1", "tests-written", "--force", "test setup: no tool wrote it", "--by", "test-writer", "--data", JSON.stringify({ branch: "feature/x", commit: p.head(), failing: 2 })]);
  assert.equal(told.status, 0, told.stderr);
  assert.equal(p.start("card-reviewer").status, 0);
});

test("a builder stop with no built fact: a brief branch other than its agent-started branch is refused with the same text", T, (t) => {
  const p = gating(t);
  assert.equal(p.build({ fact: false }).status, 0);
  p.branch("feature/other");
  const run = p.start("card-reviewer", { branch: "feature/other" });
  assert.equal(run.status, 2, run.stderr);
  assert.match(run.stderr, OTHER);
});

test("no built fact: the open pull request's branch counts before a later builder start on a helper branch (#1265)", T, (t) => {
  const p = gating(t);
  assert.equal(p.build({ fact: false }).status, 0);
  const add = (kind, data) => require("../../scripts/story/facts").appendFact(path.join(p.state, "facts.jsonl"), { story: "1", kind, by: "hook", via: "tool", data });
  add("pr", { pr: 1, branch: "feature/x" });
  p.branch("feature/other");
  add("agent-started", { role: "builder", branch: "feature/other" });
  const run = p.start("card-reviewer", { branch: "feature/x" });
  assert.equal(run.status, 0, run.stderr);
  assert.match(p.start("card-reviewer", { branch: "feature/other" }).stderr, /brief names feature\/other, built fact says feature\/x/);
});

// ---------- base branch aliases (security review round 1, F1)

for (const alias of ["refs/heads/main", "heads/main", "refs/heads/MAIN"]) {
  test(`the base named as ${alias} is refused at the start, and a recorded alias approves nothing at the stop`, T, (t) => {
    const p = built(t);
    const mainTip = gitIn(p.main, "rev-parse", "main").trim();
    p.green(mainTip);
    const run = p.start("card-reviewer", { branch: alias });
    assert.equal(run.status, 2, `${alias}: ${run.stderr}`);
    assert.match(run.stderr, /^Blocked: /m);
    require("../../scripts/story/facts").appendFact(path.join(p.state, "facts.jsonl"), { story: "1", kind: "agent-started", by: "hook", via: "tool", data: { role: "card-reviewer", branch: alias } });
    assert.equal(p.approve("card-reviewer", mainTip).status, 0);
    assert.equal(p.factsOf("approved").length, 0, "the base's tip never approves a story");
  });
}
// #715 rows 1-5 (docs/features/reviews-and-building.md): the start reads no check state at all
test("#715 row 1: a card-reviewer starts on a built story with no checks.json; agent-started carries the full head", T, (t) => {
  const p = built(t);
  assert.equal(p.read(p.checks()), null); assert.equal(p.start("card-reviewer").status, 0);
  assert.equal(p.startedHeads().at(-1), p.head());
});
test("#715 row 2: a security-reviewer starts on a built story with no green, with and without a Lens", T, (t) => {
  const p = built(t);
  for (const lens of [undefined, "performance"]) assert.equal(p.start("security-reviewer", { lens }).status, 0, String(lens));
  assert.deepEqual(p.startedHeads().slice(-2), [p.head(), p.head()]);
});
test("#715 row 3: brief branch the base, a protected branch or HEAD (each alias) is refused with today's text, nothing started", T, (t) => {
  const p = built(t);
  for (const branch of ["main", "HEAD", "heads/main", "refs/heads/MAIN"]) {
    const run = p.start("card-reviewer", { branch });
    assert.equal(run.status, 2, `${branch}: ${run.stderr}`);
    assert.match(run.stderr, /brief names \S+, the base, a protected branch or HEAD/);
  }
  assert.equal(p.factsOf("agent-started").filter((one) => one.data.role === "card-reviewer").length, 0);
});
test("#715 row 4: a brief branch other than the built fact's is refused naming both, with no green asked", T, (t) => {
  const p = built(t);
  p.branch("feature/other");
  assert.match(p.start("card-reviewer", { branch: "feature/other" }).stderr, /brief names feature\/other, built fact says feature\/x/);
});
for (const name of ["bad JSON", "a folder"]) {
  test(`#715 row 5: checks.json as ${name}: the start is allowed, no hook-failed fact, the file stays in place`, T, (t) => {
    const p = built(t);
    fs.mkdirSync(p.trust, { recursive: true });
    if (name === "a folder") fs.mkdirSync(p.checks()); else fs.writeFileSync(p.checks(), "{ not json é");
    const before = fs.readdirSync(p.trust).sort();
    assert.equal(p.start("card-reviewer").status, 0);
    assert.equal(p.allFacts().filter((one) => one.kind === "hook-failed").length, 0);
    assert.deepEqual(fs.readdirSync(p.trust).sort(), before);
  });
}
