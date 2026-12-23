// The fixtures of test/install/update-finishes.test.js (#1193): a project with an origin, the fake claude and its records.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { project, minimalConfig, bareRemote, gitIn, ROOT, PIN } = require("./project");
const { sourceRepo } = require("./source");
const { claudeHome, setCurrent, currentOf } = require("./dev-pin");
const { FORMAT } = require(path.join(ROOT, "scripts", "lib", "config.js"));

const CONFIG = "trickster.config.json", SETTINGS = path.join(".claude", "settings.json"), NOTES = "notes é.txt";
const PLUGIN = "trickster@trickster";
const MINE = "Bash(my own tool)";
const PRIOR = PIN.replace(/-dev\.(\d+)$/, (_, n) => `-dev.${Number(n) - 1}`); // the version before this package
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

module.exports = { CONFIG, SETTINGS, NOTES, PLUGIN, MINE, PRIOR, text, read, scene, real, onOne, pushedElsewhere };
