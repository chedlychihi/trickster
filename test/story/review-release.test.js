// #715 (docs/features/reviews-and-building.md, Test plan rows 6-21 and the rules): the local route. A reviewer's APPROVED counts
// only when `trickster check` is green at its full sha; before that it is a held verdict fact, released by a later green.
// Hooks run through stdin as Claude Code runs them; greens come from the real Status writer or a real `check --light`.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { gitIn } = require("../helpers/project");
const { gating } = require("../helpers/review-gate");
const { routeOf } = require("../helpers/review-hook");

const T = { timeout: 240000 };
const built = (t) => { const p = gating(t); assert.equal(p.build().status, 0); return p; };
/** a reviewer start (a green sits there while it starts, so this works before the feature too; it is taken away again: the evidence is each test's own) */
const begin = (p, role = "card-reviewer") => { p.green(); assert.equal(p.start(role).status, 0, `${role} start`); p.red(); };
const held = (p, sha = p.head(), role = "card-reviewer") => new RegExp(`${role}: APPROVED at ${sha.slice(0, 9)} held: .+; it counts when the check is green at that sha`);
const verdicts = (p, verdict = "APPROVED") => p.factsOf("verdict").filter((one) => one.data.verdict === verdict);
/** the APPROVED stays a verdict fact, is held with its log line, writes no finding and no approved fact */
const stays = (p, sha = p.head(), role = "card-reviewer") => {
  assert.ok(verdicts(p).some((one) => one.data.sha === sha && one.data.role === role), "verdict fact kept");
  assert.equal(p.lines(held(p, sha, role)).length, 1, JSON.stringify(p.item().log));
  assert.equal(p.approvals().length, 0);
  assert.equal(p.findings().length, 0);
};

test("#715 row 6: APPROVED at the head with a green already saved writes the approved fact (by hook, with sha), no held line", T, (t) => {
  const p = built(t);
  begin(p); p.green(); assert.equal(p.approve().status, 0);
  assert.equal(verdicts(p).length, 1);
  assert.deepEqual(p.approvals().map((one) => [one.by, one.data.sha]), [["hook", p.head()]]);
  assert.equal(p.lines(/held:/).length, 0);
});

test("#715 row 7: APPROVED with no green keeps its verdict fact and logs it held: no approved, no finding, no round", T, (t) => {
  const p = built(t);
  begin(p); assert.equal(p.approve().status, 0);
  stays(p);
  assert.equal(p.open?.().length ?? 0, 0);
});

test("#715 row 8: then a real green `check --light` at that head writes one approved (by check, with sha) and logs the release", T, (t) => {
  const p = built(t);
  begin(p); p.approve();
  const run = p.light();
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.deepEqual(p.approvals().map((one) => [one.by, one.data.sha]), [["check", p.head()]]);
  assert.equal(p.lines(new RegExp(`approved at ${p.sha9()}: released by the check`)).length, 1);
});

test("#715 row 9: a red check at that head writes no approved; a later green at a new head releases nothing", T, (t) => {
  const p = built(t);
  begin(p); p.approve();
  p.red();
  assert.equal(p.approvals().length, 0);
  p.fix();
  const run = p.light();
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.equal(p.approvals().length, 0, "the old verdict is stale at the new head");
});

const WRONG = { "a prefix of the head": (p) => p.head().slice(0, 12), "the parent": (p) => gitIn(p.wt, "rev-parse", "HEAD~1").trim(), "another branch's head": (p) => gitIn(p.main, "rev-parse", "main").trim() };
for (const [name, pick] of Object.entries(WRONG)) {
  test(`#715 row 10: a green at ${name} never counts: held`, T, (t) => {
    const p = built(t);
    begin(p); p.green(pick(p)); p.approve();
    stays(p);
  });
}

test("#715 row 11: a green, then a red at the same head, then APPROVED is held", T, (t) => {
  const p = built(t);
  begin(p); p.green(); p.red(); p.approve();
  stays(p);
});

for (const name of ["bad JSON", "a folder"]) {
  test(`#715 row 12: checks.json as ${name} at the stop is held with the error, no approved; the file stays`, T, (t) => {
    const p = built(t);
    begin(p);
    fs.rmSync(p.checks(), { force: true, recursive: true });
    if (name === "a folder") fs.mkdirSync(p.checks()); else fs.writeFileSync(p.checks(), "{ not json é");
    p.approve();
    assert.equal(p.approvals().length, 0);
    assert.equal(p.lines(/APPROVED at \w{9} held: .*checks\.json/).length, 1, JSON.stringify(p.item().log));
    assert.equal(fs.statSync(p.checks()).isDirectory(), name === "a folder");
  });
}

test("#715 row 13: APPROVED held, then CHANGES at the same head by the same role, then the green: no approved", T, (t) => {
  const p = built(t);
  begin(p); p.approve();
  p.green(); // only so that the second reviewer's start works before the feature; the CHANGES is the latest verdict at the sha
  p.changes(["src/a.js:1 a problem"]);
  const run = p.light();
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.equal(p.approvals().length, 0);
});

for (const [name, second, expected] of [["card APPROVED held, security APPROVED, green", "APPROVED", 1], ["security missing", null, 0], ["security CHANGES", "CHANGES", 0]]) {
  test(`#715 row 14: risky route, ${name}: ${expected} approved`, T, (t) => {
    const p = built(t);
    routeOf(p, 1, "risky");
    begin(p); p.approve();
    if (second === "APPROVED") { begin(p, "security-reviewer"); p.approve("security-reviewer"); }
    if (second === "CHANGES") { p.green(); p.changes(["src/s.js:2 a security problem"], "security-reviewer"); }
    assert.equal(p.approvals().length, 0, "no green yet");
    const run = p.light();
    assert.equal(run.status, 0, run.stdout + run.stderr);
    assert.deepEqual(p.approvals().map((one) => [one.data.sha]), expected ? [[p.head()]] : []);
  });
}

test("#715 row 15: the check's end and a reviewer's stop settle at once: exactly one approved for the sha", T, async (t) => {
  const p = built(t);
  begin(p); p.green();
  const stop = p.stopLater("card-reviewer", `APPROVED: reviewed é\nProcesses left: none\nverdict: APPROVED sha=${p.head()}`);
  const check = p.lightLater();
  const [a, b] = await Promise.all([stop.done, check.done]);
  assert.equal(a.status, 0, a.out); assert.equal(b.status, 0, b.out);
  assert.deepEqual(p.approvals().map((one) => one.data.sha), [p.head()]);
});

test("#715 row 16: an open round-cap question releases nothing at the green", T, (t) => {
  const p = built(t);
  for (let at = 1; at <= 3; at += 1) { p.green(); p.changes([`src/f${at}.js:${at} problem ${at}`]); if (at < 3) p.fix(); }
  assert.equal(p.open().length, 1, "the question is open");
  p.verdict("card-reviewer", "APPROVED");
  const run = p.light();
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.equal(verdicts(p).length, 1);
  assert.equal(p.approvals().length, 0);
});

test("#715 row 16: a Done story's held APPROVED is released by no green", T, (t) => {
  const p = built(t);
  begin(p); p.approve();
  assert.equal(require("../../scripts/story/store").openStore(p.main).record({ story: "1", kind: "merged", by: "trickster", data: { pr: 101 } }).status, 200);
  assert.equal(require("../../scripts/story/stages").stageOf(p.item()), "done");
  p.light();
  assert.equal(p.approvals().length, 0);
});

test("#715 row 17: forged green rows in runs.jsonl with no checks.json entry are held", T, (t) => {
  const p = built(t);
  begin(p);
  p.forge([{ kind: "ship", sha: p.head(), status: "green" }, { kind: "check", sha: p.head(), status: "green", certified: true }]);
  p.approve();
  stays(p);
});

for (const [name, setup] of [["only a tests-written fact", (p) => assert.equal(p.story(["fact", "1", "tests-written", "--force", "test setup: no tool wrote it", "--by", "test-writer", "--data", JSON.stringify({ branch: "feature/x", commit: p.head(), failing: 2 })]).status, 0)], ["a docs-only branch", (p) => p.commit("docs/notes.md", "notes é")]]) {
  test(`#715 row 18: not built (${name}): APPROVED approves at the stop with its sha, no check asked`, T, (t) => {
    const p = gating(t);
    setup(p); begin(p); p.approve();
    assert.deepEqual(p.approvals().map((one) => [one.by, one.data.sha]), [["hook", p.head()]]);
    assert.equal(p.lines(/held:/).length, 0);
  });
}

test("#715 row 19: Light mode, a code commit, no built fact: APPROVED with no green is held; the green releases it", T, (t) => {
  const p = gating(t);
  p.git("config", "trickster.mode", "Light");
  p.commit("test/app.test.js", "// failing\n", "Tests first: app"); // #973: a chore story with code is tested first
  p.commit("src/app.js", "module.exports = 1;\n", "Add app");
  begin(p); p.approve();
  stays(p);
  const run = p.light();
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.deepEqual(p.approvals().map((one) => [one.by, one.data.sha]), [["check", p.head()]]);
});

test("#715 row 20: a forced approved at the sha never stops the non-forced one", T, (t) => {
  const p = built(t);
  begin(p); p.green();
  p.fact({ kind: "approved", by: "you", via: "forced", data: { sha: p.head() } });
  p.approve();
  assert.deepEqual(p.approvals().map((one) => one.data.sha), [p.head()]);
});

test("#715 row 21: the base's config unreadable (no origin/main ref): the local route decides and no fetch is run", T, (t) => {
  const p = built(t);
  p.baseGate();
  p.git("update-ref", "-d", "refs/remotes/origin/main");
  begin(p); p.green(); p.approve();
  assert.deepEqual(p.approvals().map((one) => one.data.sha), [p.head()]);
  assert.throws(() => p.git("rev-parse", "--verify", "--quiet", "refs/remotes/origin/main"), "origin/main stays absent: nothing fetched");
});

// ---------- rules: settle's conditions one by one (the verdict facts are written directly; settle reads them)
const rules = require("../../scripts/hooks/review-gate");
const settled = (p, by = "check", opts) => {
  assert.equal(typeof rules.settle, "function", "settle exists");
  const store = require("../../scripts/story/store").openStore(p.main);
  rules.settle({ root: p.main, store, now: Date.now() }, 1, p.head(), by, opts);
};
const said = (p, verdict = "APPROVED", role = "card-reviewer") => p.fact({ kind: "verdict", data: { role, verdict, sha: p.head() } });

test("#715 rules: settle writes one approved with the green and none the second time", T, (t) => {
  const p = built(t);
  said(p); p.green(); settled(p); settled(p);
  assert.deepEqual(p.approvals().map((one) => [one.by, one.data.sha]), [["check", p.head()]]);
});

test("#715 rules: settle writes nothing without a green or a verdict, and opts.green (the merge) stands for the green", T, (t) => {
  const p = built(t);
  settled(p); said(p); settled(p);
  assert.equal(p.approvals().length, 0);
  settled(p, "merge", { green: true });
  assert.deepEqual(p.approvals().map((one) => one.by), ["merge"]);
});

test("#715 rules: settle writes nothing after a later CHANGES at the sha, and the risky route needs both verdicts", T, (t) => {
  const p = built(t);
  p.green(); said(p); said(p, "CHANGES"); settled(p);
  assert.equal(p.approvals().length, 0);
  const q = built(t);
  routeOf(q, 1, "risky");
  q.green(); said(q); settled(q);
  assert.equal(q.approvals().length, 0);
  said(q, "APPROVED", "security-reviewer"); settled(q);
  assert.equal(q.approvals().length, 1);
});
