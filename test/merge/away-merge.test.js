// #813 (docs/specs/work-profiles.md, values 8-10): what merges while away. `work.awayMerge` (any, train, none) comes from
// the base's config only; away also asks for an approval at the PR head, the autoMerge switch, no config or workflow
// change and the main conversation; an away whose time ran out holds everything. Same fixtures as the merge trains
// (test/helpers/merge-train.js, github-train.js). `train` on both routes: journeys/github-merge-train-frame.test.js #22
// and merge-train-lock.test.js. Each refusal is followed by the one change that lets the same merge through.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, gitIn } = require("../helpers/project");
const { train, say } = require("../helpers/merge-train");
const { gtrain } = require("../helpers/github-train");
const { put, read } = require("../helpers/ship");
const { autoMergeOn } = require("../helpers/switch");

const T = { timeout: 300000 };
const goAway = (p, ms = 3600e3) => { p.git("config", "--local", "trickster.mode", "away"); p.git("config", "--local", "trickster.awayUntil", new Date(Date.now() + ms).toISOString()); };
const comeBack = (p) => { for (const key of ["trickster.mode", "trickster.awayUntil"]) p.git("config", "--local", "--unset", key); };
const autoMerge = autoMergeOn;
const single = (p, number, env = {}) => p.run("merge", [String(number)], { env: { ...p.env, ...env } });
const merges = (p, number) => { const run = single(p, number); assert.equal(run.status, 0, say(run)); assert.equal(p.states()[number], "MERGED"); };
const held = (p, number, why, env) => { const run = single(p, number, env); assert.equal(run.status, 1, `${why}: ${say(run)}`); assert.notEqual(p.states()[number], "MERGED", why); return say(run); };
const openAll = (p) => Object.values(p.states()).every((state) => state !== "MERGED");
const SUBAGENT = { TRICKSTER_AGENT: "builder" };

/** The checkout's config at `dir`, with work.awayMerge set */
function setAwayMerge(dir, value) {
  const file = path.join(dir, "trickster.config.json");
  const raw = JSON.parse(fs.readFileSync(file, "utf8"));
  fs.writeFileSync(file, JSON.stringify({ ...raw, work: { ...raw.work, awayMerge: value } }));
}

/** The base's config says `value` from now on: committed on main and pushed */
const onBase = (p, value) => { setAwayMerge(p.main, value); p.git("add", "trickster.config.json"); p.git("commit", "-qm", `base: awayMerge ${value}`); p.git("push", "-q", "origin", "main"); };

/** One more commit on PR #n's branch, published as GitHub would: new head, green status, approved at it */
function addTo(p, number, file, text) {
  const branch = `feature/pr${number}`;
  gitIn(p.wt, "checkout", "-q", branch);
  put(p.wt, file, text);
  gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", `PR ${number}: ${file}`);
  const sha = gitIn(p.wt, "rev-parse", "HEAD").trim();
  gitIn(p.wt, "push", "-q", "origin", `HEAD:refs/heads/${branch}`);
  gitIn(p.wt, "checkout", "-q", "feature/x");
  p.remoteGit("update-ref", `refs/pull/${number}/head`, sha);
  const list = read(p.file);
  list.find((one) => one.number === number).headRefOid = sha;
  put(p.dir, "github.json", JSON.stringify(list));
  const statuses = read(`${p.file}.statuses`);
  put(p.dir, "github.json.statuses", JSON.stringify({ ...statuses, [sha]: [{ context: "local checks", state: "success" }] }));
  p.fact(number, "approved", "reviewer", { sha });
}

/** A workflow or config PR is strict whoever merges it: with the security review at its head, only away can hold it */
const secure = (p, number) => p.fact(number, "verdict", "security-reviewer", { role: "security-reviewer", verdict: "APPROVED", sha: read(p.file).find((one) => one.number === number).headRefOid });

test("away, any (the default): merge <pr> needs trickster.autoMerge, an approval at the head and the main conversation, then merges", T, (t) => {
  const p = train(t, [{ story: { approved: false } }]);
  goAway(p);
  p.fact(1, "approved", "reviewer", { sha: p.heads[0] });
  held(p, 1, "without the autoMerge switch");
  autoMerge(p);
  held(p, 1, "for a subagent", SUBAGENT);
  addTo(p, 1, "A/more.txt", "after the review\n");
  const facts = path.join(p.state, "facts.jsonl");
  const approvedAt = (fact) => fact.kind === "approved" && fact.data.sha !== p.heads[0];
  const all = p.facts();
  fs.writeFileSync(facts, all.filter((one) => !approvedAt(one)).map((one) => `${JSON.stringify(one)}\n`).join(""));
  held(p, 1, "approved at an older head only");
  fs.writeFileSync(facts, all.map((one) => `${JSON.stringify(one)}\n`).join(""));
  merges(p, 1);
});

test("away, any: a config or workflow PR and a hotfix's PR (under Needs you) wait for the owner; the other PRs merge; back, they merge", T, (t) => {
  const p = train(t, [{ files: { ".github/workflows/own.yml": "name: own\n" } }, {}, {}, {}, {}]);
  const config = JSON.parse(fs.readFileSync(path.join(p.main, "trickster.config.json"), "utf8"));
  addTo(p, 2, "trickster.config.json", `${JSON.stringify(config, null, 4)}\n`);
  secure(p, 1);
  secure(p, 2);
  const list = read(path.join(p.state, "stories.json")); // the hotfix skill's own kind: a config extension, written straight
  const setKind = (kind) => { const now = read(path.join(p.state, "stories.json")); now.items.find((one) => one.id === 3).kind = kind; put(p.state, "stories.json", JSON.stringify(now)); };
  const { kind } = list.items.find((one) => one.id === 3);
  setKind("hotfix");
  assert.equal(p.run("story", ["set", "3", "--pr", "3"]).status, 0); // as ship links it
  put(p.state, "view.json", JSON.stringify({ at: new Date().toISOString(), prs: { 3: { state: "OPEN", branch: "feature/pr3" } }, branches: {} }));
  goAway(p);
  autoMerge(p);
  held(p, 1, "a workflow change");
  held(p, 2, "a config change");
  assert.match(held(p, 3, "a hotfix story's PR"), /blocker/i);
  const run = p.train();
  assert.deepEqual(p.states(), { 1: "OPEN", 2: "OPEN", 3: "OPEN", 4: "MERGED", 5: "MERGED" }, say(run));
  const needs = p.run("story", ["status", "--no-file"]).stdout.split("## Needs you")[1] || "";
  assert.match(needs, /\(#3\): merge /); // title first: "merge <title> (PR 3)"
  comeBack(p);
  setKind(kind); // without the extension a hotfix asks for the tests-first fact
  merges(p, 3);
  merges(p, 1);
  merges(p, 2);
});

test("away, local train: it needs autoMerge and the main conversation, and leaves a config or workflow PR out", T, (t) => {
  const p = train(t, [{}, { files: { ".github/workflows/own.yml": "name: own\n" } }]);
  secure(p, 2);
  goAway(p);
  p.train();
  assert.ok(openAll(p), "without trickster.autoMerge");
  autoMerge(p);
  p.train([], SUBAGENT);
  assert.ok(openAll(p), "for a subagent");
  const run = p.train();
  assert.equal(run.status, 0, say(run));
  assert.deepEqual(p.states(), { 1: "MERGED", 2: "OPEN" });
});

test("away, GitHub train: without autoMerge or for a subagent nothing is pushed; then it merges", T, (t) => {
  const p = gtrain(t, [{}, {}]);
  goAway(p);
  p.train();
  assert.deepEqual(p.pushes(), [], "without trickster.autoMerge");
  autoMerge(p);
  p.train([], SUBAGENT);
  assert.deepEqual(p.pushes(), [], "for a subagent");
  const run = p.train();
  assert.equal(run.status, 0, say(run));
  assert.deepEqual(p.facts("merged").map((one) => one.data.pr).sort(), [1, 2]);
});

test("away, none: merge <pr> and the local train are held and name the way out; back, they merge", T, (t) => {
  const p = train(t, [{}, {}], { work: { awayMerge: "none" } });
  goAway(p);
  autoMerge(p);
  assert.match(held(p, 1, "none holds a single merge"), /"back", "stop away" or "normal mode"/);
  p.train();
  assert.ok(openAll(p), "none holds the local train");
  comeBack(p);
  const run = p.train();
  assert.equal(run.status, 0, say(run));
  assert.deepEqual(p.states(), { 1: "MERGED", 2: "MERGED" });
});

test("away, none: the GitHub train is held, nothing pushed; back, it merges", T, (t) => {
  const p = gtrain(t, [{}, {}], { work: { awayMerge: "none" } });
  goAway(p);
  autoMerge(p);
  p.train();
  assert.deepEqual(p.pushes(), []);
  assert.equal(p.mergeCalls().length, 0);
  comeBack(p);
  const run = p.train();
  assert.equal(run.status, 0, say(run));
  assert.deepEqual(p.facts("merged").map((one) => one.data.pr).sort(), [1, 2]);
});

test("away: awayMerge is the base's: a checkout's edit to `any` over a base `none` is held, a base `any` merges whatever the checkout says", T, (t) => {
  const p = train(t, [{}], { work: { awayMerge: "none" } });
  goAway(p);
  autoMerge(p);
  setAwayMerge(p.wt, "any"); // uncommitted, in the checkout merge runs in
  held(p, 1, "an uncommitted `any`");
  gitIn(p.wt, "commit", "-qam", "branch: awayMerge any");
  held(p, 1, "a branch's committed `any`");
  onBase(p, "any");
  setAwayMerge(p.wt, "none");
  merges(p, 1);
});

test("away: an awayMerge value nobody knows holds as `none` does", T, (t) => {
  const p = train(t, [{}]);
  goAway(p);
  autoMerge(p);
  onBase(p, "sometimes");
  held(p, 1, "an unknown value");
  onBase(p, "any");
  merges(p, 1);
});

test("away's time ran out: merge <pr> and the local train wait for the owner's next message, then merge", T, (t) => {
  const p = train(t, [{}, {}]);
  goAway(p, -1000);
  autoMerge(p);
  assert.match(held(p, 1, "time is up"), /Away's time is up/);
  const run = p.train();
  assert.ok(openAll(p), say(run));
  const prompt = spawnSync(process.execPath, [path.join(ROOT, "scripts", "hooks", "guided-collab.js")], { cwd: p.main, input: JSON.stringify({ cwd: p.main, prompt: "ok" }), encoding: "utf8", windowsHide: true, env: { ...p.env, CLAUDE_PROJECT_DIR: p.main }, timeout: 60000 });
  assert.equal(prompt.status, 0, prompt.stderr);
  merges(p, 1);
});
