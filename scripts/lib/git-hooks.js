// Installs the git safety hooks in a clone (`trickster doctor --git-hooks`, run by /trickster:setup after the owner's
// OK on its summary): in the clone's state folder, <state>/githooks/ gets this package's hooks/pinned.js and
// plugin.json plus three stubs (pre-commit, pre-merge-commit, pre-push) that run `node pinned.js --git <hook>`. At each
// hook, pinned.js finds the pinned copy `trickster update` saved, checks its SHA and runs the copy's
// scripts/git-guard.js, so no stub names the installing package; `trickster update` refreshes pinned.js and plugin.json.
// core.hooksPath points at the folder (the clone's config, shared by its worktrees) and the deny list goes into the
// checkout's .claude/settings.json. Chained, never replaced (#42): over the project's own hooks (a core.hooksPath, or
// hooks in .git/hooks) the install needs `chain` (setup asks the owner); then each stub runs trickster's guard first
// and the project's hook of the same name after it, with the same arguments and stdin, and every other hook of the
// project gets a pass-through stub. The chained folder is kept in chain.json, so a re-run keeps it.
// Tests: test/lib/phase2-config.test.js, test/unit/git-hooks-chain.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { loadConfig, CONFIG_FILE } = require("./config");
const { branches } = require("./branches");
const { denyRules, mergeDeny } = require("./settings-deny");
const { writeJson, readJson } = require("./artifacts");
const { inspect, fixLine } = require("../../hooks/pinned");

const ROOT = path.join(__dirname, "..", "..");
const HOOKS = ["pre-commit", "pre-merge-commit", "pre-push"];

/** A path inside an sh double-quoted string: forward slashes, and $ ` " \ escaped */
const shPath = (file) => file.split(path.sep).join("/").replace(/[$`"\\]/g, "\\$&");
const gitOut = (cwd, args) => { try { return execFileSync("git", args, { cwd, encoding: "utf8", windowsHide: true, stdio: ["ignore", "pipe", "ignore"] }).trim(); } catch { return ""; } };
const same = (a, b) => { try { return fs.realpathSync.native(a).toLowerCase() === fs.realpathSync.native(b).toLowerCase(); } catch { return false; } };

// Fail closed: anything but exit 0 (a refusal, a crash, a missing node or pinned.js) refuses. pre-push's stdin (the refs)
// is kept in a file so both hooks read the same bytes.
function stub(hook, dir, chain) {
  const guard = `node "${shPath(path.join(dir, "pinned.js"))}" --git ${hook} "$@"`;
  const head = "#!/bin/sh\n# trickster git safety hook (written by trickster doctor --git-hooks)\n";
  if (!chain) return `${head}${guard} || exit 1\n`;
  const own = `"${shPath(chain)}/${hook}"`;
  // -x: git itself skips a hook that is not executable
  if (hook !== "pre-push") return `${head}${guard} || exit 1\nif [ -x ${own} ]; then exec ${own} "$@"; fi\n`;
  return `${head}input=$(mktemp) || exit 1\ntrap 'rm -f "$input"' EXIT\ncat > "$input"\n${guard} < "$input" || exit 1\n`
    + `if [ -x ${own} ]; then ${own} "$@" < "$input" || exit 1; fi\n`;
}
const passThrough = (hook, chain) => `#!/bin/sh\n# trickster: the project's own ${hook}, chained (trickster doctor --git-hooks --chain)\nif [ -x "${shPath(chain)}/${hook}" ]; then exec "${shPath(chain)}/${hook}" "$@"; fi\n`;

/** The project's own hooks: { path (as configured, or the .git/hooks folder), names } or { path: null, names: [] } */
function ownHooks(top, mine) {
  const configured = gitOut(top, ["config", "--get", "core.hooksPath"]);
  const where = configured || path.resolve(top, gitOut(top, ["rev-parse", "--git-common-dir"]) || ".git", "hooks");
  const dir = path.resolve(top, where);
  if (mine && same(dir, mine)) return { path: null, names: [] };
  const names = fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }).filter((one) => one.isFile() && !one.name.endsWith(".sample")).map((one) => one.name).sort() : [];
  return names.length ? { path: configured || dir, names } : { path: null, names: [] };
}

/** What the install changes; throws (nothing written) without a config or a verified pinned copy */
function planInstall(root) {
  const state = inspect(root);
  if (state.skip) throw new Error(`${state.skip}: nothing to guard here`);
  if (state.problem) throw new Error(`the git hooks run the pinned copy, and ${state.problem}. ${fixLine(state.pin)}`);
  const config = loadConfig(state.top);
  if (!config) throw new Error(`no ${CONFIG_FILE} in ${state.top}`);
  const dir = path.join(state.main, config.state.dir, "githooks");
  return { ...state, config, copy: state.dir, dir, settingsFile: path.join(state.top, ".claude", "settings.json"), rules: denyRules(config), own: ownHooks(state.top, dir) };
}

const readSettings = (file) => {
  if (!fs.existsSync(file)) return {};
  try { return JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "")); } catch (error) { throw new Error(`${file} is not valid JSON (${error.message}): fix it first`); }
};

/** true once installed. chain: run the project's own hooks after trickster's. Throws (nothing written) on a missing or
 * invalid config or pinned copy, or over the project's own hooks without chain */
async function installGitHooks(root, { chain = false, out = console.log } = {}) {
  const plan = planInstall(root);
  const settings = readSettings(plan.settingsFile);
  const kept = readJson(path.join(plan.dir, "chain.json"), null)?.path || null;
  if (plan.own.path && !chain) throw new Error(`core.hooksPath would replace the project's own hooks in ${plan.own.path} (${plan.own.names.join(", ")}): run trickster doctor --git-hooks --chain to run them after trickster's`);
  require("./shelf").ignorePictures(plan.top); // #1252: a new drawing is never committed
  const linked = plan.own.path || kept;
  const ownNames = linked ? (plan.own.path ? plan.own.names : readJson(path.join(plan.dir, "chain.json"), {}).names || []) : [];
  fs.mkdirSync(plan.dir, { recursive: true });
  fs.copyFileSync(path.join(ROOT, "hooks", "pinned.js"), path.join(plan.dir, "pinned.js"));
  fs.copyFileSync(path.join(ROOT, ".claude-plugin", "plugin.json"), path.join(plan.dir, "plugin.json"));
  const write = (hook, text) => { const file = path.join(plan.dir, hook); fs.writeFileSync(file, text); if (process.platform !== "win32") fs.chmodSync(file, 0o755); };
  for (const hook of HOOKS) write(hook, stub(hook, plan.dir, linked));
  for (const hook of ownNames.filter((name) => !HOOKS.includes(name))) write(hook, passThrough(hook, linked));
  if (linked) writeJson(path.join(plan.dir, "chain.json"), { path: linked, names: ownNames });
  writeJson(plan.settingsFile, mergeDeny(settings, plan.rules));
  execFileSync("git", ["config", "--local", "core.hooksPath", plan.dir.split(path.sep).join("/")], { cwd: plan.top, windowsHide: true, stdio: "ignore" });
  out(`Guarded branches (from ${CONFIG_FILE}): ${branches(plan.config).protected.join(", ")}`);
  out(`Installed: core.hooksPath = ${plan.dir}; each hook runs the pinned copy v${plan.pin}${linked ? `, then the project's own hook in ${linked}` : ""}`);
  out(`Added these ${plan.rules.length} deny rules to ${plan.settingsFile} (commit it in a PR):`);
  for (const item of plan.rules) out(`  ${item}`);
  return true;
}

/** An install (husky) pointed core.hooksPath back to the chained folder: trickster's run first again (#1212, value 6).
 * Only the agreed folder and a whole install; never installs. Returns the folder it was on, else null. */
function chainAgain(top) {
  const dir = path.join(require("./main-checkout").stateDir(top), "githooks");
  const agreed = readJson(path.join(dir, "chain.json"), null)?.path;
  const now = agreed && gitOut(top, ["config", "--get", "core.hooksPath"]);
  if (!now || !same(path.resolve(top, now), path.resolve(top, agreed))) return null;
  if (![...HOOKS, "pinned.js"].every((name) => fs.existsSync(path.join(dir, name)))) return null;
  // a hook the user added since setup would stop running: its pass-through first, then the switch
  const { names } = ownHooks(top, dir);
  for (const hook of names.filter((name) => !HOOKS.includes(name))) fs.writeFileSync(path.join(dir, hook), passThrough(hook, agreed), { mode: 0o755 });
  writeJson(path.join(dir, "chain.json"), { path: agreed, names });
  execFileSync("git", ["config", "--local", "core.hooksPath", dir.split(path.sep).join("/")], { cwd: top, windowsHide: true, stdio: "ignore" });
  return now;
}

module.exports = { shPath, HOOKS, planInstall, installGitHooks, ownHooks, chainAgain };
