// #1208 part E (docs/specs/refuse-early.md value 7), a gate of shell-gates: where the base runs its checks on GitHub, no
// agent and no main conversation starts a whole test run on this PC. It judges parsed command words, never raw text, only in
// this repository's folders. It saves time and protects no branch: when in doubt it refuses nothing.
// #1260 (docs/specs/pc-stays-usable.md value 6): the plain `node --test <file>` is refused too, with and without GitHub
// checks, when `trickster tests run` takes every file named (test/install/tests-run.test.js).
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

/** Every simple command of the line, shells' -c strings too, with the folder it runs in: [{ name, args, dir, env }];
 * env: it has its own environment word */
function commands(text, dir, powershell, depth = 0, env = false) {
  const found = [];
  for (const item of parse(text, { redirects: true, powershell })) {
    const own = head(item);
    const words = unwrap([own.name, ...own.args.map((arg) => arg.text)]);
    const name = program(words[0]).replace(/\.cmd$/, ""), args = words.slice(1);
    const set = env || item.words.slice(0, item.words.length - words.length).some((word) => /^[A-Za-z_]\w*=/.test(word.text));
    if (["cd", "pushd", "set-location", "sl"].includes(name)) {
      const to = operands(args)[0];
      if (to) dir = path.resolve(dir, process.platform === "win32" ? to.replace(/^\/([a-z])(?=\/|$)/i, "$1:") : to);
      continue;
    }
    const flag = SHELLS[name] && args.findIndex((arg) => SHELLS[name].test(arg));
    if (flag >= 0 && args[flag + 1] !== undefined && depth < 3) found.push(...commands(args.slice(flag + 1).join(" "), dir, /^p/.test(name), depth + 1, set));
    else found.push({ name, args, dir, env: set });
  }
  return found;
}

const scriptOf = (dir) => { try { return String(JSON.parse(fs.readFileSync(path.join(dir, "package.json"), "utf8")).scripts.test || ""); } catch { return ""; } };

// node flags with which nothing is tested: a syntax check or an eval
const NO_RUN = /^(?:--check|-c|--eval|-e|--print|-p)(?:=|$)/;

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
  if (name === "node" && args.includes("--test") && !args.some((arg) => NO_RUN.test(arg))) {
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

/** How this project runs named files: `tests run` for a node:test project, else its first lane's command without the files */
function runner(config) {
  const words = String(config.lanes?.[0]?.command || "node --test").split(/\s+/);
  if (words[0] === "node" && words.includes("--test")) return "trickster tests run";
  const at = words.findIndex((word, i) => i && !word.startsWith("-") && /[\\/.*]/.test(word));
  return (at < 0 ? words : words.slice(0, at)).join(" ");
}

// node flags with which the plain form passes: they run more than the tests
const OWN = /^(?:--require|-r|--import|--inspect[\w-]*|--watch[\w-]*)(?:=|$)/;
const real = (dir) => fs.realpathSync.native(dir);
const quoted = (word) => (/^[\p{L}\p{Nd}._/:-]+$/u.test(word) ? word : `"${word}"`);

/** The `tests run` line for a plain `node --test <file>…`, or null where `tests run` would not take every file */
function plainLine({ name, args, dir, env }, cwd, powershell) {
  if (name !== "node" || env || !args.includes("--test") || args.some((arg) => OWN.test(arg))) return null;
  const named = operands(args);
  if (!named.length || named.length > MOST) return null;
  const root = real(require("node:child_process").execFileSync("git", ["rev-parse", "--show-toplevel"], { cwd: dir, encoding: "utf8", windowsHide: true, timeout: 5000 }).trim());
  const files = named.map((file) => path.relative(root, path.resolve(real(dir), file)).replace(/\\/g, "/"));
  const { pathProblem } = require("../lanes/approval");
  if (files.some((file) => pathProblem(root, file, null, true))) return null;
  const config = require("../lib/config").loadConfig(root); // the lanes `tests run` will see
  try {
    require("../lanes/test-files").testLane(root, require("../lanes/plan").allLanes(config), files,
      { trust: require("../lib/main-checkout").trustDir(root), pass: config.env.pass, untracked: true });
  } catch { return null; } // no approved lane takes them: the plain form is the only way
  const there = root === real(cwd) ? "" : `cd ${quoted(root.replace(/\\/g, "/"))}${powershell ? ";" : " &&"} `; // PowerShell 5.1 has no &&
  return `${there}trickster tests run ${files.map(quoted).join(" ")} (one test: --name "<words>")`;
}

function refusal(input) {
  const command = input?.tool_input?.command;
  if (typeof command !== "string" || !WORDS.test(command)) return null;
  const cwd = input.cwd || process.cwd();
  const found = commands(command, cwd, /^powershell$/i.test(String(input.tool_name))).map((one) => ({ ...one, is: judged(one) })).filter((one) => one.is);
  if (!found.length) return null;
  const root = process.env.CLAUDE_PROJECT_DIR || cwd, main = mainOf(root);
  const here = found.filter((one) => main && mainOf(one.dir) === main);
  if (!here.length) return null;
  const config = configOf(root);
  if (require("../lib/workflow-mode").profileOf(root, config).wideRun === "allow") return null;
  const wide = config.prGate.ci === "github" && (here.some((one) => one.is.whole || (one.is.all && !freeCheck(root, config, one.is.all)))
    || wholeLanes(main, config, here.filter((one) => one.is.files).map((one) => one.is.files)) > 1);
  if (wide) return { rule: "a whole test run on this PC", message: `Blocked: a whole test run on this PC. Run the affected files, then ship: GitHub runs the rest. A whole run is the user's, in their own terminal.\nThis project's runner: \`${runner(config)} <test file>\`.\n` };
  for (const one of here) {
    const line = plainLine(one, cwd, /^powershell$/i.test(String(input.tool_name)));
    if (line) return { rule: "a test run without a memory limit", message: `Blocked: a test run without a memory limit on this PC. Run: ${line}\n` };
  }
  return null;
}

/** The gate shell-gates runs; an unreadable config or git refuses nothing */
function gate(input) {
  try {
    const found = refusal(input);
    return found ? { code: 2, ...found } : { code: 0 };
  } catch { return { code: 0 }; }
}

module.exports = { gate };
