// #438 Fix 7 (docs/specs/workflow-simplify-part2.md "Fix 7: a smaller state model"): a story's stage is derived by
// `stageOf(item, view)`, never stored: flags first (inbox, hold), then done (a resolution, a local `merged` fact, or the PR
// merged in the view), merge (PR open), doing (a branch ahead of the base, no PR), else todo; `needs` groups as today; a
// stale view shows its age; an unreadable view shows `?` and writes nothing. Driven through the story CLI in a temp
// project (spaces, non-ASCII letters); the stage is the word `story show` prints after the title; view.json is written
// by test/helpers/simplify.js (its shape is one of that file's choices). Stored `stage` is absent from every seed.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { simplify, story, AT } = require("../helpers/simplify");

const T = { timeout: 120000 };
const MIN = 60000;
const SHA = "a".repeat(40);
const branch = (name, ahead) => ({ [name]: { head: SHA, ahead } });
const pr = (number, state, name) => ({ [number]: { state, branch: name } });

/** The stage word `story show <id>` prints after the title */
const shown = (p, id) => /^.*? \(#\d+\) {2}· ([^·]+?) {2}·/.exec(p.show(id).split("\n")[0])?.[1] ?? p.show(id).split("\n")[0];
const fresh = (view) => ({ at: new Date().toISOString(), ...view });

test("a story with no branch and no PR is To do", T, (t) => {
  const p = simplify(t);
  p.seed([story(1, { link: null })]);
  p.view(fresh({}));
  assert.equal(shown(p, 1), "To do");
});

test("a branch ahead of the base with no PR is doing", T, (t) => {
  const p = simplify(t);
  p.seed([story(1, { agent: "builder", link: { pr: null, branch: "feature/a" } })]); // with no agent and no work fact it is only prepared (#1415)
  p.view(fresh({ branches: branch("feature/a", 2) }));
  assert.match(shown(p, 1), /^Doing$/i);
});

test("a branch with nothing ahead of the base stays To do", T, (t) => {
  const p = simplify(t);
  p.seed([story(1, { link: { pr: null, branch: "feature/a" } })]);
  p.view(fresh({ branches: branch("feature/a", 0) }));
  assert.equal(shown(p, 1), "To do");
});

test("an open PR is Waiting merge, a merged PR is Done", T, (t) => {
  const p = simplify(t);
  p.seed([story(1, { link: { pr: 5, branch: "feature/a" } }), story(2, { link: { pr: 6, branch: "feature/b" } })]);
  p.view(fresh({ prs: { ...pr(5, "OPEN", "feature/a"), ...pr(6, "MERGED", "feature/b") }, branches: branch("feature/a", 1) }));
  assert.deepEqual([shown(p, 1), shown(p, 2)], ["Waiting merge", "Done"]);
});

test("a resolution makes a story Done with no PR", T, (t) => {
  const p = simplify(t);
  p.seed([story(1, { resolution: { kind: "wont-do", by: "you", at: AT, reason: "not needed" } })]);
  p.view(fresh({}));
  assert.equal(shown(p, 1), "Done");
});

test("the flags win: a held story with an open PR is On hold, an inbox idea with a branch is Inbox", T, (t) => {
  const p = simplify(t);
  p.seed([story(1, { link: { pr: 5, branch: "feature/a" }, hold: { reason: "waiting for the owner" } }), story(2, { inbox: true, link: { pr: null, branch: "feature/b" } })]);
  p.view(fresh({ prs: pr(5, "OPEN", "feature/a"), branches: { ...branch("feature/a", 1), ...branch("feature/b", 3) } }));
  assert.deepEqual([shown(p, 1), shown(p, 2)], ["On hold", "Inbox"]);
});

test("`needs` keeps the derived stage and groups the story under Needs you", T, (t) => {
  const p = simplify(t);
  p.seed([story(1, { needs: "Answer step 1: which colour?", link: null })]);
  p.view(fresh({}));
  assert.equal(shown(p, 1), "To do");
  assert.match(p.ok("list"), /Needs you \(1\):[\s\S]*#1\b/);
});

test("a PR closed without a merge has no view row: the story is Building again (#1192)", T, (t) => {
  const p = simplify(t);
  p.seed([story(1, { link: { pr: 5, branch: "feature/a" } }), story(2, { link: { pr: 6, branch: "feature/b" } })]);
  p.view(fresh({ prs: { ...pr(5, "CLOSED", "feature/a"), ...pr(6, "CLOSED", "feature/b") }, branches: branch("feature/a", 2) }));
  assert.equal(shown(p, 1), "Building");
  assert.equal(shown(p, 2), "Building");
});

test("a local `merged` fact makes a story Done even when the view still shows its PR open (a stale view)", T, (t) => {
  const p = simplify(t);
  p.seed([story(1, { link: { pr: 5, branch: "feature/a" } })]);
  p.view({ at: new Date(Date.now() - 25 * MIN).toISOString(), prs: pr(5, "OPEN", "feature/a"), branches: branch("feature/a", 1) });
  p.record(1, "merged", { pr: 5, base: "main", sha: SHA });
  assert.equal(shown(p, 1), "Done");
});

test("a view over 10 minutes old shows its age", T, (t) => {
  const p = simplify(t);
  p.seed([story(1, { link: null })]);
  p.view({ at: new Date(Date.now() - 25 * MIN).toISOString() });
  assert.match(p.show(1), /view[^\n]*\b2[5-6] ?min/i);
  p.view(fresh({}));
  assert.doesNotMatch(p.show(1), /view[^\n]*\bmin/i, "a fresh view shows no age");
});

test("an unreadable view.json shows the stage with `?` and writes nothing", T, (t) => {
  const p = simplify(t);
  p.seed([story(1, { link: null })]);
  fs.writeFileSync(p.viewFile, "{ not json");
  const before = [fs.readFileSync(p.viewFile, "utf8"), fs.readFileSync(p.listFile, "utf8")];
  assert.match(shown(p, 1), /^To do\?$/);
  assert.deepEqual([fs.readFileSync(p.viewFile, "utf8"), fs.readFileSync(p.listFile, "utf8")], before);
});

test("`story set --stage` is removed; `story hold <id> \"<why>\"` and `story resume <id>` set and clear the flag", T, (t) => {
  const p = simplify(t);
  p.seed([story(1, { link: null })]);
  p.view(fresh({}));
  p.refuses(["set", "1", "--stage", "building"], /--stage/);
  p.refuses(["hold", "1"], /why|reason/i);
  p.ok("hold", "1", "waiting for the owner", "--ask");
  assert.equal(shown(p, 1), "On hold");
  assert.equal(p.item(1).hold.reason, "waiting for the owner");
  p.ok("resume", "1");
  assert.equal(shown(p, 1), "To do");
  assert.equal(p.item(1).hold ?? null, null);
});

// #907: `observe` reads every branch with one git call; same { head, ahead } as the per-branch loop, whatever the count.
const { execFileSync, spawnSync } = require("node:child_process");
const os = require("node:os");
const path = require("node:path");
const g = (cwd, ...args) => execFileSync("git", args, { cwd, encoding: "utf8", windowsHide: true }).trim();

/** A repo (spaces, non-ASCII) with origin: main; local-only; origin-only; both places (local ahead of origin); n extra local branches */
function observeRepo(t, extra = 0) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster é ü observe "));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }));
  const root = path.join(dir, "work é"), remote = path.join(dir, "remote é.git");
  fs.mkdirSync(root);
  g(dir, "init", "--bare", "-b", "main", remote);
  g(root, "init", "-b", "main");
  for (const [k, v] of [["user.name", "t"], ["user.email", "t@t"], ["commit.gpgsign", "false"]]) g(root, "config", k, v);
  g(root, "remote", "add", "origin", remote);
  const commit = (m) => g(root, "commit", "--allow-empty", "-m", m);
  commit("base");
  g(root, "push", "origin", "main");
  g(root, "switch", "-c", "feature/local-é"); commit("l1"); commit("l2");
  g(root, "switch", "-c", "feature/origin-only", "main"); commit("o1");
  g(root, "push", "origin", "feature/origin-only"); g(root, "switch", "main"); g(root, "branch", "-D", "feature/origin-only");
  g(root, "switch", "-c", "feature/both", "main"); commit("b1"); g(root, "push", "origin", "feature/both"); commit("b2");
  g(root, "switch", "main");
  for (let i = 0; i < extra; i++) g(root, "branch", `feature/x${i}`, "main");
  return root;
}

/** observe() run in a child (its git starts counted by git's own trace2 log); returns { branches, starts } */
function observed(t, root, names) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster é ü run "));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }));
  const gh = path.join(dir, "gh.js"), trace = path.join(dir, "trace.json"), script = path.join(dir, "run.js");
  fs.writeFileSync(gh, "console.log('[]');");
  fs.writeFileSync(script, `const { observe } = require(${JSON.stringify(path.join(__dirname, "..", "..", "scripts", "story", "view.js"))});
const items = JSON.parse(process.argv[3]).map((branch) => ({ link: { branch } }));
console.log(JSON.stringify(observe({ root: process.argv[2], items }).branches));`);
  const run = spawnSync(process.execPath, [script, root, JSON.stringify(names)], { encoding: "utf8", windowsHide: true, timeout: 100000, env: { ...process.env, TRICKSTER_GH: gh, GIT_TRACE2_EVENT: trace } });
  assert.equal(run.status, 0, run.stderr);
  const starts = fs.readFileSync(trace, "utf8").split("\n").filter((line) => line.includes('"event":"version"')).length;
  return { branches: JSON.parse(run.stdout), starts };
}

const NAMES = ["feature/local-é", "feature/origin-only", "feature/both", "feature/missing"];
const expectedView = (root) => ({
  "feature/local-é": { head: g(root, "rev-parse", "feature/local-é"), ahead: 2 },
  "feature/origin-only": { head: g(root, "rev-parse", "origin/feature/origin-only"), ahead: 1 },
  "feature/both": { head: g(root, "rev-parse", "feature/both"), ahead: 2 },
});

test("observe: local, origin-only, both-places and missing branches read as the per-branch loop did", T, (t) => {
  const root = observeRepo(t);
  assert.deepEqual(observed(t, root, NAMES).branches, expectedView(root));
});

test("observe: the number of git starts does not grow with the number of branches", T, (t) => {
  const few = observeRepo(t, 3), many = observeRepo(t, 12);
  const names = (n) => [...NAMES, ...Array.from({ length: n }, (_, i) => `feature/x${i}`)];
  assert.equal(observed(t, many, names(12)).starts, observed(t, few, names(3)).starts);
});

test("observe: a failed one-call read (a ref with a missing object) still gives the same view", T, (t) => {
  const root = observeRepo(t);
  fs.mkdirSync(path.join(root, ".git", "refs", "heads", "feature"), { recursive: true });
  fs.writeFileSync(path.join(root, ".git", "refs", "heads", "feature", "broken"), "1".repeat(40) + "\n");
  assert.deepEqual(observed(t, root, [...NAMES, "feature/broken"]).branches, expectedView(root));
});
