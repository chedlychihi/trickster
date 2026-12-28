// #1193 part B (docs/specs/never-stuck.md, values 5 to 8): an update ends with the plugin and the project on one version, or
// changes nothing. Real CLI runs in a throwaway project with an origin; `claude` is the fake script (TRICKSTER_CLAUDE), whose
// `marketplace remove` also drops the install record, as the real one does; the tags come from a local repository.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT, PIN, minimalConfig } = require("../helpers/project");
const { tagRepo, setCurrent, currentOf, devMerge } = require("../helpers/dev-pin");
const { CONFIG, SETTINGS, NOTES, PLUGIN, MINE, PRIOR, text, read, scene, real, onOne, pushedElsewhere } = require("../helpers/update-finishes");
const { FORMAT } = require(path.join(ROOT, "scripts", "lib", "config.js"));
const { ASK, DENY } = require(path.join(ROOT, "scripts", "install", "plugin-settings.js"));
const { FOLDERS } = require(path.join(ROOT, "scripts", "install", "source.js"));
const { OWNER } = require(path.join(ROOT, "hooks", "pinned.js"));

const slow = { timeout: 240000 };
const UNTOUCHED = /The plugin was not touched/;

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
  ["an allow rule of trickster's that the user removed", (p) => {
    fs.writeFileSync(p.settings, text({ permissions: { allow: ["Read", "Bash(npm test)"] } }));
    p.git("commit", "-qam", "npm test allowed"); p.git("push", "-q", "origin", "main");
    fs.writeFileSync(p.settings, text({ permissions: { allow: ["Read"] } }));
  }, /uncommitted files in the main checkout: \.claude\/settings\.json/],
  ["a version older than this clone's", (p) => { setCurrent(p.main, "0.3.0-dev.5"); }, /0\.3\.0-dev\.2 is older than 0\.3\.0-dev\.5.*trickster update --rollback/],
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

const BOTH = ["Bash(npm test)", "Bash(git commit *)"];
test("allow rules another clone removed stay removed by the pull; the one only this checkout had is written again", slow, (t) => {
  const p = real(t);
  fs.writeFileSync(p.settings, text({ permissions: { allow: ["Read", ...BOTH] } }));
  p.git("commit", "-qam", "allow"); p.git("push", "-q", "origin", "main");
  fs.writeFileSync(p.settings, text({ permissions: { allow: ["Read", ...BOTH, "Bash(git add *)"], ask: ASK, deny: DENY } }));
  pushedElsewhere(p, { [SETTINGS]: text({ permissions: { allow: ["Read"] } }) });
  const ran = p.update(["--from-chat", PIN]);
  assert.equal(ran.status, 0, ran.text);
  assert.deepEqual(read(p.settings).permissions.allow, ["Read", "Bash(git add *)"]);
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

test("on stable a dev version the plugin already shows is not taken: the plugin is registered at stable again", slow, (t) => {
  const p = scene(t, { channel: "stable", from: "0.3.0", to: "0.3.1", moves: false });
  fs.writeFileSync(p.claude.env.FAKE_CLAUDE_STATE, JSON.stringify({ version: "0.3.2-dev.5", target: "0.3.1", moves: false })); // another project follows dev
  const ran = p.update(["--from-chat", "0.3.1"]);
  assert.equal(ran.status, 0, ran.text);
  assert.doesNotMatch(ran.text, /came out during the update/);
  onOne(p, "0.3.1");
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

test("the update after a merge does not put back an allow rule of trickster's that the user removed", slow, (t) => {
  const allow = (list) => text({ ...committed(true), permissions: { ...committed(true).permissions, allow: list } });
  const p = devMerge(t, { to: "0.1.3-dev.1" }, { base: { ".claude/settings.json": allow(["Bash(npm test)"]) } });
  const file = path.join(p.main, SETTINGS);
  fs.writeFileSync(file, allow([]));
  const merged = p.merge();
  assert.equal(merged.status, 0, p.say(merged));
  assert.match(p.say(merged), /\.claude\/settings\.json/, "named");
  assert.doesNotMatch(merged.stdout, /^Updated this clone to /m);
  assert.equal(fs.readFileSync(file, "utf8"), allow([]));
});

test("allow rules the merged PR removed are not written back after the merge's pull", slow, (t) => {
  const settings = (allow, ask) => text({ ...committed(true), permissions: { allow, ask, deny: DENY } });
  const p = devMerge(t, { to: "0.1.3-dev.1" }, { base: { ".claude/settings.json": settings(BOTH, ASK.slice(1)) } });
  pushedElsewhere(p, { [SETTINGS]: settings([], ASK.slice(1)) }); // the base moved under the open PR
  fs.writeFileSync(path.join(p.main, SETTINGS), settings(BOTH, ASK)); // only trickster's own ask rule differs
  const merged = p.merge();
  assert.equal(merged.status, 0, p.say(merged));
  assert.match(merged.stdout, /^Updated this clone to 0\.1\.3-dev\.1: /m);
  assert.deepEqual(read(path.join(p.main, SETTINGS)).permissions.allow, []);
});

test("the update after a merge is not skipped for the sparsePaths an earlier update wrote", slow, (t) => {
  const p = devMerge(t, { to: "0.1.3-dev.1" }, { base: { ".claude/settings.json": text(committed(false)) } });
  fs.writeFileSync(path.join(p.main, SETTINGS), text(committed(true)));
  const merged = p.merge();
  assert.equal(merged.status, 0, p.say(merged));
  assert.match(merged.stdout, /^Updated this clone to 0\.1\.3-dev\.1: /m);
});
