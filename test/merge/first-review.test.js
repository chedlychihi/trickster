// #1307 part C (docs/specs/trial-finds.md, values 1 to 4, journey review): where the profile's review is `one` or `risky`, a
// PR merges only with a reviewer's approval of its head, from the first change on. Real merge (fake gh, a bare remote);
// verdicts and accepts are facts written straight into the store. The fixture's own default is `review: "none"`.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gitIn, templateSet } = require("../helpers/project");
const { read, put } = require("../helpers/ship");
const { agentFile, FILE, ENTRY } = require("../helpers/own-agents");
const { gating } = require("../helpers/merge-gate");
const { train } = require("../helpers/merge-train");
const { routeOf } = require("../helpers/review-hook");
const { cli } = require("../helpers/switch");

const T = { timeout: 300000 };
const templates = templateSet(); // the git fixture built once per file (#711)
test.after(() => { templates.check(); templates.dispose(); });
const say = (run) => `${run.stdout}\n${run.stderr}`;
const needs = (sha) => `PR #1: #1 needs the card-reviewer's APPROVED at ${sha.slice(0, 7)}: trickster next 1`;
const ONE = { prGate: { profiles: { standard: { review: "one" } } } };

const record = (p, kind, by, data, extra = {}) => fs.appendFileSync(path.join(p.state, "facts.jsonl"),
  `${JSON.stringify({ ts: new Date().toISOString(), story: 1, kind, by, ...extra, data })}\n`);
const approve = (p, sha) => record(p, "verdict", "hook", { role: "card-reviewer", verdict: "APPROVED", sha });
const accept = (p, data) => record(p, "approved", "you", data, { via: "forced" });

/** PR #1 of feature/x with `files`; `story`: story #1 linked to the branch. p.sha is the published head */
function pr(t, { files = { "A/input.txt": "two" }, story = true, extra = ONE } = {}) {
  const p = gating(t, { ...extra, template: templates });
  for (const [file, text] of Object.entries(files)) p.commit(file, text);
  if (story) assert.equal(p.run("story", ["add", "A change", "--kind", "other", "--branch", "feature/x"], { cwd: p.main }).status, 0);
  p.sha = p.publish();
  return p;
}
function refused(p, text, run = p.merge()) {
  assert.equal(run.status, 1, say(run));
  assert.ok(say(run).includes(text), say(run));
  assert.equal(p.merged(), false, "pr merge never called");
}
function merges(p) {
  const run = p.merge();
  assert.equal(run.status, 0, say(run));
  assert.equal(p.merged(), true);
  return run;
}
const baseMovedIn = (p) => {
  p.onBase("B/other.txt", "base moved\n");
  gitIn(p.wt, "merge", "-q", "--no-edit", "main");
  return p.publish();
};
/** one line of `text` that names every word */
const names = (text, ...words) => assert.ok(text.split(/\r?\n/).some((line) => words.every((word) => line.includes(word))), `no line names ${words.join(" and ")}:\n${text}`);
/** `next 1` and the last line ship prints each name `roles` for the head */
function saidBy(p, ...roles) {
  const next = p.run("next", ["1"], { cwd: p.main });
  assert.equal(next.status, 0, say(next));
  const ship = p.run("ship", p.args);
  assert.equal(ship.status, 0, say(ship));
  names(next.stdout, p.sha.slice(0, 7), ...roles);
  names(ship.stdout.trim().split(/\r?\n/).at(-1), p.sha.slice(0, 7), ...roles);
}
const autoOn = (p) => assert.equal(cli(["switch", "autoMerge", "on"], p.wt, { ...p.env, TRICKSTER_AGENT: "" }).status, 0);
/** the PR as GitHub shows one without a story: `over` sets its fields */
const shownAs = (p, over) => fs.writeFileSync(p.file, JSON.stringify(read(p.file).map((one) => ({ ...one, ...over }))));

test("a first change nobody reviewed is refused at the merge, naming trickster next", T, (t) => {
  const p = pr(t);
  refused(p, needs(p.sha));
});

test("trickster next and ship's last line name the card-reviewer and the head", T, (t) => {
  saidBy(pr(t), "card-reviewer");
});

test("an approval at an older head is refused after a code change, and passes with only the base merged in since", T, (t) => {
  const p = pr(t);
  approve(p, p.sha);
  p.commit("A/input.txt", "three");
  const changed = p.publish();
  refused(p, `needs the card-reviewer's APPROVED at ${changed.slice(0, 7)}`);
  approve(p, changed);
  baseMovedIn(p);
  merges(p);
});

test("a long documents-only change nobody reviewed is refused", T, (t) => {
  const p = pr(t, { files: { "docs/notes.md": Array.from({ length: 200 }, (_, i) => `line ${i}`).join("\n") } });
  refused(p, needs(p.sha));
});

test("the owner's accept without a commit does not count", T, (t) => {
  const p = pr(t);
  accept(p, {});
  refused(p, needs(p.sha));
});

test("the owner's accept of an older head does not count after a code change", T, (t) => {
  const p = pr(t);
  accept(p, { sha: p.sha });
  p.commit("A/input.txt", "three");
  refused(p, needs(p.publish()));
});

test("the owner's accept counts at its own commit", T, (t) => {
  const p = pr(t);
  accept(p, { sha: p.sha });
  merges(p);
});

/** the owner's accept as typed, through the command that stores it */
const typed = (p, sha) => p.run("story", ["fact", "1", "approved", "--data", JSON.stringify({ sha }), "--force", "seen"], { cwd: p.main, env: { ...p.env, TRICKSTER_AGENT: "" } });

test("the owner's accept by the short sha a refusal prints still counts once the base is merged in", T, (t) => {
  const p = pr(t);
  const done = typed(p, p.sha.slice(0, 7));
  assert.equal(done.status, 0, say(done));
  baseMovedIn(p);
  merges(p);
});

test("an accept naming no commit is refused when it is typed", T, (t) => {
  const done = typed(pr(t), "0000000");
  assert.equal(done.status, 1, say(done));
  assert.match(say(done), /0000000 names no commit here, or more than one: give the full sha/);
});

test("a fork's README typo without a story merges, saying nobody reviewed this", T, (t) => {
  const p = pr(t, { files: { "README.md": "a typo fixed\n" }, story: false });
  shownAs(p, { isCrossRepository: true });
  assert.match(say(merges(p)), /nobody reviewed this/);
});

test("the story-less refusal gives a command that runs as printed", T, (t) => {
  const p = pr(t, { story: false });
  shownAs(p, { title: "A change; $(x) \"q\"" });
  refused(p, "trickster story add \"A change x q\" --branch feature/x, then trickster next");
  const added = p.run("story", ["add", "A change x q", "--branch", "feature/x"], { cwd: p.main });
  assert.equal(added.status, 0, say(added));
  refused(p, needs(p.sha));
});

test("only one named story's steps read the diff for who is owed, never a list of steps", T, (t) => {
  const p = pr(t);
  record(p, "built", "hook", { branch: "feature/x", commit: p.sha });
  const asked = t.mock.method(require("../../scripts/ship/review-refusal"), "owed", () => null);
  const store = require("../../scripts/story/store").openStore(p.main), Plan = require("../../scripts/story/steps-plan");
  Plan.stepsOf(store);
  assert.equal(asked.mock.callCount(), 0);
  Plan.stepsOf(store, { only: 1 });
  assert.equal(asked.mock.callCount(), 1);
});

test("next --json stays JSON beside a report agent that did not run", T, (t) => {
  const p = pr(t);
  const config = read(path.join(p.main, "trickster.config.json"));
  put(p.main, "trickster.config.json", JSON.stringify({ ...config, extensions: [{ ...ENTRY, result: "report" }] }));
  put(p.main, FILE, agentFile());
  p.git("add", "-A"); p.git("commit", "-qm", "base: own agent"); p.git("push", "-q", "origin", "main");
  const run = p.run("next", ["1", "--json"], { cwd: p.main });
  assert.equal(run.status, 0, say(run));
  assert.doesNotThrow(() => JSON.parse(run.stdout), run.stdout);
});

test("the owner's accept counts with only the base merged in since", T, (t) => {
  const p = pr(t);
  accept(p, { sha: p.sha });
  baseMovedIn(p);
  merges(p);
});

test("review none merges with no verdict, as today", T, (t) => {
  merges(pr(t, { extra: {} }));
});

test("--auto refuses a change nobody reviewed with merge's words", T, (t) => {
  const p = pr(t);
  autoOn(p);
  refused(p, needs(p.sha), p.run("merge", ["1", "--auto"]));
});

test("a train leaves out a PR nobody reviewed, with merge's words", T, (t) => {
  const p = train(t, [{ story: { approved: false } }], { ...ONE, template: templates });
  const run = p.train();
  assert.ok(say(run).includes("needs the card-reviewer's APPROVED at"), say(run));
  assert.deepEqual(p.states(), { 1: "OPEN" });
});

test("a PR without a story on a work branch of this repository is refused with the story add line", T, (t) => {
  refused(pr(t, { story: false }), "trickster story add");
});

test("a fork's PR without a story merges by the plain merge, saying nobody reviewed this; --auto does not merge it", T, (t) => {
  const p = pr(t, { story: false });
  shownAs(p, { isCrossRepository: true, fork: true });
  autoOn(p);
  const auto = p.run("merge", ["1", "--auto"]);
  assert.equal(auto.status, 1, say(auto));
  assert.equal(p.merged(), false);
  assert.match(say(merges(p)), /nobody reviewed this/);
});

test("a bot's PR outside the work prefixes merges by the plain merge, saying nobody reviewed this", T, (t) => {
  const p = pr(t, { story: false });
  shownAs(p, { headRefName: "dependabot/npm/x" });
  assert.match(say(merges(p)), /nobody reviewed this/);
});

test("normal route, a risky file: the refusal, trickster next and ship's last line name both reviewers", T, (t) => {
  const p = pr(t, { files: { "scripts/hooks/x.js": "module.exports = 1;\n" } });
  routeOf(p, 1, "normal");
  const run = p.merge();
  refused(p, needs(p.sha), run);
  assert.ok(say(run).includes("security-reviewer"), say(run));
  saidBy(p, "card-reviewer", "security-reviewer");
});
