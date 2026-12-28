// The dev pin, Test plan 4 (docs/features/install-and-update.md, Flow 2-4, "Busy main", "Locks"): `trickster merge` on the dev
// channel, after the merge and the tag, updates the main checkout (pull, the plugin through the claude CLI, the new
// plugin's update, current.json), or skips it with one line when the main checkout is busy; two updates at once run the
// claude steps once. Fake gh and a bare remote (as test/ship/setup-install-part3.test.js), the fake claude through
// TRICKSTER_CLAUDE and a temp home whose plugin cache holds the new plugin (test/helpers/dev-pin.js). Never the real claude.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { minimalConfig, gitIn, PIN, ROOT, templateSet } = require("../helpers/project");
const { laneOf } = require("../helpers/merge-gate");
const { put, read } = require("../helpers/ship");
const { NEWER, setCurrent, currentOf, tagRepo, claudeHome, laneLock, temp, VERSION_FILES, devMerge, VERSION, BEFORE } = require("../helpers/dev-pin");
const { sourceRepo } = require("../helpers/source");
const { FLOW, publicEnv } = require("../helpers/ci-flow");
const { fastClock, NAMES, both } = require("../helpers/ci-clock");
const { generate } = require("../../scripts/install/ci-workflow");
const { FORMAT } = require("../../scripts/lib/config");
const { OWNER } = require(path.join(ROOT, "hooks", "pinned.js"));

// the git fixture built once per file and copied per test (#711); a test that wrote into a template fails the file
const tpls = templateSet();
test.after(() => { try { tpls.check(); } finally { tpls.dispose(); } });
const merging = (t, claude = {}, options = {}) => devMerge(t, claude, { template: tpls, ...options });

const SKIP = (reason) => `Update skipped: ${reason}; run /trickster:update`;
const nonEmpty = (text) => text.split(/\r?\n/).filter((line) => line.trim());

test("dev merge, main checkout clean on main: merged and tagged, then pulled, the plugin moved, current.json moved, /reload-plugins last", { timeout: 240000 }, (t) => {
  const p = merging(t);
  const run = p.merge();
  assert.equal(run.status, 0, p.say(run));
  const merged = read(p.file)[0].mergeCommit.oid;
  assert.equal(p.tagAt(`v${VERSION}`), merged, "the tag stands as today");
  assert.equal(p.git("rev-parse", "HEAD").trim(), merged, "the main checkout pulled the merge");
  const calls = p.claude.calls().map((one) => one.args.join(" "));
  assert.ok(calls.includes("plugin marketplace update trickster") && calls.includes("plugin update trickster@trickster"), calls.join("\n"));
  for (const call of p.claude.calls()) assert.equal(fs.realpathSync.native(call.cwd).toLowerCase(), fs.realpathSync.native(p.main).toLowerCase());
  assert.equal(p.claude.updates().length, 1, "the new plugin's update ran once");
  assert.equal(currentOf(p.main).version, VERSION);
  assert.equal(nonEmpty(run.stdout).at(-1), `Updated this clone to ${VERSION}: type /reload-plugins (unknown changed)`);
});

// #389 (spec remote-refs): the Version commit goes onto origin's main, never onto a tag named origin/main (here a
// commit conflicting with the PR's A/input.txt): the PR is up to date with the branch, so it merges and is tagged
test("dev merge: a tag named origin/main is not the base the Version commit merges onto: merged and tagged", { timeout: 240000 }, (t) => {
  const p = merging(t);
  p.git("checkout", "-q", "--detach");
  put(p.main, "A/input.txt", "from the tag\n"); p.git("add", "-A"); p.git("commit", "-qm", "the tag's commit");
  p.git("tag", "origin/main"); p.git("checkout", "-q", "main");
  const run = p.merge();
  assert.equal(run.status, 0, p.say(run));
  assert.equal(p.tagAt(`v${VERSION}`), read(p.file)[0].mergeCommit.oid);
});

const BUSY = [
  ["an uncommitted change", "the main checkout has uncommitted changes", (p) => fs.appendFileSync(path.join(p.main, ".gitignore"), "more/\n")],
  ["another branch", "the main checkout is on side, not main", (p) => p.git("switch", "-q", "-c", "side")],
  ["a live lane lock naming it", "a check is running in the main checkout", (p) => laneLock(p.claude.home, p.main)],
];
for (const [what, reason, make] of BUSY) {
  test(`dev merge, main checkout busy (${what}): merged and tagged, the update skipped with its reason`, { timeout: 240000 }, (t) => {
    const p = merging(t);
    make(p);
    const head = p.git("rev-parse", "HEAD").trim();
    const current = fs.readFileSync(p.current);
    const run = p.merge();
    assert.equal(run.status, 0, p.say(run));
    assert.equal(read(p.file)[0].state, "MERGED");
    assert.equal(p.tagAt(`v${VERSION}`), read(p.file)[0].mergeCommit.oid);
    assert.ok(nonEmpty(run.stdout).includes(SKIP(reason)), p.say(run));
    assert.ok(fs.readFileSync(p.current).equals(current), "current.json unchanged");
    assert.equal(p.git("rev-parse", "HEAD").trim(), head, "nothing pulled");
    assert.deepEqual(p.claude.calls(), [], "no claude call");
  });
}

test("dev merge: an untracked file alone does not make the main checkout busy", { timeout: 240000 }, (t) => {
  const p = merging(t);
  put(p.main, "notes é.txt", "mine");
  const run = p.merge();
  assert.equal(run.status, 0, p.say(run));
  assert.equal(currentOf(p.main).version, VERSION);
  assert.ok(fs.existsSync(path.join(p.main, "notes é.txt")), "the untracked file kept");
});

// #265: PR #108's head carried the version one commit below its tip; the merge pushed an empty "Version" commit
test("dev merge: a head whose version files already carry the version, under a later commit, merges as is with no new commit", { timeout: 240000 }, (t) => {
  const p = merging(t);
  for (const file of VERSION_FILES) put(p.wt, file, `${JSON.stringify({ name: "shop", version: VERSION }, null, 2)}\n`);
  gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", `Version ${VERSION}`);
  p.commit("A/input.txt", "three", "later work");
  const head = p.publish();
  const run = p.merge();
  assert.equal(run.status, 0, p.say(run));
  assert.equal(p.remoteGit("rev-parse", "refs/heads/feature/x"), head, "no commit pushed on the PR's branch");
  assert.equal(read(p.file)[0].mergeCommit.oid, head, "the PR's own head is merged");
  assert.equal(p.tagAt(`v${VERSION}`), head);
});

test("dev merge: a head where only package.json carries the version still gets the Version commit", { timeout: 240000 }, (t) => {
  const p = merging(t);
  put(p.wt, "package.json", `${JSON.stringify({ name: "shop", version: VERSION }, null, 2)}\n`);
  gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", "package.json alone at the version");
  const head = p.publish();
  const run = p.merge();
  assert.equal(run.status, 0, p.say(run));
  const tip = p.remoteGit("rev-parse", "refs/heads/feature/x");
  assert.notEqual(tip, head, "a commit pushed on the PR's branch");
  assert.equal(p.remoteGit("log", "-1", "--format=%s", tip), `Version ${VERSION}`);
  for (const file of ["package.json", ".claude-plugin/plugin.json"]) assert.equal(JSON.parse(p.remoteGit("show", `${tip}:${file}`)).version, VERSION, file);
});

test("dev merge: the CLI fallback (local scope, no #ref) edits the settings, the main checkout is left clean", { timeout: 240000 }, (t) => {
  const p = merging(t, { moves: false, extra: { FAKE_CLAUDE_DIRTY: "1" } });
  const run = p.merge();
  assert.equal(run.status, 0, p.say(run));
  const calls = p.claude.calls().map((one) => one.args.join(" "));
  assert.ok(calls.includes("plugin marketplace remove trickster --scope local"), calls.join("\n"));
  assert.ok(calls.includes(`plugin marketplace add ${OWNER}/trickster --scope local --sparse .claude-plugin agents bin hooks rules scripts skills`), calls.join("\n"));
  assert.ok(calls.includes("plugin install trickster@trickster --scope local"), calls.join("\n"));
  assert.equal(p.dirty(), "", "no tracked change left in the main checkout");
  assert.equal(currentOf(p.main).version, VERSION);
});

// #720 (docs/features/install-and-update.md, Test plan 7): the new plugin's update is the real one here (a wrapper in the plugin
// cache runs this checkout's CLI in-process, so the merge's lock and pid rules hold), the workflow on the base is canonical
// for a saved pin: the merge's update must leave the main checkout clean, or the next merge's update is skipped.
test("dev merge on the github route: the update leaves the fixed workflow alone, so the main checkout stays clean for the next merge", { timeout: 240000 }, (t) => {
  const gate = { version: FORMAT, trickster: "dev", prGate: { ci: "github", requiredChecks: NAMES, ciWaitMinutes: 3 } };
  const A = "a".repeat(40), flow = generate(A);
  const p = merging(t, {}, { gate, base: { [FLOW]: flow } });
  put(p.main, ".trickster/pkg/v" + BEFORE + ".json", JSON.stringify({ version: BEFORE, commit: A }));
  Object.assign(p.env, publicEnv());
  put(p.dir, "github.json.statuses", "{}");
  put(p.dir, "github.json.checks", JSON.stringify({ 1: both() }));
  fastClock(p);
  const wrapper = path.join(p.claude.home, ".claude", "plugins", "cache", "trickster", "trickster", VERSION, "bin", "trickster.js");
  const source = sourceRepo(t).dir;
  p.claude.setBin(`Promise.resolve(require(${JSON.stringify(path.join(ROOT, "bin", "trickster.js"))}).main(["update", "--source", ${JSON.stringify(source)}])).then((code) => { process.exitCode = code; });\n`);
  const run = p.merge();
  assert.equal(run.status, 0, p.say(run));
  assert.equal(nonEmpty(run.stdout).at(-1), `Updated this clone to ${VERSION}: type /reload-plugins (unknown changed)`, p.say(run));
  assert.equal(fs.readFileSync(path.join(p.main, FLOW), "utf8"), flow, "the workflow still names the saved pin");
  assert.equal(p.dirty(), "", "the main checkout is clean: the next merge's update is not skipped");
});

// ---------- the update lock

/** A child run of `trickster update --latest`, stopped after the test */
function start(t, cwd, args, env) {
  const child = spawn(process.execPath, [path.join(ROOT, "bin", "trickster.js"), ...args], { cwd, env: { ...process.env, ...env }, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
  let output = "";
  child.stdout.on("data", (data) => { output += data; }); child.stderr.on("data", (data) => { output += data; });
  const done = new Promise((resolve, reject) => { child.on("error", reject); child.on("close", (code) => resolve({ code, output })); });
  t.after(() => { if (child.exitCode === null) child.kill(); });
  return done;
}
const until = async (check, what) => {
  const end = Date.now() + 60000;
  while (!check()) { if (Date.now() > end) throw new Error(`timed out waiting for ${what}`); await new Promise((resolve) => setTimeout(resolve, 50)); }
};

test("race: two updates at once in one clone run the claude steps once; the other prints the skip line", { timeout: 180000 }, async (t) => {
  const p = tpls.copy(t, { config: minimalConfig({ version: 3, trickster: "dev", channel: "dev", branches: { base: "main" } }) });
  setCurrent(p.main, PIN);
  const release = path.join(temp(t), "go");
  const claude = claudeHome(t, { main: p.main, from: PIN, to: NEWER, extra: { FAKE_CLAUDE_WAIT: release } });
  t.after(() => { try { fs.writeFileSync(release, "go"); } catch { /* the folder is gone */ } }); // a held fake claude ends at once
  const args = ["update", "--latest", "--source", tagRepo(t, [`v${PIN}`, `v${NEWER}`])];
  let ended = false;
  const first = start(t, p.main, args, claude.env).finally(() => { ended = true; });
  await until(() => claude.calls().length > 0 || ended, "the first update's claude call");
  const second = await start(t, p.main, args, claude.env);
  assert.equal(second.code, 0, second.output);
  assert.ok(nonEmpty(second.output).includes("Update skipped: another trickster update is running in this clone"), second.output);
  fs.writeFileSync(release, "go");
  const done = await first;
  assert.equal(done.code, 0, done.output);
  assert.equal(nonEmpty(done.output).at(-1), `Updated to ${NEWER}: type /reload-plugins (unknown changed)`);
  assert.equal(claude.calls().filter((one) => one.args.join(" ") === "plugin marketplace update trickster").length, 1, "the claude steps ran once");
  assert.equal(currentOf(p.main).version, NEWER);
});

// #733 (spec version-only-second-gate): on the dev channel a local gate runs once, on the Version commit
const gates = (run) => (run.stdout.match(/^Merge gate: PR #\d+ at /gm) || []).length;
const retro = (p) => { const file = path.join(p.state, "stories.json"); return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")).items.flatMap((item) => (item.log || []).filter((entry) => entry.type === "retro")) : []; };
const pushedNothing = (p) => {
  assert.equal(p.remoteGit("rev-parse", "refs/heads/feature/x"), p.prHead, "the PR's head as it was");
  assert.equal(p.remoteGit("tag", "--list", "v0.1.3*"), "", "no tag");
};

test("dev merge, local route: a lane the Version commit cannot reuse (it reads the version files) runs once, in one gate", { timeout: 240000 }, (t) => {
  const p = merging(t, {}, { lanes: [laneOf("A", "A", ["A/**"]), laneOf("V", "A", ["A/**", "package.json"]), laneOf("B", "B", ["B/**"])] });
  const run = p.merge();
  assert.equal(run.status, 0, p.say(run));
  assert.deepEqual(p.ran().sort(), ["A", "B", "V"], "each lane once");
  assert.equal(gates(run), 1, "one gate line: the Version commit's");
  assert.equal(p.tagAt(`v${VERSION}`), read(p.file)[0].mergeCommit.oid);
});

test("dev merge, red gate: nothing pushed, no tag, the red record names the PR", { timeout: 240000 }, (t) => {
  const p = merging(t);
  p.onBase("B/old.txt", "BROKEN"); gitIn(p.wt, "merge", "-q", "--no-edit", "main"); p.prHead = p.publish();
  const run = p.merge();
  assert.notEqual(run.status, 0, p.say(run));
  assert.match(p.say(run), /Merge gate red: lane B/);
  assert.ok(p.say(run).includes(`is the Version commit of PR #1 at ${p.prHead.slice(0, 7)}, not pushed`), p.say(run));
  pushedNothing(p);
  assert.equal(p.merged(), false);
  assert.ok(retro(p).some((entry) => entry.signal === "merge-gate" && entry.subject === "PR #1"), JSON.stringify(retro(p)));
});

test("dev merge, behind the base: brought up to date, one gate on the Version commit, merged and tagged", { timeout: 240000 }, (t) => {
  const p = merging(t);
  p.prHead = p.remoteGit("rev-parse", "refs/heads/feature/x");
  p.onBase("B/base.txt", "base\n");
  const run = p.merge();
  assert.equal(run.status, 0, p.say(run));
  assert.equal(gates(run), 1, p.say(run));
  const tip = p.remoteGit("rev-parse", "refs/heads/feature/x");
  assert.equal(p.remoteGit("log", "-1", "--format=%s", tip), `Version ${VERSION}`);
  assert.equal(p.remoteGit("log", "-1", "--format=%P", `${tip}^`).split(" ")[0], p.prHead, "the base merged into the head is the Version commit's parent");
  assert.equal(p.tagAt(`v${VERSION}`), read(p.file)[0].mergeCommit.oid);
});

test("dev merge, behind the base with a conflict: refused, nothing pushed, the merge-conflict record kept (guard)", { timeout: 240000 }, (t) => {
  const p = merging(t);
  p.prHead = p.remoteGit("rev-parse", "refs/heads/feature/x");
  p.onBase("A/input.txt", "from the base\n");
  const run = p.merge();
  assert.notEqual(run.status, 0, p.say(run));
  assert.match(p.say(run), /conflict/i);
  pushedNothing(p);
  assert.equal(p.merged(), false);
  assert.ok(retro(p).some((entry) => entry.signal === "merge-conflict" && /A\/input\.txt/.test(entry.evidence)), JSON.stringify(retro(p)));
});

test("dev merge, a retry whose head already is the Version commit: gated once, merged, tagged (guard)", { timeout: 240000 }, (t) => {
  const p = merging(t);
  for (const file of VERSION_FILES) put(p.wt, file, `${JSON.stringify({ name: "shop", version: VERSION }, null, 2)}\n`);
  gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", `Version ${VERSION}`);
  const head = p.publish();
  const run = p.merge();
  assert.equal(run.status, 0, p.say(run));
  assert.equal(gates(run), 1, p.say(run));
  assert.equal(p.remoteGit("rev-parse", "refs/heads/feature/x"), head, "no commit on top");
  assert.equal(p.tagAt(`v${VERSION}`), head);
});
