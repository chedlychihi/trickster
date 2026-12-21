// #389 (docs/specs/remote-refs.md): git resolves `origin/<base>` to a tag of that name before the remote-tracking
// branch, so every site names the branch in full through one helper; `trickster doctor` warns about such a tag.
// The helper the spec fixes: scripts/lib/branches.js exports remoteBase(base) -> "refs/remotes/origin/<base>".
// Each fixture: a project (temp folder with spaces and accents) with a bare origin, and a tag `origin/main` on a
// commit that is not origin's main. The journeys of train, merge gate and dev merge: test/merge/merge-train-journey.test.js,
// test/merge/ship-merge-fixes.test.js, test/merge/dev-pin-merge.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, project, minimalConfig, saveCopy, bareRemote, gitIn } = require("../helpers/project");

// Required inside each test: a module or export not built yet fails its own test, never the whole file
const lib = (file) => require(path.join(ROOT, "scripts", ...file.split("/")));
const sha = (cwd, ref) => gitIn(cwd, "rev-parse", `${ref}^{commit}`).trim();
/** a commit on `from` adding `file`, off every branch, tagged `tag` (the pushed tag that shadows origin/<base>) */
function tagElsewhere(p, tag, from, file) {
  p.git("checkout", "-q", "--detach", from);
  fs.writeFileSync(path.join(p.main, file), "from the tag\n");
  p.git("add", "-A"); p.git("commit", "-qm", `tag commit ${file}`);
  p.git("tag", tag);
  p.git("checkout", "-q", "main");
  return sha(p.main, `refs/tags/${tag}`);
}
/** a project with origin; main moved once on origin past the start (base.txt) */
function remoteProject(t) {
  const p = project(t, { config: minimalConfig({ branches: { base: "main" } }) });
  p.remote = bareRemote(p);
  p.start = sha(p.main, "HEAD");
  fs.writeFileSync(path.join(p.main, "base.txt"), "base\n");
  p.git("add", "-A"); p.git("commit", "-qm", "base moved"); p.git("push", "-q", "origin", "main");
  p.base = sha(p.main, "refs/remotes/origin/main");
  return p;
}

test("remoteBase names the remote-tracking branch in full", () => {
  assert.equal(lib("lib/branches.js").remoteBase("main"), "refs/remotes/origin/main");
  assert.equal(lib("lib/branches.js").remoteBase("release/2.x"), "refs/remotes/origin/release/2.x");
});

test("lanes mergeBase uses origin's branch, not a tag named origin/main on the head", (t) => {
  const p = remoteProject(t);
  fs.writeFileSync(path.join(p.wt, "work.txt"), "work\n");
  gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", "work");
  gitIn(p.wt, "tag", "origin/main", "HEAD"); // the tag on the head: its merge-base would be the head itself
  assert.equal(lib("lanes/plan.js").mergeBase(p.wt, "main"), p.start);
});

test("feature-tests baseRef resolves to origin's branch, not a tag named origin/main", (t) => {
  const p = remoteProject(t);
  const tagged = tagElsewhere(p, "origin/main", p.start, "tag.txt");
  assert.notEqual(tagged, p.base);
  assert.equal(sha(p.wt, lib("checks/feature-tests.js").baseRef(p.wt, "main")), p.base);
});

test("ship syncBase merges origin's branch into the head, never the commit of a tag named origin/main", (t) => {
  const p = remoteProject(t);
  tagElsewhere(p, "origin/main", p.start, "tag.txt");
  const said = [], log = console.log;
  console.log = (...args) => said.push(args.join(" "));
  try { lib("ship/base.js").syncBase(p.wt, "main"); } finally { console.log = log; }
  assert.ok(fs.existsSync(path.join(p.wt, "base.txt")), `origin's main merged: ${said.join("\n")}`);
  assert.equal(fs.existsSync(path.join(p.wt, "tag.txt")), false, "the tag's commit is not merged");
});

/** `trickster doctor` in the project, its pinned copy in place → stdout and stderr */
function doctorRun(p) {
  saveCopy(p.main);
  return spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "doctor"], { cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 60000 });
}
function doctor(p) {
  const run = doctorRun(p);
  return `${run.stdout}\n${run.stderr}`;
}

test("doctor warns about a tag named origin/<base>", (t) => {
  const p = remoteProject(t);
  tagElsewhere(p, "origin/main", p.start, "tag.txt");
  const said = doctor(p);
  assert.match(said, /config: valid/, said);
  assert.match(said, /^.*\btag\b.*origin\/main.*$/im, said);
});

test("doctor warns about a tag named like the base branch", (t) => {
  const p = remoteProject(t);
  tagElsewhere(p, "main", p.start, "tag.txt");
  const said = doctor(p);
  assert.match(said, /config: valid/, said);
  assert.match(said, /^.*\btag\b.*\bmain\b.*$/im, said);
});

test("doctor names no tag when none shadows the base", (t) => {
  const p = remoteProject(t);
  tagElsewhere(p, "v1.0.0", p.start, "tag.txt");
  const said = doctor(p);
  assert.match(said, /config: valid/, said);
  assert.doesNotMatch(said, /\btag\b.*\bmain\b/i, said);
});

test("doctor's tag warning has the spec's wording and keeps exit code 0", (t) => {
  const p = remoteProject(t);
  tagElsewhere(p, "origin/main", p.start, "tag.txt");
  const run = doctorRun(p);
  const said = `${run.stdout}\n${run.stderr}`;
  assert.match(said, /^warning: tag origin\/main: a tag shadows the base branch; delete or rename it$/m, said);
  assert.equal(run.status, 0, said);
});

test("doctor's tag check is skipped when git tag fails", (t) => {
  const dir = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "trk tag é "));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch {} });
  fs.writeFileSync(path.join(dir, ".git"), "gitdir: nowhere\n"); // a broken repository: every git call fails
  const notes = lib("checks/doctor.js").tagNotes(dir, { branches: { base: "main" } });
  assert.deepEqual(notes, []);
});
