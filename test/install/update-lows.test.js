// #872: two lows of the security review of #846. `update --rollback` refuses a state.dir outside the main checkout;
// `update --from-chat` verifies the plugin cache copy against the tag before it runs it. (The merge note for a changed
// pin, minVersion or channel: test/merge/required-ci-run-merge.test.js.)
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { project, minimalConfig, ROOT } = require("../helpers/project");
const { NEWER, saveVersion, setCurrent, currentOf, claudeHome } = require("../helpers/dev-pin");
const { bytes, cli, stable, release } = require("../helpers/update-no-pr");

const slow = { timeout: 240000 };

test("update --rollback refuses a state.dir outside the main checkout and changes nothing there", slow, (t) => {
  const p = stable(t);
  const other = path.join(path.dirname(p.main), `elsewhere ${path.basename(p.main)}`);
  t.after(() => { try { fs.rmSync(other, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });
  saveVersion(other, "0.1.5"); setCurrent(other, "0.1.6");
  const file = path.join(other, ".trickster", "pkg", "current.json");
  fs.writeFileSync(file, JSON.stringify({ version: "0.1.6", previous: "0.1.5" }));
  const config = JSON.parse(fs.readFileSync(p.config, "utf8"));
  fs.writeFileSync(p.config, JSON.stringify({ ...config, state: { dir: `../${path.basename(other)}/.trickster` } }));
  const before = bytes(file), pkg = release(t, "0.1.6");
  const ran = cli(pkg, p.wt, ["update", "--rollback", "--source", pkg]);
  assert.equal(ran.status, 1, ran.stdout + ran.stderr);
  assert.match(ran.stderr, /state\.dir must be a relative folder inside the main checkout/);
  assert.ok(bytes(file).equals(before), "the other folder's current.json is untouched");
  assert.equal(currentOf(other).version, "0.1.6");
});

test("update --from-chat refuses a plugin cache copy that differs from the tag, before it runs it", slow, (t) => {
  const p = project(t, { config: minimalConfig({ channel: "dev", branches: { base: "main" } }) });
  setCurrent(p.main, "0.1.2");
  const claude = claudeHome(t, { main: p.main, from: "0.1.2", to: NEWER });
  const bin = path.join(claude.home, ".claude", "plugins", "cache", "trickster", "trickster", NEWER, "bin", "trickster.js");
  fs.appendFileSync(bin, "\n// tampered after the tag\n");
  const ran = cli(ROOT, p.main, ["update", "--from-chat", NEWER], claude.env); // the tag (TRICKSTER_SOURCE) holds the untampered bin
  assert.equal(ran.status, 1, ran.stdout + ran.stderr);
  assert.match(ran.stdout, /plugin cache .* differs from tag/);
  assert.deepEqual(claude.updates(), [], "the cache copy never ran");
  assert.equal(currentOf(p.main).version, "0.1.2", "nothing moved");
});

// #1193 (docs/specs/never-stuck.md, value 6): a settings edit saved while the claude calls run is not lost
const { read, scene } = require("../helpers/update-finishes");

for (const [when, at, extra] of [["at the plugin update", "plugin marketplace update", {}], ["during an install that keeps failing", "plugin install", { FAKE_CLAUDE_FAIL: "install" }]]) {
  test(`a permission change saved ${when} is kept in a named backup, its content never printed`, slow, (t) => {
    const patch = { permissions: { allow: [], deny: ["Bash(rm -rf *)"] } };
    const p = scene(t, { moves: false, extra: { ...extra, FAKE_CLAUDE_EDIT: JSON.stringify({ at, patch }) } });
    const ran = p.update(["--from-chat", "0.3.0-dev.2"]);
    assert.deepEqual(read(p.settings).permissions.allow, ["Read"], "the old bytes are back");
    const [, file] = /saved in (.+\.json):/.exec(ran.text) || [];
    assert.ok(file, ran.text);
    assert.deepEqual(read(file).permissions, patch.permissions);
    assert.doesNotMatch(ran.text, /rm -rf/);
  });
}

test("an edit the claude calls make outside permissions is put back without a backup", slow, (t) => {
  const p = scene(t, { extra: { FAKE_CLAUDE_EDIT: JSON.stringify({ at: "plugin update", patch: { enabledPlugins: {} } }) } });
  const ran = p.update(["--from-chat", "0.3.0-dev.2"]);
  assert.equal(ran.status, 0, ran.text);
  assert.doesNotMatch(ran.text, /saved in .+\.json:/);
});

const OTHER = { hooks: { Stop: [{ hooks: [{ type: "command", command: "echo mine" }] }] }, env: { MINE: "secret value" } };
const editing = (t) => scene(t, { extra: { FAKE_CLAUDE_EDIT: JSON.stringify({ at: "plugin update", patch: OTHER }) } });

test("a hooks and env edit saved during the claude calls is kept in a named backup, its content never printed", slow, (t) => {
  const p = editing(t);
  const ran = p.update(["--from-chat", "0.3.0-dev.2"]);
  assert.equal(ran.status, 0, ran.text);
  assert.equal(read(p.settings).env, undefined, "the old bytes are back");
  const [, file] = /saved in (.+\.json):/.exec(ran.text) || [];
  assert.ok(file, ran.text);
  assert.deepEqual([read(file).hooks, read(file).env], [OTHER.hooks, OTHER.env]);
  assert.match(ran.text, /The settings in .* changed during the update/);
  assert.doesNotMatch(ran.text, /secret value|echo mine/);
});

test("a backup folder that cannot be written overwrites nothing: exit 1, the edit still there", slow, (t) => {
  const p = editing(t);
  fs.mkdirSync(path.join(p.main, ".git", "trickster"), { recursive: true });
  fs.writeFileSync(path.join(p.main, ".git", "trickster", "update-reset"), "a file where the folder goes");
  const ran = p.update(["--from-chat", "0.3.0-dev.2"]);
  assert.equal(ran.status, 1, ran.text);
  assert.deepEqual([read(p.settings).hooks, read(p.settings).env], [OTHER.hooks, OTHER.env]);
});
