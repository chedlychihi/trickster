// Installs the git safety hooks in a clone (`trickster doctor --git-hooks` and `trickster init`): in the clone's
// state folder, <state>/githooks/ gets this package's hooks/pinned.js and plugin.json plus three stubs (pre-commit,
// pre-merge-commit, pre-push) that run `node pinned.js --git <hook>`. At each hook, pinned.js finds the pinned copy
// `trickster update` saved, checks its SHA and runs the copy's scripts/git-guard.js, so no stub names the installing
// package (an npx cache can go away); `trickster update` refreshes pinned.js and plugin.json from the new copy.
// core.hooksPath points at the folder (the clone's config, shared by its worktrees) and the deny list goes into the
// checkout's .claude/settings.json. Only after the user's OK typed in their own interactive terminal: a run without a
// TTY is refused before anything is asked or written, and no flag approves.
// Tests: test/phase2-config.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { loadConfig, CONFIG_FILE } = require("./config");
const { branches } = require("./branches");
const { denyRules, mergeDeny } = require("./settings-deny");
const { writeJson } = require("./artifacts");
const { inspect, fixLine } = require("../../hooks/pinned");

const ROOT = path.join(__dirname, "..", "..");
const HOOKS = ["pre-commit", "pre-merge-commit", "pre-push"];

/** A path inside an sh double-quoted string: forward slashes, and $ ` " \ escaped */
const shPath = (file) => file.split(path.sep).join("/").replace(/[$`"\\]/g, "\\$&");

// Fail closed: anything but exit 0 (a refusal, a crash, a missing node or pinned.js) refuses
const stub = (hook, dir) => `#!/bin/sh\n# trickster git safety hook (written by trickster doctor --git-hooks)\nnode "${shPath(path.join(dir, "pinned.js"))}" --git ${hook} "$@" || exit 1\n`;

/** What the install changes; throws (nothing written) without a config or a verified pinned copy */
function planInstall(root) {
  const state = inspect(root);
  if (state.skip) throw new Error(`${state.skip}: nothing to guard here`);
  if (state.problem) throw new Error(`the git hooks run the pinned copy, and ${state.problem}. ${fixLine(state.pin)}`);
  const config = loadConfig(state.top);
  if (!config) throw new Error(`no ${CONFIG_FILE} in ${state.top}`);
  return {
    ...state, config, copy: state.dir,
    dir: path.join(state.main, config.state.dir, "githooks"),
    settingsFile: path.join(state.top, ".claude", "settings.json"),
    rules: denyRules(config),
  };
}

const readSettings = (file) => {
  if (!fs.existsSync(file)) return {};
  try { return JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "")); } catch (error) { throw new Error(`${file} is not valid JSON (${error.message}): fix it first`); }
};

/**
 * true once installed. isTTY: stdin and stdout are the user's terminal; ask(question) resolves to the typed answer;
 * only "yes" installs. Throws (nothing written) on a missing or invalid config or pinned copy.
 */
async function installGitHooks(root, { isTTY = Boolean(process.stdin.isTTY && process.stdout.isTTY), ask, out = console.log, err = (line) => process.stderr.write(`${line}\n`) } = {}) {
  if (!isTTY) {
    err("trickster: refused. The git hooks are installed only after your OK, typed in your own interactive terminal (never an agent, a pipe or a flag).");
    return false;
  }
  const plan = planInstall(root);
  const settings = readSettings(plan.settingsFile);
  out(`Guarded branches (from ${CONFIG_FILE}): ${branches(plan.config).protected.join(", ")}`);
  out(`Will write ${HOOKS.join(", ")}, pinned.js and plugin.json in ${plan.dir}; each hook runs the pinned copy v${plan.pin} (${plan.copy})`);
  out(`Will run: git config --local core.hooksPath "${shPath(plan.dir)}"`);
  out(`Will add these ${plan.rules.length} deny rules to ${plan.settingsFile} (commit it in a PR):`);
  for (const item of plan.rules) out(`  ${item}`);
  const answer = await ask("Type yes to install them: ");
  if (String(answer ?? "").trim() !== "yes") { out("Nothing changed."); return false; }
  fs.mkdirSync(plan.dir, { recursive: true });
  fs.copyFileSync(path.join(ROOT, "hooks", "pinned.js"), path.join(plan.dir, "pinned.js"));
  fs.copyFileSync(path.join(ROOT, ".claude-plugin", "plugin.json"), path.join(plan.dir, "plugin.json"));
  for (const hook of HOOKS) {
    const file = path.join(plan.dir, hook);
    fs.writeFileSync(file, stub(hook, plan.dir));
    if (process.platform !== "win32") fs.chmodSync(file, 0o755);
  }
  writeJson(plan.settingsFile, mergeDeny(settings, plan.rules));
  execFileSync("git", ["config", "--local", "core.hooksPath", plan.dir.split(path.sep).join("/")], { cwd: plan.top, windowsHide: true, stdio: "ignore" });
  out(`Installed: core.hooksPath = ${plan.dir}`);
  return true;
}

module.exports = { HOOKS, planInstall, installGitHooks };
