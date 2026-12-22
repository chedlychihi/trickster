// #387 cloud builds record their facts on return (docs/specs/cloud-return.md, Test plan 1-4): `trickster story card
// brief <id> --cloud` names the Windows rules and records the cloud session in agents-active.json; the watcher fetches
// that branch and records `cloud-done` once when its newest commit is the Status update (docs/specs/**.md, README.md, CHANGELOG.md).
// A temp project (spaces, non-ASCII letters) with a bare origin; a second clone stands in for the cloud session; gh is
// faked (no PRs). No child outlives its spawnSync.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { storyProject } = require("../helpers/story-mgmt");
const { ROOT, gitIn, bareRemote } = require("../helpers/project");

const T = { timeout: 120000 };
const FAKE_GH = path.join(ROOT, "test", "helpers", "fake-gh.js");
const SECTIONS = ["Problem", "Tests", "Spec values", "Don't touch", "Done", "You'd accept when"];
const CARD = ["## Files\n- `scripts/thing.js`\n", "## Build\n- `scripts/thing.js`: the change\n", ...SECTIONS.map((name) => `## ${name}\n- text for ${name} é\n`)].join("\n");

/** A project with origin, story #1 and its saved card; p.cloudPush(branch, files, message) commits and pushes as the cloud */
function setup(t) {
  const p = storyProject(t, {}, { TRICKSTER_GH: FAKE_GH });
  p.env.FAKE_GH_FILE = path.join(p.dir, "prs.json"); // read at each run: the project's folder exists only now
  fs.writeFileSync(p.env.FAKE_GH_FILE, "[]");
  const remote = bareRemote(p);
  p.ok("add", "Cloud thing é", "--kind", "chore");
  const card = path.join(p.dir, "card.md");
  fs.writeFileSync(card, CARD);
  p.ok("card", "save", "1", card, "--route", "normal", "--for", "builder");
  const cloud = path.join(p.dir, "cloud ü");
  gitIn(p.dir, "clone", "-q", remote, cloud);
  for (const [key, value] of [["user.email", "c@example.com"], ["user.name", "c"], ["commit.gpgsign", "false"]]) gitIn(cloud, "config", key, value);
  p.cloudPush = (branch, files, message) => {
    if (!gitIn(cloud, "branch", "--list", branch).trim()) gitIn(cloud, "checkout", "-q", "-b", branch);
    for (const file of files) { fs.mkdirSync(path.dirname(path.join(cloud, file)), { recursive: true }); fs.appendFileSync(path.join(cloud, file), `${message}\n`); }
    gitIn(cloud, "add", "-A");
    gitIn(cloud, "commit", "-q", "-m", message);
    gitIn(cloud, "push", "-q", "origin", branch);
    return gitIn(cloud, "rev-parse", "HEAD").trim();
  };
  p.agents = () => { const file = path.join(p.state, "agents-active.json"); return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : []; };
  p.cloudDone = () => p.facts().filter((fact) => fact.kind === "cloud-done");
  return p;
}
const ok = (done) => { assert.equal(done.status, 0, done.stdout + done.stderr); return done.stdout; };
const branchOf = (brief) => /^Job card on story #1, branch (\S+)\./.exec(brief)?.[1];

test("1. a cloud brief names each Windows rule and keeps the Windows run as a review step; the plain brief stays one line", T, (t) => {
  const p = setup(t);
  const plain = ok(p.run("card", "brief", "1")).trim();
  const cloud = ok(p.run("card", "brief", "1", "--cloud"));
  assert.match(plain, /^Job card on story #1, branch \S+\. Read it with: trickster story card show 1(\nChain: [\w, -]+)?$/); // the Chain line is #438's
  assert.ok(cloud.startsWith(plain), "the cloud brief starts with the builder's brief");
  assert.match(cloud, /Linux/);
  assert.match(cloud, /file URL|pathToFileURL/i);
  assert.match(cloud, /junction/i);
  assert.match(cloud, /symlink|symbolic link/i);
  assert.match(cloud, /quot/i);
  assert.match(cloud, /NODE_OPTIONS/);
  assert.match(cloud, /C:\//);
  assert.match(cloud, /Windows run[^\n]*review/i);
});

test("2. a cloud brief records one cloud entry with the brief's branch; a second brief replaces it", T, (t) => {
  const p = setup(t);
  const branch = branchOf(ok(p.run("card", "brief", "1", "--cloud")));
  ok(p.run("card", "brief", "1", "--cloud"));
  const entries = p.agents().filter((one) => one.cloud === true);
  assert.equal(entries.length, 1, JSON.stringify(p.agents()));
  assert.equal(entries[0].branch, branch);
  assert.match(String(entries[0].job), /^#1\b/);
  assert.ok(entries[0].since, "the entry has its start time");
});

test("3. the watcher records cloud-done once, on the Status push only, prints it and takes the cloud entry off", T, (t) => {
  const p = setup(t);
  const branch = branchOf(ok(p.run("card", "brief", "1", "--cloud")));
  p.cloudPush(branch, ["scripts/thing.js", "README.md"], "the change");
  const first = ok(p.run("watch", "--once"));
  assert.deepEqual(p.cloudDone(), [], "a code push is not the end of the build");
  assert.doesNotMatch(first, /cloud build/i);
  assert.equal(p.agents().filter((one) => one.cloud).length, 1, "the cloud session still runs");

  const sha = p.cloudPush(branch, ["docs/specs/thing é.md", "README.md"], "Status: built");
  const second = ok(p.run("watch", "--once"));
  assert.deepEqual(p.cloudDone().map((fact) => [fact.data.branch, fact.data.sha, fact.by]), [[branch, sha, "watcher"]]);
  assert.match(second, new RegExp(`cloud build [^\\n]*\\(#1\\) done: branch ${branch.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")} at ${sha.slice(0, 7)}`));
  assert.deepEqual(p.agents().filter((one) => one.cloud), [], "the cloud entry is taken off");
  assert.match(JSON.stringify(p.item(1)), /Cloud build done/);

  ok(p.run("card", "brief", "1", "--cloud"));
  const third = ok(p.run("watch", "--once"));
  assert.equal(p.cloudDone().length, 1, "the same sha is never recorded twice");
  assert.doesNotMatch(third, /cloud build/i);
});

test("3b. a CHANGELOG.md-only push counts as the Status update (#424)", T, (t) => {
  const p = setup(t);
  const branch = branchOf(ok(p.run("card", "brief", "1", "--cloud")));
  const sha = p.cloudPush(branch, ["CHANGELOG.md"], "Status: built");
  ok(p.run("watch", "--once"));
  assert.deepEqual(p.cloudDone().map((fact) => [fact.data.branch, fact.data.sha]), [[branch, sha]]);
});

test("3c. a fragment-only push counts as the Status update; a fragment plus a code file does not (#668)", T, (t) => {
  const p = setup(t);
  const branch = branchOf(ok(p.run("card", "brief", "1", "--cloud")));
  p.cloudPush(branch, ["docs/changes/1-cloud.md", "scripts/thing.js"], "fragment and code");
  ok(p.run("watch", "--once"));
  assert.deepEqual(p.cloudDone(), [], "a fragment plus code is not the end");
  const sha = p.cloudPush(branch, ["docs/changes/1-cloud.md"], "Status: fragment");
  ok(p.run("watch", "--once"));
  assert.deepEqual(p.cloudDone().map((fact) => [fact.data.branch, fact.data.sha]), [[branch, sha]]);
});

test("4. a cloud entry whose branch is not on origin yet: the tick succeeds and records nothing", T, (t) => {
  const p = setup(t);
  ok(p.run("card", "brief", "1", "--cloud"));
  assert.equal(p.agents().filter((one) => one.cloud).length, 1, "the brief recorded the cloud session");
  const done = ok(p.run("watch", "--once"));
  assert.deepEqual(p.cloudDone(), []);
  assert.doesNotMatch(done, /cloud build/i);
});
