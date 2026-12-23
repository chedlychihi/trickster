// #1193 part B (docs/specs/never-stuck.md, values 5 to 8): an update ends with the plugin and the project on one version, or
// changes nothing. Real CLI runs in a throwaway project with an origin; `claude` is the fake script (TRICKSTER_CLAUDE), whose
// `marketplace remove` also drops the install record, as the real one does; the tags come from a local repository.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { project, minimalConfig, bareRemote, gitIn, ROOT, PIN } = require("../helpers/project");
const { sourceRepo } = require("../helpers/source");
const { temp, tagRepo, claudeHome, setCurrent, currentOf, devMerge } = require("../helpers/dev-pin");
const { FORMAT } = require(path.join(ROOT, "scripts", "lib", "config.js"));
const { ASK, DENY } = require(path.join(ROOT, "scripts", "install", "plugin-settings.js"));
const { FOLDERS } = require(path.join(ROOT, "scripts", "install", "source.js"));
const { OWNER } = require(path.join(ROOT, "hooks", "pinned.js"));

const slow = { timeout: 240000 };
const CONFIG = "trickster.config.json", SETTINGS = path.join(".claude", "settings.json"), NOTES = "notes é.txt";
const PLUGIN = "trickster@trickster";
const MINE = "Bash(my own tool)";
const PRIOR = PIN.replace(/-dev\.(\d+)$/, (_, n) => `-dev.${Number(n) - 1}`); // the version before this package
const UNTOUCHED = /The plugin was not touched/;
const text = (value) => `${JSON.stringify(value, null, 2)}\n`;
const read = (file) => JSON.parse(fs.readFileSync(file, "utf8"));

/**
 * A project on `from` (plugin and clone), its settings committed without trickster's rules, pushed to its origin.
 * `to`: the version the plugin lands on. `real`: the new plugin's own update is this package's real one (`to` is then PIN).
 */
function scene(t, { from = "0.3.0-dev.1", to = "0.3.0-dev.2", channel = "dev", moves = true, real = false, extra = {} } = {}) {
  const p = project(t, { config: minimalConfig({ version: FORMAT, trickster: undefined, channel, branches: { base: "main" } }) });
  p.settings = path.join(p.main, SETTINGS);
  for (const dir of [p.main, p.wt]) {
    fs.mkdirSync(path.join(dir, ".claude"));
    fs.writeFileSync(path.join(dir, SETTINGS), text({ permissions: { allow: ["Read"] } }));
    fs.writeFileSync(path.join(dir, NOTES), "one\n");
    gitIn(dir, "add", "-A"); gitIn(dir, "commit", "-qm", "settings and notes");
  }
  p.remote = bareRemote(p);
  p.git("branch", "--set-upstream-to=origin/main", "main");
  p.claude = claudeHome(t, { main: p.main, from, to, moves, extra: { FAKE_CLAUDE_DROPS: "1", ...extra } });
  p.records = path.join(p.claude.home, ".claude", "plugins", "installed_plugins.json");
  p.claude.env.FAKE_CLAUDE_RECORDS = p.records;
  p.installed = (...list) => fs.writeFileSync(p.records, JSON.stringify({ version: 2, plugins: { [PLUGIN]: list } }));
  p.plugin = () => read(p.records).plugins[PLUGIN].map((one) => one.version);
  p.installed({ scope: channel === "dev" ? "local" : "project", projectPath: p.main, version: from });
  setCurrent(p.main, from);
  fs.writeFileSync(path.join(p.main, ".trickster", "format.json"), JSON.stringify({ format: FORMAT, version: from })); // --auto migrates nothing
  if (real) {
    const source = sourceRepo(t).dir, cli = path.join(ROOT, "bin", "trickster.js");
    p.claude.setBin(`Promise.resolve(require(${JSON.stringify(cli)}).main(["update", "--source", ${JSON.stringify(source)}, ...process.argv.slice(2).filter((one) => one === "--auto")])).then((code) => { process.exitCode = code; });\n`);
  }
  p.update = (args, env = {}) => {
    const ran = spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "update", ...args], { cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 120000, env: { ...process.env, ...p.claude.env, ...env } });
    return { status: ran.status, text: `${ran.stdout}\n${ran.stderr}`, lines: ran.stdout.split(/\r?\n/) };
  };
  p.calls = () => p.claude.calls().map((one) => one.args.join(" "));
  p.addAllow = (dir = p.main) => {
    const file = path.join(dir, SETTINGS), now = read(file);
    fs.writeFileSync(file, text({ ...now, permissions: { ...now.permissions, allow: [...now.permissions.allow, MINE] } }));
  };
  p.head = () => p.git("rev-parse", "HEAD").trim();
  return p;
}
const real = (t, options = {}) => scene(t, { from: PRIOR, to: PIN, real: true, ...options });
const onOne = (p, version) => assert.deepEqual([...p.plugin(), currentOf(p.main).version], [version, version], "the plugin and this clone are on one version");

/** Another clone commits `files` (name → text) on main and pushes */
function pushedElsewhere(p, files) {
  const other = path.join(p.dir, "other clone ñ");
  gitIn(p.dir, "clone", "-q", "-b", "main", p.remote, other);
  for (const [key, value] of [["user.email", "t@example.com"], ["user.name", "t"], ["commit.gpgsign", "false"]]) gitIn(other, "config", key, value);
  for (const [name, body] of Object.entries(files)) fs.writeFileSync(path.join(other, name), body);
  gitIn(other, "add", "-A"); gitIn(other, "commit", "-qm", "another clone"); gitIn(other, "push", "-q", "origin", "main");
  return gitIn(other, "rev-parse", "HEAD").trim();
}

// ---------- value 5: checks first

test("a clean checkout whose committed settings lack trickster's rules ends on the new version", slow, (t) => {
  const p = real(t);
  const ran = p.update(["--from-chat", PIN]);
  assert.equal(ran.status, 0, ran.text);
  onOne(p, PIN);
  const { permissions } = read(p.settings);
  assert.deepEqual([permissions.allow, ASK.every((rule) => permissions.ask?.includes(rule))], [["Read"], true]);
});

const BLOCKED = [
  ["an unsaved file", (p) => fs.appendFileSync(path.join(p.main, NOTES), "mine\n"), /uncommitted files in the main checkout: .*notes é\.txt/],
  ["the user's own settings line", (p) => p.addAllow(), /uncommitted files in the main checkout: \.claude\/settings\.json/],
  ["a diverged branch", (p) => { pushedElsewhere(p, { [NOTES]: "theirs\n" }); fs.writeFileSync(path.join(p.main, NOTES), "ours\n"); p.git("commit", "-qam", "ours"); }, /diverged from origin\/main/],
  ["tags that cannot be read", () => ({ TRICKSTER_SOURCE: path.join(ROOT, "no such repository") }), /repository cannot be read/],
];
test("what would stop the update stops it before the plugin moves, every byte as it was", slow, async (t) => {
  for (const [what, make, reason] of BLOCKED) {
    await t.test(what, slow, (t) => {
      const p = scene(t);
      const env = make(p) || {};
      const files = [p.settings, path.join(p.main, NOTES), path.join(p.main, CONFIG), p.records];
      const bytes = () => files.map((file) => fs.readFileSync(file, "utf8"));
      const [before, head] = [bytes(), p.head()];
      const ran = p.update(["--from-chat", "0.3.0-dev.2"], env);
      assert.equal(ran.status, 1, ran.text);
      assert.match(ran.text, reason);
      assert.match(ran.text, UNTOUCHED);
      assert.deepEqual(p.calls(), [], "no claude call");
      assert.deepEqual([...bytes(), p.head()], [...before, head]);
    });
  }
});

// ---------- value 6: the settings file

test("settings lines an older version left are no blocker, and are backed up", slow, (t) => {
  const p = real(t);
  fs.writeFileSync(p.settings, text({ permissions: { deny: DENY.slice(0, 1), ask: ASK.slice(0, 5).reverse(), allow: ["Read"] } }));
  const ran = p.update(["--from-chat", PIN]);
  assert.equal(ran.status, 0, ran.text);
  onOne(p, PIN);
  assert.equal(fs.readdirSync(path.join(p.main, ".git", "trickster", "update-reset")).length, 1, "one diff backup");
});

for (const [how, args] of [["asked in the chat", () => ["--from-chat", PIN]], ["at session start", (t) => ["--latest", "--source", tagRepo(t, [`v${PRIOR}`, `v${PIN}`])]]]) {
  test(`settings another clone pushed are pulled under trickster's uncommitted rules, which are there again after it (${how})`, slow, (t) => {
    const p = real(t);
    fs.writeFileSync(p.settings, text({ permissions: { allow: ["Read"], ask: ASK, deny: DENY } }));
    const tip = pushedElsewhere(p, { [SETTINGS]: text({ permissions: { allow: ["Read", "WebFetch"] } }) });
    const ran = p.update(args(t));
    assert.equal(ran.status, 0, ran.text);
    assert.equal(p.head(), tip, "pulled");
    onOne(p, PIN);
    const { permissions } = read(p.settings);
    assert.deepEqual(permissions.allow, ["Read", "WebFetch"]);
    assert.ok(ASK.every((rule) => permissions.ask?.includes(rule)) && DENY.every((rule) => permissions.deny?.includes(rule)), "trickster's rules are there");
  });
}

test("the user's own settings line survives the update, on another branch and in a worktree with an old install record", slow, (t) => {
  const p = scene(t);
  p.git("switch", "-q", "-c", "side");
  for (const dir of [p.main, p.wt]) p.addAllow(dir);
  p.installed({ scope: "local", projectPath: p.main, version: "0.3.0-dev.1" }, { scope: "project", projectPath: p.wt, version: "0.3.0-dev.1" });
  const ran = p.update(["--from-chat", "0.3.0-dev.2"]);
  assert.equal(ran.status, 0, ran.text);
  for (const dir of [p.main, p.wt]) assert.ok(read(path.join(dir, SETTINGS)).permissions?.allow.includes(MINE), dir);
});

// ---------- value 7: a newer version

for (const [when, moves] of [["at the update", true], ["at the new install", false]]) {
  test(`a newer version that lands ${when} is taken and named`, slow, (t) => {
    const p = scene(t, { to: "0.3.0-dev.3", moves });
    const ran = p.update(["--from-chat", "0.3.0-dev.2"]);
    assert.equal(ran.status, 0, ran.text);
    assert.match(ran.text, /trickster 0\.3\.0-dev\.3 came out during the update: taking it instead of 0\.3\.0-dev\.2/);
    onOne(p, "0.3.0-dev.3");
    assert.equal(p.calls().filter((line) => line.includes("plugin install")).length, moves ? 0 : 1);
  });
}

test("a dev project that lands on a release of the same major takes it, never called a major", slow, (t) => {
  const p = scene(t, { to: "0.3.0" });
  const ran = p.update(["--from-chat", "0.3.0-dev.2"]);
  assert.equal(ran.status, 0, ran.text);
  assert.match(ran.text, /trickster 0\.3\.0 is a release and newer than 0\.3\.0-dev\.2: taking it/);
  assert.doesNotMatch(ran.text, /major/);
  onOne(p, "0.3.0");
});

const CHANNELS = [["stable", "0.3.0", "0.3.1"], ["dev", "0.3.1-dev.1", "0.3.1-dev.2"]];
test("a new major that is out stops the update before the plugin moves, in the chat and at session start", slow, async (t) => {
  for (const [channel, from, to] of CHANNELS) {
    await t.test(channel, slow, (t) => {
      const p = scene(t, { channel, from, to });
      const source = tagRepo(t, [`v${from}`, `v${to}`, "v1.0.0"]);
      const asked = p.update(["--from-chat", to], { TRICKSTER_SOURCE: source });
      assert.equal(asked.status, 1, asked.text);
      assert.match(asked.text, /trickster 1\.0\.0 is out and is a new major.*--from-chat 1\.0\.0/);
      assert.match(asked.text, UNTOUCHED);
      const start = p.update(["--latest", "--source", source], { TRICKSTER_SOURCE: source });
      assert.equal(start.status, 0, start.text);
      assert.match(start.text, /needs the owner: trickster 1\.0\.0 is a new major/);
      assert.deepEqual(p.calls(), [], "no claude call");
      onOne(p, from);
    });
  }
});

test("a new major that comes out during the update is not taken; asked for by name it is", slow, (t) => {
  const p = scene(t, { channel: "stable", from: "0.3.0", to: "1.0.0" });
  const ran = p.update(["--from-chat", "0.3.1"], { TRICKSTER_SOURCE: tagRepo(t, ["v0.3.0", "v0.3.1"]) });
  assert.equal(ran.status, 1, ran.text);
  assert.match(ran.text, /trickster 1\.0\.0 .*new major.*--from-chat 1\.0\.0.*this project stays on 0\.3\.0/);
  assert.equal(p.calls().some((line) => /marketplace remove|plugin install/.test(line)), false, "no re-install");
  assert.equal(currentOf(p.main).version, "0.3.0");
  const named = p.update(["--from-chat", "1.0.0"]);
  assert.equal(named.status, 0, named.text);
  onOne(p, "1.0.0");
});

test("after a merge and at session start the line names the version that landed", slow, (t) => {
  const p = devMerge(t, { to: "0.1.3-dev.2" });
  const merged = p.merge();
  assert.equal(merged.status, 0, p.say(merged));
  assert.match(merged.stdout, /^Updated this clone to 0\.1\.3-dev\.2: /m);
  const s = scene(t, { to: "0.3.0-dev.3" });
  const start = s.update(["--latest", "--source", tagRepo(t, ["v0.3.0-dev.1", "v0.3.0-dev.2"])]);
  assert.equal(start.status, 0, start.text);
  assert.match(start.text, /^Updated to 0\.3\.0-dev\.3: /m);
});

// ---------- value 8: the new install

test("an install that fails once is tried again: the update finishes", slow, (t) => {
  const p = scene(t, { moves: false, extra: { FAKE_CLAUDE_FAIL: "install-once" } });
  const ran = p.update(["--from-chat", "0.3.0-dev.2"]);
  assert.equal(ran.status, 0, ran.text);
  onOne(p, "0.3.0-dev.2");
});

test("an install that keeps failing: the two commands were printed before the remove, and nothing was pulled", slow, (t) => {
  const p = scene(t, { moves: false, extra: { FAKE_CLAUDE_FAIL: "install" } });
  const head = p.head();
  pushedElsewhere(p, { [CONFIG]: minimalConfig({ version: FORMAT, trickster: undefined, channel: "dev", minVersion: "0.3.0", branches: { base: "main" } }) });
  const ran = p.update(["--from-chat", "0.3.0-dev.2"]);
  assert.equal(ran.status, 1, ran.text);
  const at = (start) => ran.lines.findIndex((line) => line.startsWith(start));
  const removed = ran.lines.findIndex((line) => line.includes("claude plugin marketplace remove"));
  for (const command of ["claude plugin marketplace add ", `claude plugin install ${PLUGIN}`]) assert.ok(at(command) >= 0 && at(command) < removed, `${command} comes before the remove:\n${ran.text}`);
  assert.match(ran.text, /the plugin is not installed now/);
  assert.equal(p.head(), head, "a newer config never meets the old copy");
});

// ---------- the real case: an update's own write, with no record of it

const committed = (sparse) => ({ extraKnownMarketplaces: { trickster: { source: { source: "github", repo: `${OWNER}/trickster`, ref: "main", ...(sparse ? { sparsePaths: [...FOLDERS] } : {}) } } },
  enabledPlugins: { [PLUGIN]: true }, permissions: { ask: ASK, deny: DENY } });

test("the sparsePaths an earlier update wrote, with no record of it, block no update", slow, (t) => {
  const p = real(t);
  fs.writeFileSync(p.settings, text(committed(false)));
  p.git("commit", "-qam", "settings before sparsePaths"); p.git("push", "-q", "origin", "main");
  fs.writeFileSync(p.settings, text(committed(true)));
  assert.equal(fs.existsSync(path.join(p.main, ".trickster", "own-writes.json")), false, "no record");
  const ran = p.update(["--from-chat", PIN]);
  assert.equal(ran.status, 0, ran.text);
  onOne(p, PIN);
  assert.deepEqual(read(p.settings).extraKnownMarketplaces.trickster.source.sparsePaths, [...FOLDERS]);
});

test("the update after a merge is not skipped for the sparsePaths an earlier update wrote", slow, (t) => {
  const p = devMerge(t, { to: "0.1.3-dev.1" }, { base: { ".claude/settings.json": text(committed(false)) } });
  fs.writeFileSync(path.join(p.main, SETTINGS), text(committed(true)));
  const merged = p.merge();
  assert.equal(merged.status, 0, p.say(merged));
  assert.match(merged.stdout, /^Updated this clone to 0\.1\.3-dev\.1: /m);
});
