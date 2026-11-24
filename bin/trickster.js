#!/usr/bin/env node
// The trickster CLI (spec "Claude's defaults": CLI commands). Phase 1 builds `hook <name>` (what the plugin's thin hooks
// run from the pinned copy) and `doctor`, phase 2 `doctor --git-hooks` and the config check, phase 3 `story` and
// `doctor --restore`, phase 4 `rule`, `doctor --audit` and the overrides doctor lists, phase 5 `check`, `ship`, `merge`,
// `runs`, phase 6 `dashboard`, phase 8 `init`, `update` and `doctor --setup`; every other command names the phase that
// builds it and exits 2.
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const ROOT = path.join(__dirname, "..");
const VERSION = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8")).version;
const LATER = {}; // every listed command is built (phases 1-9)
const USAGE = `trickster ${VERSION}
  init [--source <repository>]        the setup Q&A in your own terminal: writes trickster.config.json, saves the pinned copy
  check [--light | --all | --lane <name>] [--story <id>]  gates, touched lanes and a UI story's screenshots;
                                      --all is the release run (every lane, no cache with releaseRunsAll)
  ship --title <title> --body <file> [--story <id>] [--base <branch>]  sync, check, push and PR; prints its checks
  merge <pr>                          enforce the local status, required PR checks, template, tests-first and Look OK
  runs [--last N]                     recent check and ship runs
  codex run|collect <story>           sandboxed job in a full clone; collect tests-first patches or uncommitted work
  story [<command>]                   stories and facts: list, add, set, show, done, fact, watch, … (scripts/story/cli.js)
  hook <name>                         run one hook of this package (the plugin's hooks call it)
  dashboard [--port N] [--restart]    the local dashboard on 127.0.0.1: prints its address and start token;
                                      --restart replaces the one running
  rule [<kind>:<name>]                an agent, skill or rule as a session uses it (the project's override first)
  doctor [--git-hooks | --restore | --audit]   this clone's trickster state, config and overrides; --git-hooks
                                      installs the git safety hooks after your typed OK; --restore [--clone <letter>]
                                      rebuilds the stories from the facts log and the merged PRs; --audit
                                      [--update-baseline] doc sizes, doc templates and near copies against their ratchets
  doctor --secrets [--staged] [paths…]  secret scan (always includes trickster.config.json)
  doctor --packages | --specs          installed dependencies; spec/story status consistency
  doctor --docs-impact [--base branch] docs map notes for changes in this branch
  story check-tests <id>              tests-first commits and the tests-written fact's commit in git
  update [--source <repository>]      save and verify this version as the pinned copy, back up and migrate the config and state
  doctor --setup                      the setup check: node, git, gh, the config, the pinned copy, the git hooks, .gitignore
  import --from <adapter> [--dry-run] bring another workflow's stories into .trickster/; adapters are importer extensions`;

const later = (name, phase) => { process.stderr.write(`trickster ${name}: not built yet (phase ${phase})\n`); return 2; };

/** Runs scripts/hooks/<name>.js with this process's stdin and output; its exit code is the hook's */
function hook(name) {
  if (!/^[\w-]+$/.test(name || "")) { process.stderr.write(`trickster hook: not a hook name: ${name || "(none)"}\n`); return 1; }
  const file = path.join(ROOT, "scripts", "hooks", `${name}.js`);
  if (!fs.existsSync(file)) { process.stderr.write(`trickster hook: no hook ${name} in ${path.dirname(file)}\n`); return 1; }
  const ran = spawnSync(process.execPath, [file], { stdio: "inherit", env: process.env, windowsHide: true });
  if (ran.error) { process.stderr.write(`trickster hook: ${name} did not run: ${ran.error.message}\n`); return 1; }
  return ran.status ?? 1;
}

/** This clone's state, one line each; exit 1 when a hook would refuse commits */
function doctor() {
  const { inspect, fixLine } = require("../hooks/pinned.js");
  const state = inspect(process.cwd());
  const lines = [`trickster ${VERSION}, node ${process.version}, ${process.platform === "win32" ? "Windows" : process.platform}`]; // main() already warned "not tested on"
  if (state.top) lines.push(`project: ${state.top} (main checkout ${state.main})`);
  if (state.skip) lines.push(`not a trickster project here: ${state.skip}`);
  if (state.pin) lines.push(`pin: ${state.pin} (trickster.config.json)`);
  if (state.problem) lines.push(`problem: ${state.problem}. ${fixLine(state.pin)}`);
  if (state.dir) lines.push(`pinned copy: ${state.dir}, verified (sha256 ${state.sha.slice(0, 12)})`);
  let configProblem = null;
  if (state.top && state.skip === undefined) {
    try {
      const config = require("../scripts/lib/config").loadConfig(state.top);
      const { protected: guarded } = require("../scripts/lib/branches").branches(config);
      lines.push(`config: valid; base ${config.branches.base}, live ${config.branches.live}, guarded ${guarded.join(", ")}; mode ${require("../scripts/lib/workflow-mode").currentMode(state.top, config)}`);
      const { loadOverrides, overrideLines } = require("../scripts/lib/overrides");
      const loaded = loadOverrides(state.top, config);
      lines.push(...overrideLines(loaded, VERSION));
      if (loaded.refused.length) configProblem = "override refused";
    } catch (error) {
      configProblem = error.message;
      lines.push(`problem: ${error.message}`);
    }
  }
  console.log(lines.join("\n"));
  return state.problem || configProblem ? 1 : 0;
}

/** Installs the git safety hooks after the user's typed yes; refused without an interactive terminal */
async function gitHooks() {
  const { installGitHooks } = require("../scripts/lib/git-hooks");
  const ask = (question) => new Promise((resolve) => {
    const prompt = require("node:readline").createInterface({ input: process.stdin, output: process.stdout });
    prompt.question(question, (answer) => { prompt.close(); resolve(answer); });
  });
  return (await installGitHooks(process.cwd(), { ask })) ? 0 : 1;
}

/** Rebuilds the story list from the facts log and the merged PRs (never over a list that holds stories) */
function restore(args) {
  const at = args.indexOf("--clone");
  const done = require("../scripts/story/restore").restore(process.cwd(), { clone: at < 0 ? undefined : args[at + 1] });
  if (done.error) { process.stderr.write(`trickster doctor --restore: ${done.error}\n`); return 1; }
  console.log(`Restored ${done.stories} stories (${done.merged} merged on GitHub), ${done.foreign} from the other clone`);
  return 0;
}

/** The offline audits against their ratchets (scripts/audit/run.js); --update-baseline lowers them */
function audit(args) {
  const { loadConfig, withDefaults } = require("../scripts/lib/config");
  const root = require("../hooks/pinned.js").gitPaths(process.cwd())?.top || process.cwd();
  const config = loadConfig(root) || withDefaults({});
  const done = require("../scripts/audit/run").audit(root, config, { update: args.includes("--update-baseline") });
  for (const area of done.updated) console.log(`baseline ${area} updated (.trickster-baselines/)`);
  console.log(done.problems.length ? done.problems.map((line) => `- ${line}`).join("\n") : "Audit clean: doc sizes, doc templates, near copies.");
  return done.problems.length ? 1 : 0;
}

/** `trickster rule [<kind>:<name>]`: the file a session uses (the project's override, else the core one), or the list */
function rule(target) {
  const { loadConfig, withDefaults } = require("../scripts/lib/config");
  const { resolve } = require("../scripts/lib/overrides");
  const root = require("../hooks/pinned.js").gitPaths(process.cwd())?.top || process.cwd();
  const config = loadConfig(root) || withDefaults({});
  if (!target) {
    for (const kind of ["agents", "skills", "rules"]) {
      const dir = path.join(ROOT, kind);
      const names = fs.existsSync(dir) ? fs.readdirSync(dir).map((name) => name.replace(/\.md$/, "")) : [];
      console.log(`${kind}: ${names.join(", ") || "none"}`);
    }
    return 0;
  }
  const [kind, name] = String(target).split(":");
  if (!["agent", "skill", "rule"].includes(kind) || !name) { process.stderr.write("trickster rule: agent:<name> | skill:<name>[/<file>] | rule:<name>\n"); return 1; }
  try { require("../scripts/lib/overrides").coreFile(kind, name); } catch (error) { process.stderr.write(`trickster rule: ${error.message}\n`); return 1; }
  const file = resolve(root, config, kind, name);
  if (!file) { process.stderr.write(`trickster rule: no core ${kind} ${name}, and no override of it\n`); return 1; }
  process.stdout.write(fs.readFileSync(file, "utf8"));
  return 0;
}

function main(argv) {
  const [command, ...rest] = argv;
  if (command === "--version") { console.log(VERSION); return 0; }
  if (!command || command === "--help" || command === "-h") { console.log(USAGE); return 0; }
  if (command === "hook") return hook(rest[0]);
  if (process.platform !== "win32") process.stderr.write(`trickster: not tested on ${process.platform}\n`);
  if (command === "story") return require("../scripts/story/cli").main(rest);
  if (command === "codex") return require("../scripts/codex/cli").main(rest);
  if (command === "import") return require("../scripts/import/cli").main(rest);
  if (command === "check") return require("../scripts/lanes/check").main(rest);
  if (command === "ship") return require("../scripts/ship/ship").main(rest);
  if (command === "merge") return require("../scripts/ship/merge").main(rest);
  if (command === "runs") return require("../scripts/lib/runs").main(rest);
  if (command === "rule") return rule(rest[0]);
  if (command === "dashboard") return require("../scripts/dashboard/launch").main(rest);
  if (command === "doctor" && require("../scripts/checks/doctor").FLAGS.some((flag) => rest.includes(flag))) return require("../scripts/checks/doctor").run(rest);
  if (command === "doctor" && rest.includes("--setup")) return require("../scripts/checks/setup").main();
  if (command === "doctor" && rest.includes("--audit")) return audit(rest);
  if (command === "update") return require("../scripts/install/update").main(rest);
  if (command === "init") return require("../scripts/install/init").main(rest);
  if (command === "doctor" && rest.includes("--restore")) return restore(rest);
  if (command === "doctor" && rest.includes("--git-hooks")) return gitHooks();
  if (command === "doctor") return doctor();
  if (Object.hasOwn(LATER, command)) return later(command, LATER[command]);
  process.stderr.write(`trickster: unknown command ${command}\n${USAGE}\n`);
  return 1;
}

if (require.main === module) {
  Promise.resolve(main(process.argv.slice(2))).then((code) => { process.exitCode = code; }, (error) => {
    process.stderr.write(`trickster: ${error.message}\n`);
    process.exitCode = 1;
  });
}

module.exports = { main };
