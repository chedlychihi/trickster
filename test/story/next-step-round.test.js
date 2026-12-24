// #1256 Part B, one fix round (Spec value 5): a red run and a CHANGES become one brief after both ended. GitHub is read by
// `trickster doctor` and the watch only; here doctor reads and `next` uses its saved answer. Helper: test/helpers/next-step.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { withoutPlatformNote } = require("../helpers/project");
const { world, put, read: readJson } = require("../helpers/next-step");

const T = { timeout: 240000 };
/** story #1 built by agent b1 of session s1 and shipped at the head, its pull request open with `checks` */
function shipped(p, checks) {
  p.work("two"); p.push();
  p.idle({ agentId: "b1" });
  p.pull(checks(p));
  p.fact(1, "built", { branch: "feature/x", commit: p.head() });
  p.row({ kind: "ship", story: "1", sha: p.head(), status: "green" });
  for (const kind of ["pr", "shipped"]) p.fact(1, kind, { pr: 1, branch: "feature/x" }, 0, "ship");
}
const changes = (p) => p.review("card-reviewer", { verdict: "CHANGES", sha: p.head() });
const read = (p, session = "s1") => { p.doctor(); return p.next(session); };
const calls = (text, role) => text.split("\n").filter((line) => new RegExp(`trickster:${role}\\b|\\b${role}\\b.*\\bb1\\b`).test(line));

test("no fix call while the reviewer runs; then one brief with the failing check and the findings", T, (t) => {
  const p = world(t);
  shipped(p, () => [p.check("fail", "lane ship \u001b[31mred")]);
  const reviewer = p.agent("card-reviewer");
  assert.equal(reviewer.start().status, 0);
  assert.doesNotMatch(read(p), /Start trickster:(builder|ci-fixer)|\bb1\b/);
  reviewer.stop("ran out of time");
  changes(p);
  const said = read(p);
  assert.equal(calls(said, "builder").length, 1, said);
  assert.match(calls(said, "builder")[0], /\bb1\b/, "a message to the builder of this session");
  assert.match(said, /lane ship .*red/);
  assert.match(said, /finding|a problem/i);
  assert.equal(calls(said, "ci-fixer").length, 0, said);
  assert.ok(!said.includes("\u001b"), "control characters of a check name are cleaned");
});

test("another session, after quietMinutes, gets a fresh builder and not a message", T, (t) => {
  const p = world(t);
  shipped(p, () => [p.check("pass")]);
  changes(p);
  p.doctor();
  const said = p.next("s2", { TRICKSTER_HOOK_NOW: String(Date.now() + 30 * 60000) });
  assert.match(said, /Start trickster:builder/);
  assert.doesNotMatch(said, /\bb1\b/);
});

test("red with an APPROVED is a ci-fixer call, ended by its start at this head", T, (t) => {
  const p = world(t);
  shipped(p, () => [p.check("fail")]);
  p.review("card-reviewer", { verdict: "APPROVED", sha: p.head() });
  assert.match(read(p), /"A change" \(#1\).*Start trickster:ci-fixer.*ubuntu-latest/);
  assert.equal(p.agent("ci-fixer").start().status, 0);
  assert.doesNotMatch(p.next(), /Start trickster:ci-fixer/);
});

test("next <id>: names that story's waiting draft, and after the approval and a green check says merge, not review (#1296)", T, (t) => {
  const p = world(t);
  const one = () => { const done = p.run("next", ["1"], { cwd: p.main }); assert.equal(done.status, 0, p.say(done)); return done.stdout; };
  shipped(p, () => [p.check("pass")]);
  p.review("card-reviewer", { verdict: "APPROVED", sha: p.head() });
  p.doctor();
  const approved = one();
  assert.match(approved, /^next: merge it/m);
  assert.doesNotMatch(approved, /review it/);
  const list = path.join(p.state, "stories.json"), saved = fs.readFileSync(list, "utf8"), looked = JSON.parse(saved);
  looked.items[0].stage = "look";
  fs.writeFileSync(list, JSON.stringify(looked));
  const waiting = one();
  assert.match(waiting, /^Yours: look at the picture and say OK/m);
  assert.doesNotMatch(waiting, /say yes to the merge/, "a pending look is not the merge's turn");
  fs.writeFileSync(list, saved);
  const draft = () => put(p.dir, "github.json", JSON.stringify(readJson(path.join(p.dir, "github.json")).map((pr) => ({ ...pr, isDraft: true }))));
  draft();
  p.row({ kind: "ship", story: "1", pr: 1, draft: true, sha: p.head(), status: "green" });
  const asked = p.run("next", ["1", "--json"], { cwd: p.main });
  assert.equal(asked.status, 0, p.say(asked));
  assert.equal(JSON.parse(withoutPlatformNote(asked.stdout)).stories[0].id, 1);
  assert.ok(!p.calls().some((args) => args[0] === "pr" && args[1] === "ready"), "--json opens no draft");
  p.pull([p.check("fail")]);
  draft();
  assert.match(one(), /PR 1 is a draft/);
});
