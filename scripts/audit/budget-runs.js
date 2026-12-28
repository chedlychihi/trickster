// The budgets by running (#661 value 2): `story show`, `story list`, `trickster check` with
// nothing to do and the hooks hooks/hooks.json starts around one Bash command, each a child process in a fixed sample
// project in a temp folder (never this repository, the user's home or a dashboard), with scripts/audit/budget-counter.js
// loaded first. Counted: programs started, different files read inside the project, modules loaded. Seconds are
// measured beside and never judged. Tests: test/unit/budgets.test.js.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync, execFileSync } = require("node:child_process");
const { copyTree } = require("../lib/artifacts");
const { hashDir } = require("../../hooks/pinned");
const { PARTS } = require("./budget-rules");

const ROOT = path.join(__dirname, "..", "..");
const CLI = path.join(ROOT, "bin", "trickster.js");
const STUB = path.join(ROOT, "hooks", "pinned.js"); // #825: hooks are counted on the real route
const COUNTER = path.join(__dirname, "budget-counter.js");
const LANE = { name: "unit", command: "node --version", files: ["src/**"] }; // #1193: without a lane `check` is red; approved below
const KEEP = ["PATH", "PATHEXT", "SYSTEMROOT", "WINDIR", "COMSPEC", "SYSTEMDRIVE", "LANG", "LC_ALL"]; // what a program needs to start; nothing else of this PC's environment

/** The sample's environment, built from nothing: its own home, temp, locks and git config */
function envOf(dir, main, extra = {}) {
  const env = {};
  for (const [key, value] of Object.entries(process.env)) if (KEEP.includes(key.toUpperCase())) env[key] = value;
  const home = path.join(dir, "home");
  Object.assign(env, {
    HOME: home, USERPROFILE: home, APPDATA: path.join(home, "AppData"), LOCALAPPDATA: path.join(home, "Local"),
    TEMP: path.join(dir, "tmp"), TMP: path.join(dir, "tmp"), TMPDIR: path.join(dir, "tmp"),
    CLAUDE_PROJECT_DIR: main, TRICKSTER_LOCKS_DIR: path.join(dir, "locks"), TRICKSTER_GH: path.join(dir, "gh.js"), GH_CONFIG_DIR: path.join(dir, "home", "gh"),
    GIT_CONFIG_NOSYSTEM: "1", GIT_CONFIG_GLOBAL: path.join(home, ".gitconfig"), GIT_TERMINAL_PROMPT: "0",
  }, extra);
  return env;
}

const run = (file, args, options) => {
  const ran = spawnSync(file, args, { encoding: "utf8", windowsHide: true, timeout: 60000, ...options });
  if (ran.error || ran.status === null) throw new Error(`budgets: ${[path.basename(file), ...args].join(" ")} did not finish: ${ran.error?.message || ran.signal}`);
  return ran;
};

/** { dir, main, env }: a git project with one fixed story, in a folder with spaces and non-ASCII letters */
function sample() {
  const dir = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), "trickster budgets é ü ")));
  const main = path.join(dir, "my project");
  for (const folder of [main, path.join(dir, "home"), path.join(dir, "tmp"), path.join(dir, "locks"), path.join(dir, "logs")]) fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(dir, "home", ".gitconfig"), "");
  fs.writeFileSync(path.join(main, "trickster.config.json"), JSON.stringify({ version: 1, trickster: require(path.join(ROOT, "package.json")).version, project: { name: "sample", owner: "sample" }, branches: { base: "main" }, lanes: [LANE] }, null, 2));
  fs.writeFileSync(path.join(main, ".gitignore"), ".trickster/\n");
  const env = envOf(dir, main);
  const git = (...args) => execFileSync("git", ["-c", "core.autocrlf=false", ...args], { cwd: main, env, windowsHide: true, stdio: "ignore" });
  git("init", "-q", "-b", "main");
  for (const [key, value] of [["user.email", "t@example.com"], ["user.name", "t"], ["commit.gpgsign", "false"], ["maintenance.auto", "false"]]) git("config", key, value);
  git("add", "-A");
  git("commit", "-q", "-m", "start");
  fs.writeFileSync(path.join(dir, "gh.js"), 'process.stdout.write("[]");\n'); // a gh that knows no pull request: never the user's GitHub
  // what `update` saves, as the other tests' saveCopy does (test/helpers/project.js), and no dashboard started by the session-start hook
  const pin = require(path.join(ROOT, "package.json")).version;
  const copy = path.join(main, ".trickster", "pkg", `v${pin}`);
  for (const part of PARTS) copyTree(path.join(ROOT, part), path.join(copy, part));
  fs.writeFileSync(path.join(main, ".trickster", "pkg", `v${pin}.json`), JSON.stringify({ version: pin, commit: "0".repeat(40), sha256: hashDir(copy) }));
  const trust = path.join(main, ".git", "trickster"); // the git common dir of a main checkout (scripts/lib/main-checkout.js trustDir)
  fs.mkdirSync(trust, { recursive: true });
  require("../lanes/approval").record(trust, LANE.command);
  fs.writeFileSync(path.join(trust, "switches.json"), JSON.stringify({ dashboardStart: { value: "off", at: "2026-01-01T00:00:00.000Z", by: "owner" } }));
  run(process.execPath, [CLI, "story", "add", "A sample story", "--kind", "fix", "--size", "S", "--details", "A sample for the budget run."], { cwd: main, env });
  return { dir, main, env };
}

/** The commands hooks/hooks.json starts before and after a Bash command, with the hooks each names: [{ event, names }] */
function hooksOf(events, tool) {
  const { hooks } = JSON.parse(fs.readFileSync(path.join(ROOT, "hooks", "hooks.json"), "utf8"));
  const found = [];
  for (const event of events) {
    for (const entry of hooks[event] || []) {
      if (entry.matcher && !new RegExp(`^(?:${entry.matcher})$`).test(tool)) continue;
      for (const one of entry.hooks) found.push({ event, names: /pinned\.js"?((?:\s+[\w-]+)+)/.exec(one.command)[1].trim().split(/\s+/) });
    }
  }
  return found;
}

/** The text with the folder, in both slash forms, replaced by <sample>: the same length on every computer */
const scrubFolder = (text, dir) => text.split(dir).join("<sample>").split(dir.replace(/\\/g, "/")).join("<sample>");

/** What a session-start hook hands to the session; its systemMessage (the setup lines) is for the user only, and differs by the PC's tools and speed */
function contextOf(stdout) {
  let out;
  try { out = JSON.parse(stdout); } catch (error) { if (error instanceof SyntaxError) return stdout; throw error; }
  return out.hookSpecificOutput?.additionalContext || "";
}

/** What one log says: programs started, different files read, modules loaded (summed over the node programs) */
function tally(log) {
  const lines = fs.existsSync(log) ? fs.readFileSync(log, "utf8").split(/\r?\n/).filter(Boolean) : [];
  return {
    programs: lines.filter((line) => line.startsWith("start ")).length,
    files: new Set(lines.filter((line) => line.startsWith("read ")).map((line) => line.slice(5))).size,
    modules: lines.filter((line) => line.startsWith("modules ")).reduce((sum, line) => sum + Number(line.slice(8)), 0),
  };
}

/** { counts: { "<command>.programs|files|modules": n }, seconds: { "<command>": s } } for the sample project of one fresh temp folder */
function measureRuns() {
  const one = sample();
  try {
    const hookRuns = hooksOf(["PreToolUse", "PostToolUse"], "Bash").map(({ event, names }) => [STUB, names, JSON.stringify({ hook_event_name: event, session_id: "budgets", cwd: one.main, tool_name: "Bash", tool_input: { command: "git status" }, ...(event === "PostToolUse" ? { tool_response: { stdout: "", stderr: "", interrupted: false } } : {}) })]);
    const commands = {
      "story show": [[CLI, ["story", "show", "1"]]],
      "story list": [[CLI, ["story", "list"]]],
      check: [[CLI, ["check"]]],
      "bash hooks": hookRuns.map(([file, args, input]) => [file, args, input]),
    };
    const counts = {};
    const seconds = {};
    for (const [command, starts] of Object.entries(commands)) {
      const log = path.join(one.dir, "logs", `${command.replace(/\W+/g, "-")}.log`);
      const env = envOf(one.dir, one.main, { NODE_OPTIONS: `--require "${COUNTER.replace(/\\/g, "/")}"`, TRICKSTER_BUDGET_LOG: log, TRICKSTER_BUDGET_ROOT: one.main });
      const began = Date.now();
      for (const [file, args, input] of starts) run(process.execPath, [file, ...(args || [])], { cwd: one.main, env, input });
      seconds[command] = Math.round((Date.now() - began) / 10) / 100;
      for (const [kind, n] of Object.entries(tally(log))) counts[`${command}.${kind}`] = n;
    }
    // the session-start text: what the SessionStart hooks hand to the session, the sample's folder replaced by a word
    let start = 0;
    for (const { event, names: [name] } of hooksOf(["SessionStart"], "")) {
      // the load factor gives the hook's own time limits room: a slow PC drops no text, so the count stays the same
      const ran = run(process.execPath, [path.join(ROOT, "scripts", "hooks", `${name}.js`)], { cwd: one.main, env: envOf(one.dir, one.main, { TRICKSTER_LOAD_FACTOR: "3" }), input: JSON.stringify({ hook_event_name: event, session_id: "budgets", cwd: one.main, source: "startup" }) });
      start += scrubFolder(contextOf(ran.stdout), one.dir).length;
    }
    return { counts, seconds, text: { "sessionChars.start": start } };
  } finally {
    try { fs.rmSync(one.dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch (error) { process.stderr.write(`budgets: ${one.dir} left in temp (${error.code})\n`); }
  }
}

module.exports = { measureRuns, hooksOf, scrubFolder, contextOf };
