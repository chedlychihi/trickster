// Phase 2 (docs/specs/trickster.md, Order 2): the config loader and its schema (unknown keys and bad types refused,
// naming the key), branch names from the config (dev -> main by default, a single main allowed), the orchestration
// modes, the owner, retention, the source and usage-limit helpers, a child that never outlives its parent, the Claude
// Code deny list, and the git safety hooks (pre-commit, pre-merge-commit, pre-push) that read the branches from the
// config and fail closed. The state files themselves: test/journeys/state.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, PIN, minimalConfig, project, saveCopy, gitIn, tryGit, killIfOurs } = require("./helpers/project");

// Required inside each test: a module not built yet fails its own tests, never the whole file
const lib = (name) => require(path.join(ROOT, "scripts", "lib", name));
const CLI = path.join(ROOT, "bin", "trickster.js");
const cli = (args, options = {}) => spawnSync(process.execPath, [CLI, ...args], { encoding: "utf8", windowsHide: true, ...options });
const valid = (extra = {}) => ({ version: 1, trickster: PIN, ...extra });
const errorsOf = (raw) => lib("config").validateConfig(raw);
const DAY = 24 * 3600e3;

// --- the git safety hooks ----------------------------------------------------------------------------------------

const say = () => { const lines = []; return { lines, out: (line) => lines.push(line) }; };
const yes = async () => "yes";
const hooksPath = (cwd) => tryGit(cwd, "config", "--get", "core.hooksPath").stdout.trim();

/** A project with the pinned copy saved (what `trickster update` does) and the git hooks installed */
async function installed(t, options = {}) {
  const p = project(t, options);
  const copy = saveCopy(p.main, options.copy);
  const { installGitHooks } = lib("git-hooks");
  const log = say();
  assert.equal(await installGitHooks(p.wt, { isTTY: true, ask: yes, out: log.out }), true, log.lines.join("\n"));
  return { ...p, copy, log };
}

test("install: shows every change and every deny rule, then sets core.hooksPath and the deny list after the typed yes", async (t) => {
  const p = await installed(t);
  const summary = p.log.lines.join("\n");
  assert.match(summary, /core\.hooksPath/);
  assert.match(summary, /main.+dev|dev.+main/);
  assert.match(summary, /settings\.json/);
  const rules = lib("settings-deny").denyRules(lib("config").withDefaults(valid()));
  for (const item of rules) assert.ok(p.log.lines.some((line) => line.includes(item)), `not shown before the yes: ${item}`);
  const dir = hooksPath(p.wt);
  // real paths: git answers the long form, the temp folder may be an 8.3 short one (RUNNER~1 on CI)
  const real = (file) => fs.realpathSync.native(file).toLowerCase();
  assert.equal(real(dir), real(path.join(p.main, ".trickster", "githooks")), "in the clone's state folder");
  for (const hook of ["pre-commit", "pre-merge-commit", "pre-push"]) assert.ok(fs.existsSync(path.join(dir, hook)), hook);
  const settings = JSON.parse(fs.readFileSync(path.join(p.wt, ".claude", "settings.json"), "utf8"));
  assert.ok(settings.permissions.deny.includes("Bash(git push origin dev:*)"));
});

test("install: the stubs find the guard at hook time through the pinned copy, never a path of the installing package", async (t) => {
  const p = await installed(t);
  const slashes = (file) => file.split(/[\\/]/).join("/").toLowerCase();
  for (const hook of ["pre-commit", "pre-merge-commit", "pre-push"]) {
    const stub = fs.readFileSync(path.join(hooksPath(p.wt), hook), "utf8");
    // the whole stub, not only its target: no path of the installing package anywhere (an npx cache goes away)
    for (const root of [ROOT, fs.realpathSync.native(ROOT)]) assert.equal(slashes(stub).includes(slashes(root)), false, `${hook} names ${root}`);
    const target = /^node "([^"]+)" --git /m.exec(stub);
    assert.ok(target, hook);
    const real = (file) => fs.realpathSync.native(file);
    assert.equal(real(target[1]), real(path.join(p.main, ".trickster", "githooks", "pinned.js")), hook);
    assert.notEqual(real(target[1]), real(path.join(ROOT, "hooks", "pinned.js")), `${hook} names the installing package`);
  }
});

test("install: refused without a saved pinned copy, naming trickster update; nothing changed", async (t) => {
  const p = project(t);
  const { installGitHooks } = lib("git-hooks");
  await assert.rejects(installGitHooks(p.wt, { isTTY: true, ask: yes, out: () => {} }), /trickster update/);
  assert.equal(hooksPath(p.wt), "");
  assert.equal(fs.existsSync(path.join(p.wt, ".claude")), false);
});

test("install: doctor --git-hooks runs from Claude's shell without a question (the owner's OK is setup's summary)", async (t) => {
  const p = project(t);
  saveCopy(p.main);
  const run = cli(["doctor", "--git-hooks"], { cwd: p.wt });
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.doesNotMatch(run.stdout + run.stderr, /Type yes|interactive terminal/);
  assert.match(hooksPath(p.wt), /githooks$/);
});

test("pre-commit: refused on main and on dev, allowed on a story branch", async (t) => {
  const p = await installed(t);
  const onMain = tryGit(p.main, "commit", "--allow-empty", "-m", "x");
  assert.notEqual(onMain.status, 0);
  assert.match(onMain.stderr + onMain.stdout, /main/);
  assert.match(onMain.stderr + onMain.stdout, /protected/);
  gitIn(p.main, "switch", "-q", "-c", "dev");
  assert.notEqual(tryGit(p.main, "commit", "--allow-empty", "-m", "x").status, 0, "dev is guarded too");
  const story = tryGit(p.wt, "commit", "--allow-empty", "-m", "x");
  assert.equal(story.status, 0, story.stderr);
});

test("pre-merge-commit: a local merge into main refused", async (t) => {
  const p = await installed(t);
  fs.writeFileSync(path.join(p.wt, "a.txt"), "a");
  gitIn(p.wt, "add", "a.txt");
  gitIn(p.wt, "commit", "-q", "-m", "a");
  fs.writeFileSync(path.join(p.main, "b.txt"), "b"); // main moved too: a real merge commit, not a fast-forward
  gitIn(p.main, "add", "b.txt");
  assert.notEqual(tryGit(p.main, "commit", "-q", "-m", "b").status, 0);
  gitIn(p.main, "-c", "core.hooksPath=", "commit", "-q", "-m", "b"); // the test's own setup step, around the hook
  const merge = tryGit(p.main, "merge", "--no-ff", "--no-edit", "feature/x");
  assert.notEqual(merge.status, 0);
  assert.match(merge.stderr + merge.stdout, /Merge refused/);
});

test("pre-push: pushing to main or dev refused, a story branch allowed", async (t) => {
  const p = await installed(t);
  const remote = path.join(p.dir, "remote.git");
  gitIn(p.dir, "init", "-q", "--bare", remote);
  gitIn(p.main, "remote", "add", "origin", remote);
  assert.equal(tryGit(p.wt, "push", "-q", "origin", "feature/x").status, 0);
  for (const target of ["feature/x:main", "feature/x:dev", "HEAD:refs/heads/dev"]) {
    const push = tryGit(p.wt, "push", "-q", "origin", target);
    assert.notEqual(push.status, 0, target);
    assert.match(push.stderr, /Push refused/, target);
  }
  assert.equal(tryGit(p.dir, "--git-dir", remote, "rev-parse", "--verify", "--quiet", "refs/heads/dev").status, 1, "dev never reached the remote");
});

test("the hooks read the branches from the config: a single-main project guards main only", async (t) => {
  const p = await installed(t, { config: minimalConfig({ branches: { base: "main", live: "main" } }) });
  gitIn(p.wt, "switch", "-q", "-c", "dev");
  assert.equal(tryGit(p.wt, "commit", "--allow-empty", "-m", "x").status, 0, "dev is a normal branch here");
  assert.notEqual(tryGit(p.main, "commit", "--allow-empty", "-m", "x").status, 0);
});

test("fail closed: a bad or missing config refuses every commit, naming the problem", async (t) => {
  const p = await installed(t);
  const config = path.join(p.wt, "trickster.config.json");
  fs.writeFileSync(config, minimalConfig({ branchez: {} }));
  const bad = tryGit(p.wt, "commit", "--allow-empty", "-m", "x");
  assert.notEqual(bad.status, 0);
  assert.match(bad.stderr + bad.stdout, /branchez: unknown key/);
  fs.rmSync(config);
  const missing = tryGit(p.wt, "commit", "--allow-empty", "-m", "x");
  assert.notEqual(missing.status, 0);
  assert.match(missing.stderr + missing.stdout, /trickster\.config\.json/);
});

test("fail closed: a guard that crashes refuses the commit, even on a story branch", async (t) => {
  const crash = (copy) => fs.writeFileSync(path.join(copy, "scripts", "git-guard.js"), "throw new Error('kaboom');\n");
  const p = await installed(t, { copy: { change: crash } });
  assert.notEqual(tryGit(p.wt, "commit", "--allow-empty", "-m", "x").status, 0);
});

test("fail closed: a pinned copy gone or changed after the install refuses commit and push, naming trickster update", async (t) => {
  const p = await installed(t);
  fs.writeFileSync(path.join(p.copy, "scripts", "extra.js"), "// changed after update recorded the SHA\n");
  const changed = tryGit(p.wt, "commit", "--allow-empty", "-m", "x");
  assert.notEqual(changed.status, 0);
  assert.match(changed.stderr, /SHA/);
  assert.match(changed.stderr, /trickster update/);
  fs.rmSync(p.copy, { recursive: true, force: true });
  const gone = tryGit(p.wt, "commit", "--allow-empty", "-m", "x");
  assert.notEqual(gone.status, 0);
  assert.match(gone.stderr, /missing/);
  assert.match(gone.stderr, /trickster update/);
  const remote = path.join(p.dir, "remote.git");
  gitIn(p.dir, "init", "-q", "--bare", remote);
  gitIn(p.main, "remote", "add", "origin", remote);
  assert.notEqual(tryGit(p.wt, "push", "-q", "origin", "feature/x").status, 0, "a push too");
});

// --- the first push to an empty remote (#791) --------------------------------------------------------------------

const oneMain = { config: minimalConfig({ branches: { base: "main", live: "main" } }) };
const emptyRemote = (p, name = "remote") => {
  const remote = path.join(p.dir, `${name}.git`);
  gitIn(p.dir, "init", "-q", "--bare", remote);
  return remote;
};
const headsOf = (remote) => gitIn(remote, "for-each-ref", "--format=%(refname) %(objectname)", "refs/heads").trim();
const refused = (push, remote, heads) => {
  assert.notEqual(push.status, 0);
  assert.match(push.stderr, /Push refused: main is protected/);
  assert.equal(headsOf(remote), heads, "the remote did not change");
};

test("pre-push: the first push of the base branch to an empty remote passes, the next one is refused", { timeout: 60000 }, async (t) => {
  const p = await installed(t, oneMain);
  const remote = emptyRemote(p);
  gitIn(p.main, "remote", "add", "origin", remote);
  const first = tryGit(p.main, "push", "-q", "origin", "main");
  assert.equal(first.status, 0, first.stderr);
  const heads = headsOf(remote);
  assert.match(heads, /^refs\/heads\/main /);
  gitIn(p.main, "-c", "core.hooksPath=", "commit", "-q", "--allow-empty", "-m", "later"); // setup, around the hook
  refused(tryGit(p.main, "push", "-q", "origin", "main"), remote, heads);
});

test("pre-push: on an empty remote only the base branch passes, not the live branch", { timeout: 60000 }, async (t) => {
  const p = await installed(t); // base dev, live main
  const remote = emptyRemote(p);
  gitIn(p.main, "remote", "add", "origin", remote);
  refused(tryGit(p.wt, "push", "-q", "origin", "HEAD:main"), remote, "");
  const base = tryGit(p.wt, "push", "-q", "origin", "HEAD:dev");
  assert.equal(base.status, 0, base.stderr);
});

test("pre-push: refuses the base branch when the remote has any branch, even without the base", { timeout: 60000 }, async (t) => {
  const p = await installed(t, oneMain);
  const remote = emptyRemote(p);
  gitIn(p.main, "remote", "add", "origin", remote);
  gitIn(p.wt, "push", "-q", "origin", "feature/x");
  const heads = headsOf(remote);
  refused(tryGit(p.main, "push", "-q", "origin", "main"), remote, heads);
});

test("pre-push: reads the URL git pushes to, not the remote's empty fetch URL", { timeout: 60000 }, async (t) => {
  const p = await installed(t, oneMain);
  const full = emptyRemote(p, "full");
  gitIn(p.wt, "push", "-q", full, "feature/x");
  gitIn(p.main, "remote", "add", "origin", emptyRemote(p, "fetch"));
  gitIn(p.main, "remote", "set-url", "--push", "origin", full);
  const heads = headsOf(full);
  refused(tryGit(p.main, "push", "-q", "origin", "main"), full, heads);
});

// git runs pre-push only after it reached the remote, so an unreadable one is shown to the guard directly
test("pre-push: refuses the base branch when the remote cannot be read or is not named", { timeout: 60000 }, (t) => {
  const p = project(t, oneMain);
  gitIn(p.main, "remote", "add", "origin", emptyRemote(p)); // an empty origin must not stand in for the named URL
  const input = `refs/heads/main ${"1".repeat(40)} refs/heads/main ${"0".repeat(40)}\n`;
  for (const args of [[], ["origin", path.join(p.dir, "gone.git")]]) {
    const run = spawnSync(process.execPath, [path.join(ROOT, "scripts", "git-guard.js"), "pre-push", ...args], { cwd: p.main, input, encoding: "utf8", windowsHide: true, timeout: 30000 });
    assert.equal(run.status, 1, `${args.join(" ")}: ${run.stderr}`);
    assert.match(run.stderr, /refused/i);
  }
});

test("the plugin stub reads state.dir from the config", (t) => {
  const { inspect } = require(path.join(ROOT, "hooks", "pinned.js"));
  const p = project(t, { config: minimalConfig({ state: { dir: ".state/trickster" } }) });
  assert.match(inspect(p.wt).problem, /[\\/]\.state[\\/]trickster[\\/]pkg[\\/]/);
  const outside = project(t, { config: minimalConfig({ state: { dir: "../x" } }) });
  assert.match(inspect(outside.wt).problem, /state\.dir/);
});
