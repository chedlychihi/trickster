// Installs the git safety hooks in a clone (`trickster doctor --git-hooks`; `trickster init` in phase 8): three stubs
// in the clone's state folder (<state>/githooks/pre-commit, pre-merge-commit, pre-push) that run scripts/git-guard.js,
// core.hooksPath pointing at them (the clone's config, shared by its worktrees), and the deny list added to the
// checkout's .claude/settings.json. Only after the user's OK typed in their own interactive terminal: a run without a
// TTY is refused before anything is asked or written, and no flag approves. Tests: test/phase2-config.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { loadConfig, CONFIG_FILE } = require("./config");
const { branches } = require("./branches");
const { denyRules, mergeDeny } = require("./settings-deny");
const { writeJson } = require("./artifacts");
const { gitPaths } = require("../../hooks/pinned");

const HOOKS = ["pre-commit", "pre-merge-commit", "pre-push"];
const OWN_GUARD = path.join(__dirname, "..", "git-guard.js");

/** A path inside an sh double-quoted string: forward slashes, and $ ` " \ escaped */
const shPath = (file) => file.split(path.sep).join("/").replace(/[$`"\\]/g, "\\$&");

// Fail closed: anything but the guard's exit 0 (a refusal, a crash, a missing node or guard) refuses
const stub = (hook, guard) => `#!/bin/sh\n# trickster git safety hook (written by trickster doctor --git-hooks)\nnode "${shPath(guard)}" ${hook} "$@" || exit 1\n`;

/** What the install changes; guard defaults to the pinned copy's when `update` saved one, else this package's */
function planInstall(root, { guard } = {}) {
  const where = gitPaths(root);
  if (!where) throw new Error(`not in a git checkout: ${root}`);
  const config = loadConfig(where.top);
  if (!config) throw new Error(`no ${CONFIG_FILE} in ${where.top}`);
  const state = path.join(where.main, config.state.dir);
  const pinned = path.join(state, "pkg", `v${config.trickster}`, "scripts", "git-guard.js");
  return {
    ...where, config,
    dir: path.join(state, "githooks"),
    guard: guard || (fs.existsSync(pinned) ? pinned : OWN_GUARD),
    settingsFile: path.join(where.top, ".claude", "settings.json"),
    rules: denyRules(config),
  };
}

const readSettings = (file) => {
  if (!fs.existsSync(file)) return {};
  try { return JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "")); } catch (error) { throw new Error(`${file} is not valid JSON (${error.message}): fix it first`); }
};

/**
 * true once installed. isTTY: stdin and stdout are the user's terminal; ask(question) resolves to the typed answer;
 * only "yes" installs. Throws (nothing written) on a missing or invalid config.
 */
async function installGitHooks(root, { isTTY = Boolean(process.stdin.isTTY && process.stdout.isTTY), ask, out = console.log, err = (line) => process.stderr.write(`${line}\n`), guard } = {}) {
  if (!isTTY) {
    err("trickster: refused. The git hooks are installed only after your OK, typed in your own interactive terminal (never an agent, a pipe or a flag).");
    return false;
  }
  const plan = planInstall(root, { guard });
  const settings = readSettings(plan.settingsFile);
  out(`Guarded branches (from ${CONFIG_FILE}): ${branches(plan.config).protected.join(", ")}`);
  out(`Will write ${HOOKS.join(", ")} in ${plan.dir}, each running ${plan.guard}`);
  out(`Will run: git config --local core.hooksPath "${shPath(plan.dir)}"`);
  out(`Will add ${plan.rules.length} deny rules to ${plan.settingsFile} (commit it in a PR)`);
  const answer = await ask("Type yes to install them: ");
  if (String(answer ?? "").trim() !== "yes") { out("Nothing changed."); return false; }
  fs.mkdirSync(plan.dir, { recursive: true });
  for (const hook of HOOKS) {
    const file = path.join(plan.dir, hook);
    fs.writeFileSync(file, stub(hook, plan.guard));
    if (process.platform !== "win32") fs.chmodSync(file, 0o755);
  }
  writeJson(plan.settingsFile, mergeDeny(settings, plan.rules));
  execFileSync("git", ["config", "--local", "core.hooksPath", plan.dir.split(path.sep).join("/")], { cwd: plan.top, windowsHide: true, stdio: "ignore" });
  out(`Installed: core.hooksPath = ${plan.dir}`);
  return true;
}

module.exports = { HOOKS, planInstall, installGitHooks };
