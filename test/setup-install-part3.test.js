// Setup and install, part 3: the dev channel (docs/specs/setup-install.md, Flow 5-6, "Dev channel", Test plan).
// `trickster merge` in a `channel: "dev"` project commits "Version <next>-dev.<N>" on the PR's branch, merges, and
// tags v<next>-dev.<N> on the merge commit through `gh api` (fake gh, a bare remote); `update` pins a -dev tag; a
// release project never bumps, tags or moves to a dev tag. Interfaces the tests fix (the spec leaves the names):
//   scripts/lib/dev-version.js  compareVersions(a, b) -> <0 | 0 | >0 (semver: 0.1.3-dev.2 < 0.1.3-dev.10 < 0.1.3);
//     nextDevVersion(tagNames) -> "<next>-dev.<N>"; newestFor(channel, pin, tagNames) -> the version to move to, or null
// Rulings: after the bump the merge certifies the new head itself (its merge gate on it, then the prGate status
// posted) and waits for `gh pr checks`; sync's "starts the update" is the sync skill running /trickster:update for the
// version newestFor names (the skill is text; the choice is the unit).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { project, minimalConfig, copyTree, gitIn, ROOT, PIN } = require("./helpers/project");
const { gating } = require("./helpers/merge-gate");
const { put, read } = require("./helpers/ship");
const { claudeHome, laneLock, currentOf } = require("./helpers/dev-pin");

const lib = (...parts) => require(path.join(ROOT, "scripts", ...parts));
const VERSION_FILES = ["package.json", ".claude-plugin/plugin.json"];

// ---------- merge in a dev project

/** A shipping project on 0.1.2 (version files on the base, tag v0.1.2 and `tags` on the remote) with PR #1 open */
function devMerge(t, { channel = "dev", tags = [] } = {}) {
  const p = gating(t, { channel });
  p.env.FAKE_GH_FOLLOW = "1"; // a push to the PR's branch moves the PR's head, as on GitHub
  for (const file of VERSION_FILES) put(p.wt, file, `${JSON.stringify({ name: "shop", version: "0.1.2", description: "kept" }, null, 2)}\n`);
  gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", "base: version files");
  p.git("merge", "-q", "--ff-only", "feature/x"); p.git("push", "-q", "origin", "main");
  for (const tag of ["v0.1.2", ...tags]) p.git("tag", tag);
  p.git("push", "-q", "origin", "--tags");
  p.base = p.git("rev-parse", "main").trim();
  p.commit("A/input.txt", "two");
  p.prHead = p.publish();
  // a dev merge then updates the main checkout (docs/specs/dev-pin.md): here a live check there skips it; never the real claude
  const home = claudeHome(t, { main: p.main, from: "0.1.2", to: "0.1.3-dev.1" });
  Object.assign(p.env, home.env);
  laneLock(home.home, p.main);
  p.remoteGit = (...args) => gitIn(p.dir, "--git-dir", p.remote, ...args).trim();
  p.tagAt = (tag) => { try { return p.remoteGit("rev-parse", "--verify", "--quiet", `refs/tags/${tag}^{commit}`); } catch { return null; } };
  p.tip = () => p.remoteGit("rev-parse", "refs/heads/feature/x");
  p.tagCalls = () => p.calls().filter((args) => args[0] === "api" && /\/git\/refs$/.test(args[1]) && args.some((arg) => /refs\/tags\//.test(arg)));
  return p;
}

/** The bump commit on the PR's branch: one commit on the PR's head, only the two version files, both at `version` */
function assertBump(p, version) {
  const tip = p.tip();
  assert.equal(p.remoteGit("log", "-1", "--format=%s", tip), `Version ${version}`);
  assert.equal(p.remoteGit("rev-parse", `${tip}^`), p.prHead, "one commit on top of the PR's head");
  assert.deepEqual(p.remoteGit("diff", "--name-only", `${tip}^`, tip).split("\n").sort(), [...VERSION_FILES].sort());
  for (const file of VERSION_FILES) {
    const json = JSON.parse(p.remoteGit("show", `${tip}:${file}`));
    assert.equal(json.version, version, file);
    assert.equal(json.description, "kept", `${file}: only the version changes`);
  }
  assert.equal(p.remoteGit("rev-parse", "refs/heads/main"), p.base, "never committed on the base branch");
  assert.equal(p.git("rev-parse", "main").trim(), p.base, "the local base is untouched");
  return tip;
}

test("dev merge: 'Version 0.1.3-dev.1' on the PR branch, merged, then tag v0.1.3-dev.1 on the merge commit via gh api", (t) => {
  const p = devMerge(t);
  const run = p.merge();
  assert.equal(run.status, 0, p.say(run));
  const tip = assertBump(p, "0.1.3-dev.1");
  const pr = read(p.file)[0];
  assert.equal(pr.state, "MERGED");
  assert.equal(pr.mergeCommit.oid, tip, "the merged head is the bump commit");
  assert.equal(p.tagAt("v0.1.3-dev.1"), pr.mergeCommit.oid, "the tag is on the merge commit");
  assert.equal(p.tagCalls().length, 1, "the tag is made through gh api repos/<r>/git/refs");
  assert.ok(p.allRepo(), "every gh call names acme/shop");
});

test("dev merge: the next one takes N+1 of the next patch (older dev tags and moved-past releases ignored), no tag moved", (t) => {
  const p = devMerge(t, { tags: ["v0.1.2-dev.7", "v0.1.3-dev.1"] });
  const run = p.merge();
  assert.equal(run.status, 0, p.say(run));
  assertBump(p, "0.1.3-dev.2");
  assert.equal(p.tagAt("v0.1.3-dev.2"), read(p.file)[0].mergeCommit.oid);
  assert.equal(p.tagAt("v0.1.3-dev.1"), p.base, "an existing tag is never moved");
});

test("dev merge: the tag call answering 422 (another merge won the race) stops with GitHub's message, the merge kept", (t) => {
  const p = devMerge(t);
  const run = p.merge({ FAKE_GH_TAG_TAKEN: "1" });
  assert.notEqual(run.status, 0, p.say(run));
  assert.match(p.say(run), /Reference already exists/);
  assert.equal(read(p.file)[0].state, "MERGED", "the merge is kept");
  assert.equal(p.tagCalls().length, 1, "one try, no retry under another number");
  assert.equal(p.tagAt("v0.1.3-dev.1"), null);
});

test("dev merge: a re-run on a head already 'Version <v>' reuses it, no second bump", (t) => {
  const p = devMerge(t);
  for (const file of VERSION_FILES) put(p.wt, file, `${JSON.stringify({ name: "shop", version: "0.1.3-dev.1", description: "kept" }, null, 2)}\n`);
  gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", "Version 0.1.3-dev.1");
  const head = p.publish();
  const run = p.merge();
  assert.equal(run.status, 0, p.say(run));
  assert.equal(p.tip(), head, "no commit added on top of the Version head");
  assert.equal(read(p.file)[0].mergeCommit.oid, head);
  assert.equal(p.tagAt("v0.1.3-dev.1"), head);
});

/** A dev merge refused before the bump: nothing pushed, nothing merged, no tag */
function assertRefusedBeforeBump(p, run, pattern) {
  assert.notEqual(run.status, 0, p.say(run));
  assert.match(p.say(run), pattern);
  assert.equal(p.tip(), p.prHead, "nothing pushed to the PR's branch");
  assert.deepEqual(p.remoteGit("for-each-ref", "--format=%(refname)", "refs/heads").split("\n").sort(), ["refs/heads/feature/x", "refs/heads/main"]);
  assert.equal(p.merged(), false);
  assert.equal(p.tagCalls().length, 0);
}

test("dev merge: a fork PR (isCrossRepository) is refused before the bump, nothing pushed", (t) => {
  const p = devMerge(t);
  const prs = read(p.file); prs[0].isCrossRepository = true; put(p.dir, "github.json", JSON.stringify(prs));
  assertRefusedBeforeBump(p, p.merge(), /fork/);
});

test("dev merge: a PR whose head is a protected branch is refused before the bump, nothing pushed", (t) => {
  const p = devMerge(t);
  const config = JSON.parse(fs.readFileSync(path.join(p.main, "trickster.config.json"), "utf8"));
  p.onBase("trickster.config.json", `${JSON.stringify({ ...config, branches: { ...config.branches, protected: ["feature/x"] } }, null, 2)}\n`);
  p.base = p.git("rev-parse", "main").trim();
  assertRefusedBeforeBump(p, p.merge(), /protected/);
});

// #278 (PR #113): a red gate left its pushed Version commit as the PR's head. Lane B (the fallback the version files
// select) is red on the head's B/old.txt, which the PR's own diff (A/input.txt, lane A) never selects.
test("dev merge: a gate red on the version commit pushes nothing, the PR's head stays as it was", (t) => {
  const p = devMerge(t);
  p.onBase("B/old.txt", "BROKEN");
  gitIn(p.wt, "merge", "-q", "--no-edit", "main");
  p.prHead = p.publish();
  assertRefusedBeforeBump(p, p.merge(), /Merge gate red: lane B/);
  assert.equal(read(p.file)[0].headRefOid, p.prHead, "the PR's head SHA as it was");
});

// #229: the Version commit changes only the two version files, so the gate reuses its parent's green lanes (lane B
// covers the PR's notes.txt and the version files); a lane the parent never ran still runs on it (#278's lane B case).
test("dev merge: the Version commit's gate reuses the PR head's green lanes, no lane runs twice", (t) => {
  const p = devMerge(t);
  p.commit("notes.txt", "x"); p.prHead = p.publish();
  const run = p.merge();
  assert.equal(run.status, 0, p.say(run));
  assert.deepEqual(p.ran().sort(), ["A", "B"], "each lane once: on the PR's head, reused for the Version commit");
});
test("dev merge: a lane the PR head's gate never ran still runs on the Version commit, the reused one does not", (t) => {
  const p = devMerge(t);
  assert.equal(p.merge().status, 0);
  assert.deepEqual(p.ran(), ["A", "B"], "A on the PR's head; only B (the version files' lane) on the Version commit");
});

test("release merge: no bump, no tag; the PR merges at its own head", (t) => {
  const p = devMerge(t, { channel: "release" });
  const run = p.merge();
  assert.equal(run.status, 0, p.say(run));
  assert.equal(read(p.file)[0].state, "MERGED");
  assert.equal(p.tip(), p.prHead, "no commit added to the PR's branch");
  assert.equal(p.tagCalls().length, 0);
  assert.deepEqual(p.remoteGit("tag", "--list").split("\n"), ["v0.1.2"]);
});

// ---------- update to a dev tag

/** A trickster package at `version` (this checkout, its two version files changed), a git repository tagged v<version>:
 * the plugin that runs the update and the source it fetches */
function devPackage(t, version) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster dev é "));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });
  for (const part of ["bin", "scripts", "hooks", "agents", "skills", "rules", ".claude-plugin", "package.json"]) copyTree(path.join(ROOT, part), path.join(dir, part));
  for (const file of VERSION_FILES) {
    const json = JSON.parse(fs.readFileSync(path.join(dir, file), "utf8"));
    fs.writeFileSync(path.join(dir, file), `${JSON.stringify({ ...json, version }, null, 2)}\n`);
  }
  const git = (...args) => gitIn(dir, ...args);
  git("init", "-q", "-b", "main"); git("config", "user.email", "t@example.com"); git("config", "user.name", "t");
  git("config", "commit.gpgsign", "false"); git("add", "-A"); git("commit", "-q", "-m", `trickster ${version}`);
  git("tag", "-a", `v${version}`, "-m", `v${version}`);
  return dir;
}
const updateWith = (pkg, p) => spawnSync(process.execPath, [path.join(pkg, "bin", "trickster.js"), "update", "--source", pkg], {
  cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 120000,
});
const pinOf = (p) => JSON.parse(fs.readFileSync(path.join(p.wt, "trickster.config.json"), "utf8")).trickster;

test("update in a dev project takes a -dev tag: the copy saved, the config says \"dev\", current.json the version", (t) => {
  const p = project(t, { config: minimalConfig({ branches: { base: "main" }, channel: "dev" }) });
  const pkg = devPackage(t, "0.1.3-dev.1");
  const run = updateWith(pkg, p);
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.equal(pinOf(p), "dev", "the dev pin (docs/specs/dev-pin.md): the exact version is local");
  assert.equal(currentOf(p.main).version, "0.1.3-dev.1");
  const record = JSON.parse(fs.readFileSync(path.join(p.main, ".trickster", "pkg", "v0.1.3-dev.1.json"), "utf8"));
  assert.equal(record.version, "0.1.3-dev.1");
});

test("update in a release project (the default) never moves to a dev tag: refused, nothing changed", (t) => {
  for (const config of [{}, { channel: "release" }]) {
    const p = project(t, { config: minimalConfig({ branches: { base: "main" }, ...config }) });
    const run = updateWith(devPackage(t, "0.1.3-dev.1"), p);
    assert.equal(run.status, 1, run.stdout + run.stderr);
    assert.match(run.stdout + run.stderr, /dev/);
    assert.match(run.stdout + run.stderr, /channel/, "the refusal names the setting");
    assert.equal(pinOf(p), PIN);
    assert.equal(fs.existsSync(path.join(p.main, ".trickster", "pkg", "v0.1.3-dev.1")), false);
  }
});

// ---------- sync

test("sync skill: a dev project with a newer tag runs the update (/trickster:update), a release project releases only", () => {
  const text = fs.readFileSync(path.join(ROOT, "skills", "sync", "SKILL.md"), "utf8");
  assert.match(text, /`channel`/);
  assert.match(text, /dev/);
  assert.match(text, /\/trickster:update/);
});

// ---------- rules (unit)

test("dev version order: prereleases before their release, numeric N", () => {
  const { compareVersions } = lib("lib", "dev-version");
  assert.ok(compareVersions("0.1.3-dev.2", "0.1.3") < 0);
  assert.ok(compareVersions("0.1.3", "0.1.3-dev.2") > 0);
  assert.equal(compareVersions("0.1.3-dev.2", "0.1.3-dev.2"), 0);
  const sorted = ["0.1.3", "0.1.3-dev.10", "0.1.2", "0.1.3-dev.2", "0.2.0-dev.1", "0.1.10"].sort(compareVersions);
  assert.deepEqual(sorted, ["0.1.2", "0.1.3-dev.2", "0.1.3-dev.10", "0.1.3", "0.1.10", "0.2.0-dev.1"]);
});

test("next dev version: the patch after the latest release, N one past the highest of that patch", () => {
  const { nextDevVersion } = lib("lib", "dev-version");
  assert.equal(nextDevVersion(["v0.1.1", "v0.1.2"]), "0.1.3-dev.1");
  assert.equal(nextDevVersion(["v0.1.2", "v0.1.2-dev.4", "v0.1.3-dev.1", "v0.1.3-dev.9"]), "0.1.3-dev.10");
  assert.equal(nextDevVersion(["v0.1.2", "v0.1.3-dev.2", "v0.1.3"]), "0.1.4-dev.1", "a release resets N");
});

test("newest version to move to: dev takes any newer tag, release never a dev one", () => {
  const { newestFor } = lib("lib", "dev-version");
  const tags = ["v0.1.2", "v0.1.3-dev.1", "v0.1.3-dev.2"];
  assert.equal(newestFor("dev", "0.1.3-dev.1", tags), "0.1.3-dev.2");
  assert.equal(newestFor("dev", "0.1.3-dev.2", tags), null, "nothing newer");
  assert.equal(newestFor("dev", "0.1.3-dev.2", [...tags, "v0.1.3"]), "0.1.3", "the release after its dev tags");
  assert.equal(newestFor("release", "0.1.2", tags), null, "a release project is offered releases only");
  assert.equal(newestFor("release", "0.1.2", [...tags, "v0.1.3"]), "0.1.3");
});

test("config channel: \"release\" (the default) or \"dev\", anything else refused naming the key", () => {
  const { validateConfig, withDefaults } = lib("lib", "config");
  for (const channel of ["release", "dev"]) assert.deepEqual(validateConfig({ version: 1, trickster: PIN, channel }), []);
  const errors = validateConfig({ version: 1, trickster: PIN, channel: "beta" });
  assert.equal(errors.length, 1); assert.match(errors[0], /^channel: /);
  assert.equal(withDefaults({ version: 1, trickster: PIN }).channel, "release");
});
