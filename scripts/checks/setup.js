// The setup check (`trickster doctor --setup`; the end of /trickster:setup): one line per thing a new clone needs, each
// gap with its fix. It runs no fix itself. "fail" lines make the exit 1; "warn" lines (gh, the clone letter, a long
// worktree path) do not. Tests: test/install/setup.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync, spawnSync } = require("node:child_process");
const { claudeHome } = require("../lib/claude-home");
const { inspect, fixLine } = require("../../hooks/pinned");
const { loadConfig } = require("../lib/config");
const { onPath } = require("../install/analyse");
const { cloneIdOf } = require("../story/clone");
const { repoState, repoLine } = require("../install/repo-state");

const same = (a, b) => { const real = (file) => { try { return fs.realpathSync.native(file).toLowerCase(); } catch { return path.resolve(file).toLowerCase(); } }; return real(a) === real(b); };

/** The .gitignore line of the work folder, "" for one outside the project; the leading / ties it to the top: `work/` alone would hide every source folder named work */
function workFolderLine(main, config) {
  const inside = path.relative(main, path.resolve(main, config.devEnv.worktreeRoot)).replace(/\\/g, "/");
  return !inside || /^\.\.(\/|$)/.test(inside) || path.isAbsolute(inside) ? "" : `/${inside}/`;
}

/** [{ level: "ok" | "warn" | "fail", text }] for the checkout at root */
function setupChecks(root, { env = process.env } = {}) {
  const checks = [];
  const add = (level, text) => checks.push({ level, text });
  const [major, minor] = process.versions.node.split(".").map(Number);
  const recent = major > 22 || (major === 22 && minor >= 5); // path.matchesGlob (story filing)
  add(recent ? "ok" : "fail", recent ? `node ${process.versions.node}` : `node ${process.versions.node} is too old: install Node 22.5 or later`);
  add(onPath("gh", env) ? "ok" : "warn", onPath("gh", env) ? "gh found (GitHub statuses and the watcher use its login)" : "gh not found: GitHub statuses and the watcher need it. Fix: install the GitHub CLI, then gh auth login");
  const repo = repoState(root, { env });
  add(repo.status === "has-base" ? "ok" : "warn", repoLine(repo)); // #697: the same check setup reads
  const state = inspect(root);
  if (state.skip) { add("fail", `not set up: ${state.skip}. Fix: type /trickster:setup in Claude Code`); return checks; }
  let config;
  try { config = loadConfig(state.top); add("ok", "trickster.config.json valid"); } catch (error) { add("fail", `${error.message}`); return checks; }
  const lanes = require("../lanes/no-lanes");
  if (lanes.noLanes(config)) add("warn", lanes.noLaneLine(state.top)); // #1193
  const ready = require("../settings/ready"); // #1211
  add("ok", ready.worksAs(state.top, require("../lib/workflow-mode").profileName(state.top, config)));
  for (const text of ready.looser(state.top)) add("note", text); // not shown at session start
  add(state.problem ? "fail" : "ok", state.problem ? `pinned copy: ${state.problem}. ${fixLine(state.pin)}` : `pinned copy v${state.pin} verified`);
  // the desktop app loads a worktree session's plugins from the main checkout (--project-config-root)
  let enabled = false;
  try { enabled = JSON.parse(fs.readFileSync(path.join(state.main, ".claude", "settings.json"), "utf8").trimStart()).enabledPlugins?.["trickster@trickster"] === true; } catch { /* missing or invalid */ }
  const FIX = "claude plugin install trickster@trickster --scope project, run in the main checkout (never from a worktree)";
  let user = false; // enabled for this person in every project: a warning, a teammate's clone still needs the project install
  try { user = JSON.parse(fs.readFileSync(path.join(claudeHome({ env, home: env.USERPROFILE || env.HOME }), "settings.json"), "utf8").trimStart()).enabledPlugins?.["trickster@trickster"] === true; } catch { /* missing or invalid */ }
  if (!enabled && user) add("warn", `trickster@trickster is enabled at user scope only: it works for you, but the project install is still needed so every clone and agent loads it. Fix: ${FIX}`);
  else add(enabled ? "ok" : "fail", enabled ? "trickster@trickster enabled in the main checkout's .claude/settings.json" : `the main checkout's .claude/settings.json does not enable trickster@trickster: its agents and /trickster:* commands are missing in every session. Fix: ${FIX}`);
  const dir = path.join(state.main, config.state.dir);
  let hooks = "";
  try { hooks = execFileSync("git", ["config", "--get", "core.hooksPath"], { cwd: state.top, encoding: "utf8", windowsHide: true, timeout: 10000, stdio: ["ignore", "pipe", "ignore"] }).trim(); } catch { /* unset */ }
  const guarded = hooks && same(path.resolve(state.top, hooks), path.join(dir, "githooks"));
  add(guarded ? "ok" : "fail", guarded ? "core.hooksPath runs the git safety hooks" : `core.hooksPath does not run the git safety hooks. Fix: trickster doctor --git-hooks${fs.existsSync(path.join(dir, "githooks", "chain.json")) ? " --chain" : ""} (in your own terminal)`);
  const ignored = spawnSync("git", ["check-ignore", "-q", `${config.state.dir}/`], { cwd: state.top, windowsHide: true, timeout: 10000 }).status === 0;
  add(ignored ? "ok" : "fail", ignored ? `${config.state.dir}/ is gitignored` : `${config.state.dir}/ is not gitignored. Fix: add ${config.state.dir}/ to .gitignore`);
  // reference pictures are never committed (screen targets): warn when a project that uses them does not ignore them
  if ((config.ui || config.references.length || fs.existsSync(path.join(state.top, "docs", "references")))
    && spawnSync("git", ["check-ignore", "-q", "--no-index", "--", "docs/references/x/p.png"], { cwd: state.top, windowsHide: true, timeout: 10000 }).status !== 0) {
    add("warn", "docs/references/*/ is not gitignored: reference pictures would be committed. Fix: add docs/references/*/ to .gitignore");
  }
  add(cloneIdOf(dir) ? "ok" : "warn", cloneIdOf(dir) ? `this clone is ${cloneIdOf(dir)}` : "no clone letter yet. Fix: trickster story clone a (b for a second clone)");
  const worktrees = path.resolve(state.main, config.devEnv.worktreeRoot);
  if (worktrees.length > 180) add("warn", `worktree folder ${worktrees} is ${worktrees.length} characters: Windows paths over 240 break; choose a shorter devEnv.worktreeRoot`);
  const line = workFolderLine(state.main, config);
  if (line && spawnSync("git", ["check-ignore", "-q", "--no-index", "--", line.slice(1)], { cwd: state.main, windowsHide: true, timeout: 10000 }).status === 1) {
    add("warn", `the work folder ${line.slice(1)} is not gitignored: git lists every worktree in it as untracked. Fix: add ${line} to .gitignore`);
  }
  return checks;
}

const setupLines = (root, options) => setupChecks(root, options).map(({ level, text }) => `${level.padEnd(4)} ${text}`);

/** --json (the session-start runner, docs/specs/switch-part-c.md): { checks, tools } on one line */
function main(args = []) {
  const checks = setupChecks(process.cwd());
  if (args.includes("--json")) {
    process.stdout.write(JSON.stringify({ checks, tools: require("../install/suggested").toolStates(process.cwd()) }));
    return checks.some((one) => one.level === "fail") ? 1 : 0;
  }
  for (const { level, text } of checks) console.log(`${level.padEnd(4)} ${text}`);
  return checks.some((one) => one.level === "fail") ? 1 : 0;
}

module.exports = { setupChecks, setupLines, workFolderLine, main };
