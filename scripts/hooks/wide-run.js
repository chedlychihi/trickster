// #1208 part E (docs/specs/refuse-early.md value 7), a gate of shell-gates: where the base runs its checks on GitHub, no
// agent and no main conversation starts a whole test run on this PC. It judges parsed command words, never raw text, only in
// this repository's folders. It saves time and protects no branch: when in doubt it refuses nothing.
// Known limit: one lane after another, or a script that starts the tests, is not seen. Tests: test/install/wide-run.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { parse, head } = require("./shell-traps");
const { unwrap, program, LAUNCHER } = require("./git-flags-parse");

const MOST = 20;
const WORDS = /--test\b|\btest\b|--all\b/; // the cheap word test: nothing else is read without it
const SHELLS = { bash: /^-[a-z]*c$/, sh: /^-[a-z]*c$/, zsh: /^-[a-z]*c$/, pwsh: /^-c(ommand)?$/i, powershell: /^-c(ommand)?$/i, cmd: /^\/[ck]$/i };
// node's test flags that take their value as the next word
const VALUES = new Set("--test-name-pattern --test-skip-pattern --test-reporter --test-reporter-destination --test-concurrency --test-timeout --test-shard --test-isolation --test-coverage-include --test-coverage-exclude --test-coverage-lines --test-coverage-branches --test-coverage-functions --test-global-setup --env-file --env-file-if-exists --watch-path --conditions -C --require -r --import --loader".split(" "));

/** The words that are no redirect or its target */
const plain = (args) => args.filter((arg, at) => !/^\d*>|^<|^>/.test(arg) && !/^\d*>>?$/.test(args[at - 1] || ""));
/** The words that are no flag and no flag's value */
const operands = (args) => plain(args).filter((arg, at, all) => !arg.startsWith("-") && !VALUES.has(all[at - 1]));
/** A word the shell fills in (`$f`, `$(…)`, backticks): what runs is unknown, so it is not judged */
const filled = (args) => operands(args).some((arg) => /[$`]/.test(arg));
/** A folder or a pattern, not one named file */
const pattern = (word, dir) => /[*?{]/.test(word) || /[\\/]$/.test(word) || !path.extname(word) || Boolean(fs.statSync(path.resolve(dir, word), { throwIfNoEntry: false })?.isDirectory());

/** Every simple command of the line, shells' -c strings too, with the folder it runs in: [{ name, args, dir }] */
function commands(text, dir, powershell, depth = 0) {
  const found = [];
  for (const item of parse(text, { redirects: true, powershell })) {
    const own = head(item);
    const words = unwrap([own.name, ...own.args.map((arg) => arg.text)]);
    const name = program(words[0]).replace(/\.cmd$/, ""), args = words.slice(1);
    if (["cd", "pushd", "set-location", "sl"].includes(name)) {
      const to = operands(args)[0];
      if (to) dir = path.resolve(dir, process.platform === "win32" ? to.replace(/^\/([a-z])(?=\/|$)/i, "$1:") : to);
      continue;
    }
    const flag = SHELLS[name] && args.findIndex((arg) => SHELLS[name].test(arg));
    if (flag >= 0 && args[flag + 1] !== undefined && depth < 3) found.push(...commands(args.slice(flag + 1).join(" "), dir, /^p/.test(name), depth + 1));
    else found.push({ name, args, dir });
  }
  return found;
}

const scriptOf = (dir) => { try { return String(JSON.parse(fs.readFileSync(path.join(dir, "package.json"), "utf8")).scripts.test || ""); } catch { return ""; } };

/** What one command is: null, { whole: true }, { files } of a `node --test` run, or { all: its args } for `check --all` */
function judged({ name, args, dir }) {
  if ((name === "npm" || name === "node") && filled(args)) return null;
  if (name === "npm") {
    const words = operands(args);
    const at = words[0] === "run" && words[1] === "test" ? 2 : words[0] === "test" || words[0] === "t" ? 1 : 0;
    if (!at) return null;
    const own = operands(scriptOf(dir).split(/\s+/).slice(1)).filter((word) => word !== "run" && (/[*?{]|\/$/.test(word) || fs.statSync(path.resolve(dir, word), { throwIfNoEntry: false })?.isDirectory()));
    return !words.slice(at).length || own.length ? { whole: true } : null;
  }
  if (name === "node" && args.includes("--test")) {
    const files = operands(args);
    return !files.length || files.length > MOST || files.some((file) => pattern(file, dir)) ? { whole: true } : { files };
  }
  const launcher = LAUNCHER.test(name) ? args : name === "node" && LAUNCHER.test(program(args[0])) ? args.slice(1) : null;
  return launcher && launcher[0] === "check" && launcher.includes("--all") ? { all: launcher.slice(1) } : null;
}

const mainOf = (dir) => { try { const main = require("../lib/main-checkout").mainCheckout(dir); return main && fs.realpathSync.native(main); } catch { return null; } };

/** The base's config with this clone's settings over it (never the branch's) */
function configOf(root) {
  const base = require("../lib/config-base").loadBaseConfig(root);
  const entries = require("../lib/main-checkout").cloneSettings.readState(root).entries;
  return require("../lib/settings").apply(base, entries);
}

const slashed = (file) => file.replace(/\\/g, "/").replace(/^\.\//, "");
/** A lane's files: its command's, or a testGlob lane's the tracked files of its glob */
function filesOf(tracked, lane) {
  const named = operands(String(lane.command).split(/\s+/).slice(1));
  return named.length || !lane.testGlob ? named : tracked().filter((file) => require("../lanes/plan").matches(file, [lane.testGlob]));
}
/** The lanes of which this line runs every file */
function wholeLanes(root, config, runs) {
  let listed; // one git for all lanes
  const tracked = () => (listed ??= require("node:child_process").execFileSync("git", ["ls-files", "-z"], { cwd: root, encoding: "utf8", windowsHide: true, timeout: 5000 }).split("\0").filter(Boolean));
  return (config.lanes || []).filter((lane) => {
  const files = filesOf(tracked, lane);
  return files.length && runs.some((run) => { const ran = new Set(run.map(slashed)); return files.every((file) => ran.has(slashed(file))); });
  }).length;
}

/** `check --all` is free only as an end check: of a `builderCheck: all` profile, or where GitHub runs it (#1260: the plain form runs here) */
function freeCheck(root, config, args) {
  const Mode = require("../lib/workflow-mode");
  const endCheck = args.includes("--no-post") && args.includes("--story") && !args.includes("--light");
  if (!endCheck) return false;
  if (Mode.profileOf(root, config).builderCheck === "all") return true;
  return !args.includes("--here") && Mode.checksOf(root, config, { ci: config.prGate.ci }).value === "github";
}

/** How this project runs named files: its first lane's command without the files */
function runner(config) {
  const words = String(config.lanes?.[0]?.command || "node --test").split(/\s+/);
  const at = words.findIndex((word, i) => i && !word.startsWith("-") && /[\\/.*]/.test(word));
  return (at < 0 ? words : words.slice(0, at)).join(" ");
}

function refusal(input) {
  const command = input?.tool_input?.command;
  if (typeof command !== "string" || !WORDS.test(command)) return null;
  const cwd = input.cwd || process.cwd();
  const found = commands(command, cwd, /^powershell$/i.test(String(input.tool_name))).map((one) => ({ ...one, is: judged(one) })).filter((one) => one.is);
  if (!found.length) return null;
  const root = process.env.CLAUDE_PROJECT_DIR || cwd, main = mainOf(root);
  const here = found.filter((one) => main && mainOf(one.dir) === main);
  const lanes = here.filter((one) => one.is.files);
  if (!here.some((one) => one.is.whole || one.is.all) && lanes.flatMap((one) => one.is.files).length < 2) return null; // one named file: nothing to read
  const config = configOf(root);
  if (config.prGate.ci !== "github") return null;
  if (require("../lib/workflow-mode").profileOf(root, config).wideRun === "allow") return null;
  const wide = here.some((one) => one.is.whole || (one.is.all && !freeCheck(root, config, one.is.all)))
    || wholeLanes(main, config, lanes.map((one) => one.is.files)) > 1;
  return wide ? `Blocked: a whole test run on this PC. Run the affected files, then ship: GitHub runs the rest. A whole run is the user's, in their own terminal.\nThis project's runner: \`${runner(config)} <test file>\`.\n` : null;
}

/** The gate shell-gates runs; an unreadable config or git refuses nothing */
function gate(input) {
  try {
    const message = refusal(input);
    return message ? { code: 2, message, rule: "a whole test run on this PC" } : { code: 0 };
  } catch { return { code: 0 }; }
}

module.exports = { gate };
