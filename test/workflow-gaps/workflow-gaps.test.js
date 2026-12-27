// #1121 (docs/specs/workflow-gaps-2012.md, rules R1-R5, journey workflow-gaps): five gaps met on 20-12, one test per rule, the failure
// paths beside it. Temp projects with spaces and non-ASCII letters (the shared fixtures), real hooks and CLIs, fake gh and a fake codex
// run by node; every child ends before its call returns. Choices of these tests (the spec leaves them open), for the builder to take or
// to settle with the spec's author:
//   - R1: the card's rules text (`story card rules builder`) is what the builder reads; the switch is read from the real command's own
//     clone key; no agent or rule text names the profile key `builderCheckOn` (R1: a text names no profile key).
//   - R2: story 11 (parent 10) on one branch with the parent's agreed spec (aaa-parent.md) and its own draft (zzz-own.md); the
//     parent's file sorts first, which is the order that picks the wrong file today.
//   - R3: stories here are 2 (main) and 3 (its part B; the sibling's tests and code are on the branch first); part B's test-writer reports
//     `tests-written` for a later tests-only commit with failing=1 (the line's own claim; no lane is run). The refact of story 2 reads
//     the evidence rows of its part 3 and records the fact on story 3. Open: the reverse (refact of a part finding its parent's rows).
//   - R4: a refusal names the call log (`call log` or `call-log`) and `trickster verdict`; a line older than the old 30 s window still
//     counts while its agent runs; a resumed reviewer's call carries an agent id and no agent type.
//   - R5: the story's branch is checked out in its own worktree; both heads are two different sha tokens (7 to 40 hex) in the refusal.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, gitIn, templateSet } = require("../helpers/project");
const { parallel } = require("../helpers/parallel-builds");
const { NAMES } = require("../helpers/ci-clock");
const { gating } = require("../helpers/review-gate");
const { inbox, story } = require("../helpers/inbox-work");
const { readySpec, critic, hash8, VALUES } = require("../helpers/spec-ready");
const { branchOf, report, stopOf, evidence, refact } = require("../helpers/fact-refusals");
const { fixture } = require("../helpers/codex");
const { put, read } = require("../helpers/lanes");

const templates = templateSet(); // the git fixture built once per file
test.after(() => { try { templates.check(); } finally { templates.dispose(); } });
const say = (run) => `${run.stdout}\n${run.stderr}`;
const GUARD = path.join(ROOT, "scripts", "hooks", "fact-guard.js");

// ---------- R1: one reader decides where builders check ----------
test("R1: after work --checks github the builder's card says GitHub; default says this PC; no agent text names the profile key", { timeout: 300000 }, (t) => {
  const p = parallel(t, { template: templates, prGate: { ci: "github", requiredChecks: NAMES }, work: { profiles: { normal: { builderCheck: "touched" } } } });
  const set = p.run("work", ["--checks", "github"]);
  assert.equal(set.status, 0, p.say(set));
  assert.match(set.stdout, /^checks: github \(clone\)$/m);
  const card = p.run("story", ["card", "rules", "builder"]);
  assert.equal(card.status, 0, p.say(card));
  assert.match(card.stdout, /On GitHub through a draft PR/);
  assert.equal(p.run("work", ["--checks", "default"]).status, 0);
  assert.match(p.run("story", ["card", "rules", "builder"]).stdout, /On the PC:/, "nothing set is this PC (#1260)");
  for (const file of ["agents/builder.md", "skills/orchestrate/job-card.md", "rules/feature-spec.md", "skills/feature-build/SKILL.md"])
    assert.doesNotMatch(fs.readFileSync(path.join(ROOT, file), "utf8"), /builderCheckOn/, `${file} names a profile key: the card says where`);
});

// ---------- R2: a story's own spec before its parent's ----------
const OWNER = new RegExp(`^Owner: agreed \\d\\d-\\d\\d, values ${hash8(VALUES)}, main [0-9a-f]{9}$`, "m");
function twoSpecs(t) {
  const link = { branch: "feature/a-gaps" };
  const p = inbox(t, [story(10, { kind: "feature", link }), story(11, { kind: "feature", parent: 10, link })]);
  p.git("worktree", "add", "-q", "-b", "feature/a-gaps", path.join(p.dir, "wt gaps é"));
  const mine = { branch: "feature/a-gaps", critique: true };
  const draft = readySpec(p, 10, { ...mine, file: "aaa-parent.md", critique: false });
  assert.equal(critic(p, draft, { id: 10 }).status, 0);
  readySpec(p, 10, { ...mine, file: "aaa-parent.md", at: draft.sha.slice(0, 9) }); // the parent's spec is agreed
  p.own = readySpec(p, 11, { ...mine, file: "zzz-own.md", critique: false }); // the story's own draft, no critic fact yet
  p.wtOf = () => gitIn(p.main, "worktree", "list", "--porcelain").split("\n").find((line) => /gaps/.test(line)).slice(9);
  return p;
}
test("R2: spec-ready judges the story's own draft, never the parent's agreed spec", { timeout: 300000 }, (t) => {
  const p = twoSpecs(t);
  const done = p.cli(["spec-ready", "11"]);
  assert.equal(done.status, 1, say(done));
  assert.match(say(done), /zzz-own\.md/, "the own draft is the one judged");
  assert.doesNotMatch(say(done), /the spec is ready/);
});
test("R2: --agreed refuses a draft with no critic fact and writes nothing; once criticised it writes the own file, never the parent's", { timeout: 300000 }, (t) => {
  const p = twoSpecs(t);
  const before = gitIn(p.wtOf(), "rev-parse", "HEAD").trim();
  const done = p.cli(["spec-ready", "11", "--agreed"]);
  assert.equal(done.status, 1, say(done));
  assert.match(say(done), /zzz-own\.md/);
  assert.equal(gitIn(p.wtOf(), "rev-parse", "HEAD").trim(), before, "no commit");
  assert.equal(p.facts().split("\n").filter(Boolean).map(JSON.parse).filter((one) => one.kind === "spec-agreed").length, 0, "no fact");
  assert.equal(critic(p, p.own, { id: 11 }).status, 0);
  readySpec(p, 11, { branch: "feature/a-gaps", file: "zzz-own.md", at: p.own.sha.slice(0, 9), owner: null });
  const parent = fs.readFileSync(path.join(p.wtOf(), "docs/specs/aaa-parent.md"), "utf8");
  const agreed = p.cli(["spec-ready", "11", "--agreed"]);
  assert.equal(agreed.status, 0, say(agreed));
  assert.match(fs.readFileSync(path.join(p.wtOf(), "docs/specs/zzz-own.md"), "utf8"), OWNER);
  assert.equal(fs.readFileSync(path.join(p.wtOf(), "docs/specs/aaa-parent.md"), "utf8"), parent, "the parent's spec is not rewritten");
  const facts = p.facts().split("\n").filter(Boolean).map(JSON.parse).filter((one) => one.kind === "spec-agreed");
  assert.deepEqual(facts.map((one) => one.data.spec), ["docs/specs/zzz-own.md"]);
});

// ---------- R3: a part's tests-first commit after a sibling's code ----------
const WRITTEN = (sha, branch = "feature/s") => report(`branch=${branch} commit=${sha} failing=1`);
/** feature/s: part 11's tests, its code, then a tests-only commit of part 12; story 12 is a part of 10; its test-writer starts on that branch */
function parts(t, last = [["A/b.test.js", "Tests first: part 12 (failing)"]]) {
  const p = gating(t);
  assert.equal(p.run("story", ["add", "Part main é", "--kind", "chore"], { cwd: p.main }).status, 0); // story 2
  assert.equal(p.run("story", ["add", "Part B é", "--kind", "chore"], { cwd: p.main }).status, 0); // story 3
  p.shas = branchOf(p, "feature/s", [["A/a.test.js", "Tests first: part A (failing)"], ["src/a.js", "Part A code"], ...last]);
  assert.equal(p.start("test-writer", { story: 3, branch: "feature/s" }).status, 0);
  return p;
}
test("R3: a tests-only Tests first: commit after a sibling's code is recorded as tests-written for its part; a code commit passed off as one is not", { timeout: 300000 }, (t) => {
  const p = parts(t);
  const done = stopOf(p, WRITTEN(p.shas[2]), "tw-part", "test-writer");
  assert.equal(done.status, 0, done.stderr);
  assert.deepEqual(p.factsOf("tests-written", 3).map((one) => one.data.commit), [p.shas[2]]);
  const bad = parts(t, [["src/sneak.js", "Tests first: part 12 (failing)"]]); // a code commit passed off as tests: nothing recorded, the line stays as evidence
  stopOf(bad, WRITTEN(bad.shas[2]), "tw-sneak", "test-writer");
  assert.equal(bad.factsOf("tests-written", 3).length, 0);
  assert.ok(evidence(bad).length > 0, "the refused line stays as evidence");
});
test("R3: story refact of the main story records the part's evidence line once its branch exists", { timeout: 300000 }, (t) => {
  const p = gating(t);
  assert.equal(p.run("story", ["add", "Part main é", "--kind", "chore"], { cwd: p.main }).status, 0);
  assert.equal(p.run("story", ["add", "Part B é", "--kind", "chore"], { cwd: p.main }).status, 0);
  const shas = branchOf(p, "feature/s2", [["A/a.test.js", "Tests first: part A (failing)"], ["src/a.js", "Part A code"], ["A/b.test.js", "Tests first: part 12 (failing)"]]);
  assert.equal(p.start("test-writer", { story: 3, branch: "feature/s" }).status, 0); // feature/s is missing: the line is refused, its evidence kept
  stopOf(p, WRITTEN(shas[2]), "tw-later", "test-writer");
  p.branch("feature/s", shas[2]);
  assert.equal(p.factsOf("tests-written", 3).length, 0);
  const done = refact(p, ["3"]);
  assert.equal(done.status, 0, say(done));
  assert.deepEqual(p.factsOf("tests-written", 3).map((one) => [one.via, one.data.commit]), [["refact", shas[2]]]);
});
test("R3: the merge gate counts that commit for its story, and not a code commit", { timeout: 300000 }, (t) => {
  const { branchCommits, checkFeatureTests } = require("../../scripts/checks/feature-tests");
  const check = (p, sha) => {
    const store = require("../../scripts/story/store").openStore(p.main);
    return checkFeatureTests({ story: { id: 3, kind: "feature" }, config: store.config, commits: branchCommits(p.main, store, "feature/s"),
      fact: { data: { branch: "feature/s", commit: sha } }, factCommit: sha, branch: "feature/s" });
  };
  const good = parts(t);
  assert.deepEqual(check(good, good.shas[2]), []);
  const bad = parts(t, [["src/sneak.js", "Tests first: part 12 (failing)"]]);
  assert.notDeepEqual(check(bad, bad.shas[2]), []);
});

// ---------- R4: a verdict call that arrives ----------
const log = (p, row) => fs.appendFileSync(path.join(p.state, "hook-calls.jsonl"), `${JSON.stringify({ cwd: p.main, cmd: null, ...row })}\n`);
function reviewer(p, role, agentId) {
  assert.equal(p.start(role).status, 0);
  assert.equal(p.hook({ hook_event_name: "SubagentStart", agent_type: `trickster:${role}`, agent_id: agentId }).status, 0);
}
test("R4: a verdict call with no call-log line is refused naming the call log and what to run, and records nothing", { timeout: 300000 }, (t) => {
  const p = gating(t);
  reviewer(p, "security-reviewer", "sec-1"); // the agent runs, but none of its calls was logged
  const done = p.run("verdict", ["APPROVED", "--sha", p.head()], { cwd: p.main });
  assert.notEqual(done.status, 0, say(done));
  assert.match(done.stderr, /call[- ]log/i);
  assert.match(done.stderr, /trickster verdict/);
  assert.equal(p.verdicts().length, 0);
});
test("R4: a resumed reviewer's call (an agent id, no agent type) is logged under its role and records its verdict", { timeout: 300000 }, (t) => {
  const p = gating(t);
  reviewer(p, "security-reviewer", "sec-r");
  const logged = spawnSync(process.execPath, [GUARD], { input: JSON.stringify({ cwd: p.main, hook_event_name: "PreToolUse", tool_name: "Bash", agent_id: "sec-r",
    tool_input: { command: `trickster verdict APPROVED --sha ${p.head()}` } }), cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 60000, env: { ...process.env, CLAUDE_PROJECT_DIR: p.main } });
  assert.equal(logged.status, 0, logged.stderr);
  const done = p.run("verdict", ["APPROVED", "--sha", p.head()], { cwd: p.main });
  assert.equal(done.status, 0, say(done));
  assert.deepEqual(p.verdicts().map((one) => [one.data.role, one.data.agentId, one.data.verdict]), [["security-reviewer", "sec-r", "APPROVED"]]);
});
test("R4: a call-log line stays as long as its agent runs, past the old 30 second window", { timeout: 300000 }, (t) => {
  const p = gating(t);
  reviewer(p, "card-reviewer", "card-9");
  log(p, { at: new Date(Date.now() - 5 * 60000).toISOString(), agent: "card-reviewer", from: "trickster", agentId: "card-9", verdict: `trickster verdict APPROVED --sha ${p.head()}` });
  const done = p.run("verdict", ["APPROVED", "--sha", p.head()], { cwd: p.main });
  assert.equal(done.status, 0, say(done));
  assert.deepEqual(p.verdicts().map((one) => one.data.agentId), ["card-9"]);
});

// ---------- R5: collect leaves the commits on the story's branch ----------
function collected(t) {
  const p = fixture(t, true, "dirty");
  // a faked idle 20-CPU machine: the heavy-slot check must not refuse on the real machine's load
  const fake = path.join(ROOT, "test", "helpers", "fake-cpu.js").split(path.sep).join("/");
  p.env = { ...p.env, NODE_OPTIONS: `${process.env.NODE_OPTIONS || ""} --require "${fake}"`.trim(), FAKE_CPUS: "20/20", FAKE_BUSY: "10", TRICKSTER_SAMPLE_MS: "0" };
  const ran = p.run(["run", "1"]); assert.equal(ran.status, 0, ran.stderr);
  p.job = () => read(path.join(p.store.dir, "codex/1.json"));
  p.mine = path.join(p.dir, "story wt é");
  p.git("worktree", "add", "-q", p.mine, p.job().branch);
  p.heads = () => ({ story: gitIn(p.mine, "rev-parse", "HEAD").trim(), job: gitIn(p.job().worktree, "rev-parse", "HEAD").trim() });
  return p;
}
const refused = (p, run, ...heads) => {
  assert.equal(run.status, 1, say(run));
  for (const head of heads) assert.ok(run.stderr.includes(head.slice(0, 7)), `names ${head.slice(0, 7)}: ${run.stderr}`);
  assert.equal(p.job().state, "done", "the record stays done");
  assert.ok(fs.existsSync(p.job().worktree), "the job clone is kept");
};
test("R5: collect fast-forwards the story's branch in the checkout that holds it, a clean tree, nothing pushed", { timeout: 300000 }, (t) => {
  const p = collected(t), before = p.heads().story;
  const done = p.run(["collect", "1", "--yes"], 240000);
  assert.equal(done.status, 0, say(done));
  const head = p.job().head;
  assert.notEqual(head, before);
  assert.equal(gitIn(p.mine, "rev-parse", "HEAD").trim(), head, "the story's checkout is at the job's head");
  assert.match(fs.readFileSync(path.join(p.mine, "value.js"), "utf8"), /42/);
  assert.equal(gitIn(p.mine, "status", "--porcelain").trim(), "");
});
test("R5: a story branch that moved on after the job started refuses with both heads, the job clone kept", { timeout: 300000 }, (t) => {
  const p = collected(t);
  put(p.mine, "value.js", "module.exports = 7;\n"); gitIn(p.mine, "add", "-A"); gitIn(p.mine, "commit", "-qm", "story moves"); // a file the job changes too (#1283)
  const { story, job } = p.heads();
  const run = p.run(["collect", "1", "--yes"], 240000);
  refused(p, run, story, job);
  assert.match(run.stderr, /both changed: value\.js/);
  assert.equal(gitIn(p.mine, "rev-parse", "HEAD").trim(), story, "never force-moved");
});
test("R5: a dirty story checkout refuses with both heads and changes nothing", { timeout: 300000 }, (t) => {
  const p = collected(t);
  fs.appendFileSync(path.join(p.mine, ".gitattributes"), "# dirty\n");
  const { story, job } = p.heads();
  refused(p, p.run(["collect", "1", "--yes"], 240000), story, job);
  assert.equal(gitIn(p.mine, "rev-parse", "HEAD").trim(), story);
});
test("R5: a running agent on the story blocks the fast-forward, the branch does not move", { timeout: 300000 }, (t) => {
  const p = collected(t);
  fs.writeFileSync(path.join(p.store.dir, "agents-active.json"), JSON.stringify([{ role: "reviewer", job: "#1 the story", since: new Date().toISOString(), agentId: "rev-1" }]));
  const { story, job } = p.heads();
  const run = p.run(["collect", "1", "--yes"], 240000);
  refused(p, run, story, job);
  assert.match(run.stderr, /agent/i);
  assert.equal(gitIn(p.mine, "rev-parse", "HEAD").trim(), story, "never moved under the running agent");
});
