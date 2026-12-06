// #420 Part 1 (docs/specs/faster-stories.md "Test plan", Part 1; security items A1-A6): a card-reviewer or security-reviewer
// start on a built story is refused (exit 2) unless the head of its branch has a green `trickster check --light` in the
// clone's checks.json; an allowed start records the head; the judge's approval hold writes no `approved` fact without
// that green. Hooks run through stdin as Claude Code runs them; greens come from the real Status writer or a real check.
// Choices of this test (not fixed by the spec): the refusal text names `brief names <b>, built fact says <b2>` for a
// brief branch other than the built one; the finding of a held approval is any `finding` log entry on the story.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gitIn } = require("../helpers/project");
const { check, put } = require("../helpers/lanes");
const { gating } = require("../helpers/review-gate");

const T = { timeout: 180000 };
const BLOCKED = (p, branch = "feature/x") => new RegExp(`^Blocked: #1 head ${p.sha9()} on ${branch.replace("/", "\\/")} has no green \`trickster check --light\`: run \`trickster check --light\` in the worktree, then the reviewers`, "m");
const refused = (p, run, branch) => { assert.equal(run.status, 2, run.stdout + run.stderr); assert.match(run.stderr, BLOCKED(p, branch)); };
const built = (t) => { const p = gating(t); assert.equal(p.build().status, 0); assert.equal(p.factsOf("built").length, 1); return p; };

// ---------- the start: the refusal, the green, the head

test("a card-reviewer start on a built story with no green is refused naming the head and the check to run; a brief-refused problem is left", T, (t) => {
  const p = built(t);
  refused(p, p.start("card-reviewer"));
  assert.equal(p.refusals().length, 1, JSON.stringify(p.item().log));
  assert.match(p.refusals()[0].evidence, /trickster check --light/);
});

test("a green at the head allows the start and records the full head on its agent-started fact", T, (t) => {
  const p = built(t);
  p.green();
  const run = p.start("card-reviewer");
  assert.equal(run.status, 0, run.stderr);
  assert.equal(p.startedHeads().at(-1), p.head());
  assert.equal(p.refusals().length, 0);
});

for (const [role, lens] of [["card-reviewer", "performance"], ["security-reviewer", undefined]]) {
  test(`a ${role}${lens ? ` with Lens: ${lens}` : ""} start with no green is refused too`, T, (t) => {
    const p = built(t);
    refused(p, p.start(role, { lens }));
  });
}

test("ux-reviewer, isolation-reviewer and builder starts are never gated by it", T, (t) => {
  const p = built(t);
  for (const role of ["ux-reviewer", "isolation-reviewer", "builder"]) assert.equal(p.start(role).status, 0, role);
});

// ---------- what counts as green (A1, A2, A3)

test("forged green rows in runs.jsonl (a ship row, a certified check row) with no checks.json entry are refused", T, (t) => {
  const p = built(t);
  p.forge([{ kind: "ship", sha: p.head(), status: "green" }, { kind: "check", sha: p.head(), status: "green", certified: true }]);
  refused(p, p.start("card-reviewer"));
});

test("a green then a red check at the same head is refused", T, (t) => {
  const p = built(t);
  p.green();
  p.red();
  refused(p, p.start("card-reviewer"));
});

test("a green whose sha is a prefix of the head is refused", T, (t) => {
  const p = built(t);
  p.green(p.head().slice(0, 12));
  refused(p, p.start("card-reviewer"));
});

test("a real check on a dirty tree, or with --lane, is no green; a clean --all check is", T, (t) => {
  const p = built(t);
  const run = (...args) => { const done = check(p, args, { env: p.env }); assert.equal(done.status, 0, done.stdout + done.stderr); };
  put(p.wt, "A/dirty.txt", "uncommitted é");
  run("--all");
  refused(p, p.start("card-reviewer"));
  fs.rmSync(path.join(p.wt, "A", "dirty.txt"));
  run("--lane", "A");
  refused(p, p.start("card-reviewer"));
  run("--all");
  assert.equal(p.start("card-reviewer").status, 0);
  assert.equal(p.startedHeads().at(-1), p.head());
});

// ---------- which head: the branch of the brief (A3, A4)

test("brief branch HEAD or main with a green at main's tip is refused", T, (t) => {
  const p = built(t);
  p.green(gitIn(p.main, "rev-parse", "main").trim());
  for (const branch of ["HEAD", "main"]) {
    const run = p.start("card-reviewer", { branch });
    assert.equal(run.status, 2, `${branch}: ${run.stderr}`);
    assert.match(run.stderr, new RegExp(`^Blocked: .*${branch}`, "m"));
  }
});

test("a tag named like the branch never stands for it: the branch head is the one that needs the green", T, (t) => {
  const p = built(t);
  p.green(gitIn(p.main, "rev-parse", "main").trim());
  gitIn(p.main, "tag", "feature/x", "main");
  refused(p, p.start("card-reviewer"));
});

test("a brief branch other than the built fact's is refused naming both, even with a green at its head", T, (t) => {
  const p = built(t);
  p.branch("feature/other");
  p.green();
  const run = p.start("card-reviewer", { branch: "feature/other" });
  assert.equal(run.status, 2, run.stderr);
  assert.match(run.stderr, /brief names feature\/other, built fact says feature\/x/);
});

test("no brief branch: the builder's agent-started branch decides, and with no green the start is refused", T, (t) => {
  const p = built(t);
  refused(p, p.start("card-reviewer", { text: "Review the finished work of story #1 (no branch named)." }));
});

test("brief branch nope: the start is allowed; its APPROVED at the real head with no green is a finding, no approved fact (guard)", T, (t) => {
  const p = built(t);
  assert.equal(p.start("card-reviewer", { branch: "nope" }).status, 0);
  assert.equal(p.approve().status, 0);
  assert.equal(p.factsOf("approved").length, 0);
  assert.ok(p.findings().length > 0, JSON.stringify(p.item().log));
});

// ---------- what triggers it (A5)

test("a builder stopped DONE_WITH_CONCERNS (no built fact) triggers the gate", T, (t) => {
  const p = gating(t);
  assert.equal(p.build({ fact: false }).status, 0);
  assert.equal(p.factsOf("built").length, 0);
  refused(p, p.start("card-reviewer"));
});

test("a built fact under the clone ref a-1 triggers it; a brief naming another story id is judged on that story only", T, (t) => {
  const p = gating(t);
  p.cloneLetter();
  assert.equal(p.story(["add", "Another é", "--kind", "chore"]).status, 0);
  require("../../scripts/story/facts").appendFact(path.join(p.state, "facts.jsonl"), { story: "a-1", kind: "built", by: "hook", via: "tool", data: { branch: "feature/x", commit: p.head() } });
  require("../../scripts/story/store").openStore(p.main).reconcile();
  refused(p, p.start("card-reviewer"));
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
  assert.match(run.stderr, /brief names feature\/other, built fact says feature\/x/);
});

// ---------- checks.json unreadable or missing (A6)

for (const [name, make] of [["bad JSON", (file) => fs.writeFileSync(file, "{ not json é")], ["a folder", (file) => fs.mkdirSync(file, { recursive: true })]]) {
  test(`checks.json as ${name}: the start is allowed, a hook-failed fact names the file, the file stays in place`, T, (t) => {
    const p = built(t);
    fs.mkdirSync(p.trust, { recursive: true });
    make(p.checks());
    const before = fs.readdirSync(p.trust).sort();
    const run = p.start("card-reviewer");
    assert.equal(run.status, 0, run.stderr);
    assert.ok(p.allFacts().some((one) => one.kind === "hook-failed" && /checks\.json/.test(one.data.error)), "a hook-failed fact naming the file");
    assert.deepEqual(fs.readdirSync(p.trust).sort(), before, "nothing moved aside");
    assert.equal(fs.statSync(p.checks()).isDirectory(), name === "a folder");
  });
}

test("a missing checks.json is no green: refused", T, (t) => {
  const p = built(t);
  assert.equal(p.read(p.checks()), null);
  refused(p, p.start("card-reviewer"));
});

// ---------- the stop: the judge's approval hold

test("an APPROVED at a head with a green records the approved fact (guard); the same after a later red at that head records none, only a finding", T, (t) => {
  const p = built(t);
  p.green();
  assert.equal(p.start("card-reviewer").status, 0);
  assert.equal(p.approve().status, 0);
  assert.equal(p.factsOf("approved").length, 1, "the green approves");
  const q = built(t);
  q.green();
  assert.equal(q.start("card-reviewer").status, 0);
  q.red();
  assert.equal(q.approve().status, 0);
  assert.equal(q.factsOf("approved").length, 0);
  assert.ok(q.findings().length > 0, JSON.stringify(q.item().log));
});

test("an APPROVED stop on a built story with checks.json unreadable is a finding, no approved fact", T, (t) => {
  const p = built(t);
  fs.mkdirSync(p.trust, { recursive: true });
  fs.writeFileSync(p.checks(), "{ not json é");
  assert.equal(p.start("card-reviewer").status, 0);
  assert.equal(p.approve().status, 0);
  assert.equal(p.factsOf("approved").length, 0);
  assert.ok(p.findings().length > 0, JSON.stringify(p.item().log));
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
// #715 rows 1-5 (docs/specs/reviews-beside-check.md): the start reads no check state at all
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
