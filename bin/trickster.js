#!/usr/bin/env node
// The trickster CLI (spec "Claude's defaults": CLI commands). Phase 1 builds `hook <name>` (what the plugin's thin hooks
// run from the pinned copy) and `doctor`, phase 2 `doctor --git-hooks` and the config check, phase 3 `story` and
// `doctor --restore`, phase 4 `rule`, `doctor --audit` and the overrides doctor lists, phase 5 `check`, `ship`, `merge`,
// `runs`, phase 6 `dashboard`, phase 8 `init`, `update` and `doctor --setup`.
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const ROOT = path.join(__dirname, "..");
const VERSION = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8")).version;
const USAGE = `trickster ${VERSION}
  setup --detect | --answers <file>   what /trickster:setup runs: --detect prints what it proposes (writes nothing);
                                      --answers writes trickster.config.json, .gitignore, the plugin pin and the clone letter;
                                      --shim puts trickster on your own terminal's PATH (on your yes), --remove-shim undoes it;
                                      --statusline [--replace] shows the running agents in Claude Code's status line;
                                      --rtk installs rtk and its hook in your home folder (on your yes), --remove-rtk undoes it
  tools                               the suggested tools: ✅ found, ❌ missing with its install command (you run it)
  approve <lane> | --all            record the owner's approval of one lane's command or every lane in this clone
  lanes --unapproved                  show the unapproved lane commands (main conversation); the owner's chat reply "approve lanes" approves them
  check [--light | --all | --lane <name>] [--no-post] [--story <id>]  gates, touched lanes and a UI story's screenshots;
                                      --all is the release run (every lane, no cache with releaseRunsAll)
  ship --title <title> --body <file> [--story <id>] [--base <branch>] [--part <x>]  sync, check, push and PR; prints its checks
  merge <pr> [--no-wait]              enforce the local status, required PR checks (waited for on GitHub CI), template, tests-first, Look OK and the local merge gate
  merge --train [--max <n>]           merge every ready, approved PR in order after one gate run; a red train splits in halves
  map parts [<folder>] | uses <file or name> | touches [<files>] [--json]  who uses a part, what a change touches, what exists
                                      already; reads the files at the question, writes nothing
  tests why <file> | old <story>      one test file's time and cause; old: the old tests a spec's "Gone or changed" hits, without a row
  runs [--last N]                     recent check and ship runs
  changes [--since <date|24h|7d|handoff>]  merged work by main story since a point (default: the last session hand-off)
  shot <url> <out.png> [--width N] [--height N] [--steps <file.json>]  a full-page picture with the installed Chrome or Edge, headless, temp profile removed
                                      (agents never start a browser themselves; ui.browser names another)
  shot --diff <built.png> <target.png>  the differing boxes of two PNGs, or "no difference"
  codex run|collect <story>           sandboxed job in a full clone; collect tests-first patches or uncommitted work
  verdict <APPROVED|CHANGES> --sha <40-char head> [--classes <a>;<b>]  a reviewer agent records its own verdict (never the main conversation)
  worktree add <story> [--at <folder>] | remove <story>  a story's own folder with the shared folders linked (devEnv.linkDirs);
                                      remove: its links first, then the folder; refused for changed files, a running agent, an unmerged PR
  cleanup [--dry-run]                 the sweep: merged stories' folders and branches, saved versions, old agents, runs, temp folders;
                                      --dry-run prints what would go and what stays, removes nothing; also run when the line is reached
  next [<story>] [--json]             where a story is and what comes next, who does it, the command, what is yours (the workflow map)
  story [<command>]                   stories and facts: list, add, set, show, done, fact, watch, … (scripts/story/cli.js)
  story status [--json] [--no-file] [--since <ISO>]  the plan as one view (local data only), also written to <state>/status.md
  story track add|set|retire|list    tracks of the plan view; story line, story move: the order and its line; story status need add|done: notes
  changelog join [--version <heading>]  move the story fragments (docs/changes) into CHANGELOG.md; commit it yourself
  references [<command>]            picked references: add, reject, list [--area <name> | --story <id>], researched, drop
  switch [<name> [<value> | --clear]]  list, print or set the clone's owner switches (the local merge gate: localGate on|off)
  set <key> <value> | set --unset <key> | set --reset | unset <key> | settings [--json]  clone workflow settings
  profile [<name> | --clear] [--story <id>]  print or choose quick, standard, strict for this clone or story
  work [<profile>] [--away <hours|HH:MM|open|off>] [--checks github|pc|default]  work profile, away and builder's check
  agents [--session <id>] [--watch]   the running agents and background commands; --watch waits for a quiet one (exit 0 lines, 2 none, 3 off)
  traps add "<line>" | flush [--batch]  queue an agent-trap line; flush the queue to the docs/traps branch (one docs PR a day, or now with --batch)
  hook <name>                         run one hook of this package (the plugin's hooks call it)
  dashboard [--port N] [--restart]    the local dashboard on 127.0.0.1: prints its address;
                                      --restart replaces the one running; --ensure starts one detached (session start);
                                      --link [--print] opens it with the key; --new-key locks every browser out; --address prints the address only
  extend check|place <name> [--files <a,b>] [--result report|stop] [--tried <hand-off>]  a project's own agent or skill (skill extend)
  rule [<kind>:<name>]                an agent, skill or rule as a session uses it (the project's override first)
  doctor [--git-hooks [--chain] | --restore | --audit]   this clone's trickster state, config and overrides; --git-hooks
                                      installs the git safety hooks (--chain: the project's own hooks run after them); --restore [--clone <letter>]
                                      rebuilds the stories from the facts log and the merged PRs; --audit
                                      [--update-baseline] doc sizes, doc templates and near copies against their ratchets
  doctor --secrets [--staged] [paths…]  secret scan (always includes trickster.config.json)
  doctor --packages | --specs | --docs-impact [--base branch]  installed dependencies; spec/story status; docs map notes for a branch
  story check-tests <id>              tests-first commits and the tests-written fact's commit in git
  update [--source <repository>]      what /trickster:update runs: check this plugin against its tag, save it as the pinned
                                      copy, back up and migrate the config and state; --workflow rewrites the CI workflow
                                      to the fixed text; --to <version> names a move back on purpose; --auto asks the owner
                                      before a format migration; --rollback puts the previous saved copy back
  update --latest [--source <repo>]   the newest tag of the project's channel through --from-chat (session start, /sync);
                                      one update at a time per clone
  update --from-chat <version>        what /trickster:update runs: moves the plugin to <version> through the claude CLI (in the
                                      main checkout), then runs that plugin's update
  doctor --setup                      the setup check: node, git, gh, the config, the pinned copy, the git hooks, .gitignore
  import --from <adapter> [--dry-run] bring another workflow's stories into .trickster/; adapters are importer extensions`;

/** Runs scripts/hooks/<name>.js with this process's stdin and output; its exit code is the hook's */
function hook(name) {
  if (!/^[\w-]+$/.test(name || "")) { process.stderr.write(`trickster hook: not a hook name: ${name || "(none)"}\n`); return 1; }
  const file = path.join(ROOT, "scripts", "hooks", `${name}.js`);
  if (!fs.existsSync(file)) { process.stderr.write(`trickster hook: no hook ${name} in ${path.dirname(file)}\n`); return 1; }
  // stdin, stdout and stderr go through byte for byte; the exit code is settled first: recording a blocked call (#395) can never change it
  // (hooks/pinned.js turns any exit other than 2 into a pass)
  let input;
  try { input = fs.readFileSync(0); } catch { input = Buffer.alloc(0); } // no stdin: the hook sees none
  // #410: bounded below hooks/pinned.js's own limit (50 s, TRICKSTER_HOOK_TIMEOUT_MS): the child is killed here (a killed parent leaves it
  // running on Windows) and exit 124 tells pinned.js it timed out
  // (the rule of hookMs in hooks/pinned.js, not loaded here: it needs the plugin's plugin.json beside it, and a crash here is a pass)
  const own = Number(process.env.TRICKSTER_HOOK_TIMEOUT_MS);
  const limit = Math.max(1, Math.floor((Number.isFinite(own) && own > 0 ? Math.min(50000, own) : 50000) * 0.8));
  const ran = spawnSync(process.execPath, [file], { input, env: { ...process.env, TRICKSTER_CAUSE_FD: "3" }, stdio: ["pipe", "pipe", "pipe", "pipe"],
    windowsHide: true, maxBuffer: 64 * 1024 * 1024, timeout: limit, killSignal: "SIGKILL" });
  if (ran.error?.code === "ETIMEDOUT") { process.stderr.write(`trickster hook: ${name} timed out after ${limit} ms\n`); return 124; }
  if (ran.error && ran.status !== 2) { process.stderr.write(`trickster hook: ${name} did not run: ${ran.error.message}\n`); return 1; }
  if (ran.stdout?.length) process.stdout.write(ran.stdout);
  if (ran.stderr?.length) process.stderr.write(ran.stderr);
  if (ran.status === 2) {
    try { require("../scripts/story/retro-record").blocked(name, input, ran.stderr); } catch (error) { process.stderr.write(`retro entry not recorded: ${String(error.message).split("\n")[0]}\n`); }
  }
  if (ran.output?.[3]?.length) process.stderr.write(ran.output[3]);
  return ran.status ?? 1;
}
/** This clone's state, one line each; exit 1 when a hook would refuse commits */
function doctor() {
  const { inspect, fixLine } = require("../hooks/pinned.js");
  const state = inspect(process.cwd());
  const lines = [`trickster ${VERSION}, node ${process.version}, ${process.platform === "win32" ? "Windows" : process.platform}`]; // main() already warned "not tested on"
  const { capLine, cpuCap } = require("../scripts/lib/cpu");
  const cap = capLine(cpuCap());
  if (cap) lines.push(cap);
  if (state.top) lines.push(`project: ${state.top} (main checkout ${state.main})`);
  if (state.skip) lines.push(`not a trickster project here: ${state.skip}`);
  if (state.pin) lines.push(state.dev ? `version: ${state.pin} (this clone's current.json)` : `pin: ${state.pin} (trickster.config.json)`);
  if (state.problem) lines.push(`problem: ${state.problem}. ${fixLine(state.pin)}`);
  if (state.dir) lines.push(`pinned copy: ${state.dir}, verified (sha256 ${state.sha.slice(0, 12)})`);
  const shimNote = require("../scripts/install/shim").shimNote(); // a note: the exit code stays
  if (shimNote) lines.push(shimNote);
  lines.push(...[require("../scripts/lib/own-temp").problem()].filter(Boolean)); // #920
  let configProblem = null;
  if (state.top && state.skip === undefined) {
    try {
      const config = require("../scripts/lib/config").loadConfig(state.top);
      const { protected: guarded } = require("../scripts/lib/branches").branches(config);
      lines.push(`config: valid; base ${config.branches.base}, live ${config.branches.live}, guarded ${guarded.join(", ")}; mode ${require("../scripts/lib/workflow-mode").currentMode(state.top, config)}`);
      const { loadOverrides, overrideLines } = require("../scripts/lib/overrides");
      const loaded = loadOverrides(state.top, config);
      lines.push(...overrideLines(loaded, VERSION));
      const playbookLines = require("../scripts/checks/doctor").playbookNotes(state.top, config);
      lines.push(...playbookLines);
      if (playbookLines.some((line) => line.startsWith("problem:"))) configProblem = "playbook refused";
      lines.push(...require("../scripts/checks/doctor").referenceNotes(state.top, config));
      lines.push(...require("../scripts/checks/doctor").laneNotes(state.top, config));
      lines.push(...require("../scripts/checks/doctor").tagNotes(state.top, config));
      lines.push(...require("../scripts/checks/doctor").ciNotes(config));
      lines.push(...require("../scripts/checks/doctor").switchNotes(state.top), ...require("../scripts/checks/doctor").mapNotes(state.top, config), ...require("../scripts/checks/doctor").workNotes(state.top, config));
      lines.push(...require("../scripts/install/plugin-settings").allowHint(state.top)); // #383: read only
      if (loaded.refused.length) configProblem = "override refused";
      try {
        lines.push(...require("../scripts/story/issue-intake").doctorNotes(state.top, config));
      } catch (error) {
        lines.push(`note: issue intake couldn't read the story store: ${String(error.message).replace(/\s+/g, " ").trim()}`);
      }
    } catch (error) {
      configProblem = error.message;
      lines.push(`problem: ${error.message}`);
    }
  }
  console.log(lines.join("\n"));
  return state.problem || configProblem ? 1 : 0;
}

/** Installs the git safety hooks (Claude runs it after the owner's OK in /trickster:setup); --chain keeps the project's */
async function gitHooks(args) {
  const { installGitHooks } = require("../scripts/lib/git-hooks");
  try { return (await installGitHooks(process.cwd(), { chain: args.includes("--chain") })) ? 0 : 1; } catch (error) {
    process.stderr.write(`trickster doctor --git-hooks: ${error.message}\n`);
    return 1;
  }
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
  const done = require("../scripts/audit/run").audit(root, config, { update: args.includes("--update-baseline"), specCases: config.work ? require("../scripts/lib/workflow-mode").profileOf(root, config).specCases : "block" }); // the clone's active profile (#896)
  for (const area of done.updated) console.log(`baseline ${area} updated (.trickster-baselines/)`);
  for (const line of done.warnings) console.log(`warning: ${line}`);
  console.log(done.problems.length ? done.problems.map((line) => `- ${line}`).join("\n") : "Audit clean.");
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
  if (!command || [command, ...rest].some((arg) => arg === "--help" || arg === "-h")) { console.log(USAGE); return 0; }
  if (command === "hook") return hook(rest[0]);
  try { require("../scripts/lib/own-temp").enter(); } catch (error) { process.stderr.write(`trickster: own temp folder not used: ${error.message}\n`); } // #920: the system's, as before
  if (process.platform !== "win32") process.stderr.write(`trickster: not tested on ${process.platform}\n`);
  if (command === "worktree") return require("../scripts/story/worktrees").main(rest); if (command === "cleanup") return require("../scripts/story/cleanup").main(rest);
  if (command === "story") return require("../scripts/story/cli").main(rest);
  if (command === "next") return require("../scripts/story/next").main(rest);
  if (command === "verdict") return require("../scripts/story/verdict").main(rest);
  if (command === "changelog") return require("../scripts/story/changelog").main(rest);
  if (command === "references") return require("../scripts/references/cli").main(rest);
  if (["set", "settings", "unset"].includes(command)) return require("../scripts/settings/cli").main(command, rest); if (command === "switch") return require("../scripts/switch/cli").main(rest);
  if (command === "first-push") return require("../scripts/install/first-push").main(rest);
  if (command === "profile") return require("../scripts/profile/cli").main(rest);
  if (command === "work") return require("../scripts/work/cli").main(rest);  if (command === "extend") return require("../scripts/extend/cli").main(rest);
  if (command === "codex") return require("../scripts/codex/cli").main(rest);
  if (command === "import") return require("../scripts/import/cli").main(rest);
  if (command === "check") return require("../scripts/lanes/check").main(rest);
  if (command === "map") return require("../scripts/map/cli").main(rest);
  if (command === "tests") return require(rest[0] === "old" ? "../scripts/checks/old-tests" : "../scripts/lanes/why").main(rest);
  if (command === "ci-verdict") return require("../scripts/lib/ci-verdict").verdict(rest);
  if (command === "ship") return require("../scripts/ship/ship").main(rest);
  if (command === "merge") return require("../scripts/ship/merge").main(rest);
  if (command === "runs") return require("../scripts/lib/runs").main(rest);
  if (command === "changes") return require("../scripts/story/changes").main(rest);
  if (command === "shot") return require("../scripts/lib/browser").main(rest);
  if (command === "traps") return require("../scripts/lib/traps").main(rest);
  if (command === "agents") return require("../scripts/story/agents-cli").main(rest);
  if (command === "rule") return rule(rest[0]);
  if (command === "dashboard") return require("../scripts/dashboard/launch").main(rest);
  if (command === "doctor" && require("../scripts/checks/doctor").FLAGS.some((flag) => rest.includes(flag))) return require("../scripts/checks/doctor").run(rest);
  if (command === "doctor" && rest.includes("--setup")) return require("../scripts/checks/setup").main(rest);
  if (command === "doctor" && rest.includes("--audit")) return audit(rest);
  if (command === "update" && rest.includes("--latest")) return require("../scripts/install/latest").main(rest);
  if (command === "update" && rest.includes("--from-chat")) return require("../scripts/install/plugin-update").main(rest);
  if (command === "update") return require("../scripts/install/update").main(rest);
  if (command === "setup") return require("../scripts/install/setup").main(rest);
  if (command === "tools") return require("../scripts/install/suggested").main(); if (command === "approve") return require("../scripts/lanes/approve-cli").main(rest);
  if (command === "lanes") return require("../scripts/lanes/lanes-cli").main(rest);
  if (command === "init") { process.stderr.write("trickster init is gone: install the plugin, then type /trickster:setup in Claude Code (https://github.com/chedlychihi/trickster/blob/main/docs/onboarding.md)\n"); return 1; }
  if (command === "doctor" && rest.includes("--restore")) return restore(rest);
  if (command === "doctor" && rest.includes("--git-hooks")) return gitHooks(rest);
  if (command === "doctor") return doctor();
  process.stderr.write(`trickster: unknown command ${command}\n${USAGE}\n`);
  return 1;
}

if (require.main === module) {
  // a synchronous throw becomes a rejection too: one line, never a stack
  new Promise((resolve) => resolve(main(process.argv.slice(2)))).then((code) => { process.exitCode ??= code; }, (error) => {
    process.stderr.write(`trickster: ${error.message}\n`);
    process.exitCode ||= 1;
  });
}
module.exports = { main };
