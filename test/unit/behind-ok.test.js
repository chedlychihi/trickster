// #866 (docs/specs/merge-without-catch-up.md, Test plan 1): the rule of `merge.behindOk: "clean"` as rule tests on the throwaway git
// repo of PR 383 (test/helpers/carry-repo.js: a bare origin and a clone, folders with spaces and non-ASCII letters).
// The module under test, scripts/ship/behind-ok.js, is required inside each test so a missing module fails that test only.
// Choices of these tests (the spec leaves them): behindOk(ctx, { base: "main", head: sha }) with ctx { root, config, state }
// (state: the folder of facts.jsonl, where the streak of `merged` facts with data.behind is read); the module fetches
// origin/<base> itself; { ok: true, files: <count of PR files>, since: <full base sha> } or { ok: false, why }; why names
// the path or rule. A streak is 3 `merged` facts with data.behind true and no green main run read (no gh here).
// Lasting rules (owner rule #869): all of them; nothing here proves only a migration.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { repo, T, lines, manifest } = require("../helpers/carry-repo");

const CONFIG = { branches: { base: "main" }, runtime: { protected: ["src/app.js"] } };
const call = (r, over = {}, config = CONFIG) => require("../../scripts/ship/behind-ok").behindOk(
  { root: r.work, config, state: r.state || r.work }, { base: "main", head: r.H, ...over });
const no = (got, pattern) => { assert.equal(got.ok, false, JSON.stringify(got)); if (pattern) assert.match(got.why, pattern); };
/** a commit on main made by `change(git)` (pushed); back on the PR branch */
const onMainDo = (r, message, change) => {
  r.git("switch", "-q", "main"); change(r.git); r.git("add", "-A"); r.git("commit", "-q", "-m", message);
  r.git("push", "-q", "origin", "main"); r.git("switch", "-q", "feature/x");
};

test("a disjoint clean change on main is accepted: the PR's two files and the base sha it judged", T, (t) => {
  const r = repo(t);
  r.onMain("main moves", { "docs/readme.md": lines("doc").replace("doc 20\n", "doc 20 changed\n") });
  const got = call(r);
  assert.equal(got.ok, true, JSON.stringify(got));
  assert.equal(got.files, 2);
  assert.equal(got.since, r.git("rev-parse", "origin/main"));
});

test("a merge-tree conflict (both edit the same line) is not ok", T, (t) => {
  const r = repo(t);
  r.onMain("main edits line 1", { "src/f.txt": lines("f").replace("f 1\n", "f 1 by main\n") });
  no(call(r));
});

test("a clean merge that shares a path with the PR is not ok and names the path", T, (t) => {
  const r = repo(t);
  r.onMain("main edits line 20", { "src/f.txt": lines("f").replace("f 20\n", "f 20 by main\n") });
  no(call(r), /src\/f\.txt/);
});

test("main renaming a path the PR changes is not ok", T, (t) => {
  const r = repo(t);
  onMainDo(r, "rename", (git) => git("mv", "src/f.txt", "src/g.txt"));
  no(call(r), /src\/(f|g)\.txt/);
});

test("main renaming the directory a PR file sits in is not ok", T, (t) => {
  const r = repo(t);
  onMainDo(r, "directory rename", (git) => git("mv", "src", "lib"));
  no(call(r), /src|lib/);
});

test("a mode change on main of a PR path is not ok (path, mode and blob are compared)", T, (t) => {
  const r = repo(t);
  onMainDo(r, "chmod", (git) => git("update-index", "--chmod=+x", "src/f.txt"));
  no(call(r), /src\/f\.txt/);
});

test("version files are ignored: main bumps package.json, the PR also changed it", T, (t) => {
  const r = repo(t);
  const padded = (version, last) => `${JSON.stringify({ name: "shop", version, ...Object.fromEntries(Array.from({ length: 20 }, (_, at) => [`k${at}`, at === 19 ? last : at])) }, null, 2)}\n`;
  r.onMain("pad the manifest", { "package.json": padded("1.0.0", 19) });
  r.mergeIn();
  r.put("package.json", padded("1.0.0", "the PR")); r.commit("PR edits the manifest", "package.json");
  r.publish();
  r.onMain("Version 1.0.1", { "package.json": padded("1.0.1", 19), ".claude-plugin/plugin.json": manifest({ version: "1.0.1" }) });
  const got = call(r, { head: r.git("rev-parse", "HEAD") });
  assert.equal(got.ok, true, JSON.stringify(got));
});

test("a file main changed that the risky list names (runtime.protected) is not ok, though disjoint from the PR", T, (t) => {
  const r = repo(t);
  r.onMain("main moves a protected file", { "src/app.js": "// app, moved\n" });
  no(call(r), /src\/app\.js/);
});

test("the CI workflow and trickster.config.json changed on main are each not ok", T, async (t) => {
  for (const file of [".github/workflows/ci.yml", "trickster.config.json"]) await t.test(file, T, (t) => {
    const r = repo(t);
    r.onMain("main moves", { [file]: lines("moved") });
    no(call(r), new RegExp(file.replace(/\./g, "\\.")));
  });
});

test("unreadable git fails closed: a missing repository and an unknown head are not ok and never throw", T, (t) => {
  const r = repo(t);
  r.onMain("main moves", { "docs/readme.md": lines("doc").replace("doc 20\n", "doc 20 changed\n") });
  assert.equal(call(r).ok, true, "the control: the same repository read well is ok");
  const missing = path.join(r.dir, "no such repository");
  no(require("../../scripts/ship/behind-ok").behindOk({ root: missing, config: CONFIG, state: r.work }, { base: "main", head: r.H }));
  no(call(r, { head: "0".repeat(40) }));
});

test("after 3 behind merges in a row with no green main run the next is not ok; 2 are fine", T, (t) => {
  const r = repo(t);
  r.onMain("main moves", { "docs/readme.md": lines("doc").replace("doc 20\n", "doc 20 changed\n") });
  r.state = path.join(r.dir, "state é"); fs.mkdirSync(r.state);
  const { appendFact } = require("../../scripts/story/facts");
  const facts = path.join(r.state, "facts.jsonl");
  const merged = (n) => appendFact(facts, { story: String(n), kind: "merged", by: "merge", via: "merge", data: { pr: n, behind: true } });
  merged(1); merged(2);
  assert.equal(call(r).ok, true, "two behind merges: still accepted");
  merged(3);
  no(call(r), /3|green|main/);
});

// Review round 1 (#866): the streak counts the clone's marks (behind-prs.json) as well as the merged facts: the watcher writes a fact
// on a 60 s tick and skips a storyless PR, so a batch of merges would show none.
const withState = (t, marks) => {
  const r = repo(t);
  r.onMain("main moves", { "docs/readme.md": lines("doc").replace("doc 20\n", "doc 20 changed\n") });
  r.state = path.join(r.dir, "state é"); fs.mkdirSync(r.state);
  if (marks !== undefined) fs.writeFileSync(path.join(r.state, "behind-prs.json"), typeof marks === "string" ? marks : JSON.stringify(marks));
  return r;
};
const NOW = new Date().toISOString();

test("three marks and no fact: the next behind merge is not ok (the watcher has not written the facts yet)", T, (t) => {
  no(call(withState(t, { 1: NOW, 2: NOW, 3: NOW })), /3|green|main/);
});

test("two marks are fine; a fact and a mark of the same PR count once", T, (t) => {
  const r = withState(t, { 1: NOW, 2: NOW, 3: NOW });
  const { appendFact } = require("../../scripts/story/facts");
  fs.writeFileSync(path.join(r.state, "behind-prs.json"), JSON.stringify({ 1: NOW, 2: NOW }));
  appendFact(path.join(r.state, "facts.jsonl"), { story: "1", kind: "merged", by: "watcher", data: { pr: 1, behind: true } });
  assert.equal(call(r).ok, true, "PR 1 as fact and mark, PR 2 as mark: two");
});

test("an unreadable or malformed marks file fails closed", T, async (t) => {
  for (const bad of ["{not json", "[1,2]", "7"]) await t.test(bad, T, (t) => no(call(withState(t, bad)), /marks|not read/));
});

test("a mark older than the last green main run does not count", T, (t) => {
  const r = withState(t, { 1: "2000-01-01T00:00:00.000Z", 2: "2000-01-01T00:00:00.000Z", 3: "2000-01-01T00:00:00.000Z" });
  const got = require("../../scripts/ship/behind-ok").behindOk({ root: r.work, config: CONFIG, state: r.state }, { base: "main", head: r.H }, { read: () => Date.now() });
  assert.equal(got.ok, true, JSON.stringify(got));
});
