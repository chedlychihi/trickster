#!/usr/bin/env node
// The plugin's one hook stub (spec "Claude's defaults": hooks and scripts). Every plugin hook runs
// `node hooks/pinned.js <name>`, which runs `node .trickster/pkg/v<pin>/bin/trickster.js hook <name>`: the pinned
// package's copy that `trickster update` saved in the main checkout's state folder, so the hook and the scripts it needs
// always come from the pinned version. Before it runs, the copy is checked against the SHA-256 `update` recorded in
// .trickster/pkg/v<pin>.json, and the plugin, the package and the pin must be one version (a config that names no exact
// version lets the plugin differ: the copy runs and says so once per session). Fail closed: a copy missing,
// changed or of another version, an unreadable config, or a config or state of a format newer than the copy reads
// refuses every `git commit` / `git push` (exit 2) naming `trickster update`; other commands pass with that warning
// (at session start the session is told it is refused), so the user can still repair it. A project without
// trickster.config.json is not a trickster project: nothing runs. Otherwise the copy's own exit 2 is a refusal, any
// other result passes. Self-contained (node built-ins only): it runs before anything of the copy is trusted.
// The git safety hooks use it too: `trickster doctor --git-hooks` copies this file and plugin.json into <state.dir>/githooks/, and each git hook
// runs `node pinned.js --git <hook>`, which runs the verified copy's scripts/git-guard.js. There everything fails closed: no config, a copy missing or changed, or a crash refuses.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { execFileSync, spawnSync } = require("node:child_process");

const CONFIG = "trickster.config.json";
const STATE_DIR = ".trickster"; // the default of the config's `state.dir`
// A relative folder inside the main checkout (scripts/lib/config.js checks the same; this file stays self-contained)
const isInside = (dir) => typeof dir === "string" && dir.trim() !== "" && !path.win32.isAbsolute(dir) && !path.posix.isAbsolute(dir) && !/^[A-Za-z]:/.test(dir) && !dir.split(/[\\/]/).includes("..");
// In the plugin: ../.claude-plugin/plugin.json; the git hooks' copy keeps plugin.json beside it. Neither: a crash
const PLUGIN_FILE = [path.join(__dirname, "..", ".claude-plugin", "plugin.json"), path.join(__dirname, "plugin.json")].find((file) => fs.existsSync(file));
let PLUGIN = {}, LOAD_ERROR; // #824: an unreadable plugin.json is held and thrown inside the run, whose catch still refuses a guarded command
try { PLUGIN = JSON.parse(fs.readFileSync(PLUGIN_FILE || "plugin.json", "utf8")); if (!PLUGIN || typeof PLUGIN !== "object") throw new Error("plugin.json is not an object"); } catch (error) { LOAD_ERROR = error; PLUGIN = {}; }
const START = Date.now(); // the hook's budget counts from here
const OWNER = /github\.com[/:]([^/]+)\//.exec(`${PLUGIN.repository}/`)?.[1] || "<owner>"; // from the plugin, never the config

// #825: the plugin's own parts, for what needs no copy; never loaded by the git hooks' lone copy of this file
const plugin = () => require("./stub-parts.js");
const SECRET = /(:\/\/)[^\s/]+@|((?:token|password|passwd|pwd|secret|key)\w{0,20}["']?\s*[:=]\s*["']?|--(?:password|passwd|token|secret|api-?key)\s+["']?|(?:\s-u|--user)[\s=]+["']?[^\s"':]+:)[^\s"'&;]+|-----BEGIN [A-Z0-9 ]*PRIVATE KEY[\s\S]*|\beyJ[\w-]+\.[\w-]+\.[\w-]*|\bBearer\s+[^\s"']+|\b(?:gh[pousr]_|github_pat_|sk-|[sr]k_live_|glpat-|npm_|xox[baprs]-|AKIA|ASIA|AIza)[\w-]{10,}/gi;
/** Text for the model or the owner's screen: no secret (#1204: the git hooks' lone copy needs this too), printable ASCII (replace first, cut second) */
const hide = (text) => String(text).replace(SECRET, (all, url, key) => (url ? `${url}[redacted]@` : `${key || ""}[redacted]`)); const ascii = (text, max = 400) => hide(text).replace(/[^\x20-\x7e]/g, "?").slice(0, max);

const readJson = (file) => JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "")); // a Windows editor's BOM

/** The checkout's top folder and the main checkout (git's common dir), or null outside git */
function gitPaths(folder) {
  try {
    const [top, common] = execFileSync("git", ["rev-parse", "--path-format=absolute", "--show-toplevel", "--git-common-dir"], { cwd: folder, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], windowsHide: true, timeout: 10000, killSignal: "SIGKILL" }).trim().split(/\r?\n/);
    return { top: path.resolve(top), main: path.dirname(path.resolve(common)) };
  } catch (error) {
    if (error.code === "ETIMEDOUT") throw error; // #824: a git that hung is no "not a project": the run's catch refuses a guarded command
    return null; // not a git checkout: not a trickster project
  }
}

/** SHA-256 over every file of a folder: its relative path (forward slashes, sorted) and its bytes; a link throws (never followed) */
function hashDir(dir) {
  const hash = crypto.createHash("sha256");
  const walk = (rel) => {
    const entries = fs.readdirSync(path.join(dir, rel), { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    for (const entry of entries) {
      const child = rel ? `${rel}/${entry.name}` : entry.name;
      if (entry.isDirectory()) walk(child);
      else if (!entry.isFile()) throw new Error(`a link or special file: ${child}`);
      else hash.update(`${child}\0`).update(fs.readFileSync(path.join(dir, child))).update("\0");
    }
  };
  walk("");
  return hash.digest("hex");
}

/** The saved copy of version `pin` in a state folder: { dir, version } when its SHA matches the record, else { dir, problem } */
function verifyCopy(state, pin) {
  const dir = path.join(state, "pkg", `v${pin}`);
  const recordFile = path.join(state, "pkg", `v${pin}.json`);
  if (!fs.existsSync(path.join(dir, "bin", "trickster.js")) || !fs.existsSync(recordFile)) return { dir, problem: `the pinned package v${pin} is missing (${dir})` };
  let record;
  try { record = readJson(recordFile); } catch (error) { return { dir, problem: `the record of the pinned package is unreadable (${recordFile}: ${error.message})` }; }
  let found;
  // a folder link or an unreadable file is a copy nobody can vouch for: a problem, never a crash that lets a commit pass
  try { found = hashDir(dir); } catch (error) { return { dir, problem: `the pinned package v${pin} copy cannot be hashed (${error.code || error.message})` }; }
  if (found !== record.sha256) return { dir, problem: `the pinned package v${pin} fails its SHA check (saved ${String(record.sha256).slice(0, 12)}, found ${found.slice(0, 12)})` };
  try { return { dir, version: readJson(path.join(dir, "package.json")).version, sha: found }; } catch (error) { return { dir, problem: `the pinned package's package.json is unreadable (${error.message})` }; }
}

/** [major, minor, patch, dev N or Infinity for a release], or null (lib/dev-version.js's parse; this file stays self-contained) */
const parseVersion = (text) => { const found = /^(\d+)\.(\d+)\.(\d+)(?:-dev\.(\d+))?$/.exec(String(text)); return found ? [found[1], found[2], found[3], found[4] ?? Infinity].map(Number) : null; };
/** true when version `a` sorts before `b` (false when either is no version) */
function olderThan(a, b) {
  const [left, right] = [parseVersion(a), parseVersion(b)];
  const at = left && right ? left.findIndex((part, index) => part !== right[index]) : -1;
  return at >= 0 && left[at] < right[at];
}

/** The dev pin's version in this clone (docs/specs/dev-pin.md): <state>/pkg/current.json's, or null */
const devVersion = (state) => { try { const { version } = readJson(path.join(state, "pkg", "current.json")); return parseVersion(version) ? version : null; } catch { return null; } };

/** The exact version a config names (`pin`, or the format-13 `trickster`), else this clone's current.json one, else null */
const namedVersion = (raw) => [raw?.pin, raw?.trickster].find((one) => /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(one));
const cloneVersion = (raw, state) => namedVersion(raw) ?? devVersion(state);
/** The version `update` and session start compare with: a dev project's is always the clone's own (a format-1 config may still hold an exact one) */
const ownVersion = (raw, state) => (raw?.channel === "dev" && !raw.pin ? undefined : namedVersion(raw)) ?? devVersion(state);

/** What a hook started in `folder` would run: { skip } (not a trickster project), { problem, pin } or { dir, pin, sha, reload | behind } */
function inspect(folder, fromDisk = false) {
  const disk = fromDisk ? plugin().diskPaths(folder) : null;
  const where = disk ? { top: disk.top, main: path.dirname(disk.common) } : gitPaths(folder);
  if (!where) return { skip: "not in a git checkout" };
  const configFile = path.join(where.top, CONFIG);
  if (!fs.existsSync(configFile)) return { ...where, skip: `no ${CONFIG}` };
  let raw;
  try { raw = readJson(configFile); } catch (error) { return { ...where, problem: `${CONFIG} is unreadable (${error.message})` }; }
  const stateName = raw?.state?.dir ?? STATE_DIR;
  if (!isInside(stateName)) return { ...where, pin: namedVersion(raw), problem: `${CONFIG}: state.dir must be a relative folder inside the main checkout (${JSON.stringify(stateName)})` };
  const state = path.join(where.main, stateName);
  const named = namedVersion(raw), dev = !named; // no exact version in the config: the clone's own, current.json's (docs/specs/update-no-chore-pr.md)
  const pin = named ?? devVersion(state);
  if (!pin) return { ...where, dev, problem: "no version is installed in this clone: type /trickster:update" };
  if (typeof raw.minVersion === "string" && !parseVersion(raw.minVersion)) return { ...where, dev, pin, problem: `minVersion ${raw.minVersion} is no version the hooks compare (x.y.z or x.y.z-dev.n): fix it in trickster.config.json` }; // fail closed
  if (typeof raw.minVersion === "string" && olderThan(pin, raw.minVersion)) return { ...where, dev, pin, problem: `trickster ${pin} is below minVersion ${raw.minVersion}: type /trickster:update` };
  const copy = verifyCopy(state, pin);
  if (copy.problem) return { ...where, dev, pin, problem: copy.problem };
  // dev: a plugin older than current.json runs the copy until /reload-plugins (said once per session); behind: an update that
  // stopped after the plugin moved, and the verified copy still decides
  const reload = dev && olderThan(PLUGIN.version, pin), behind = dev && olderThan(pin, PLUGIN.version);
  if ((PLUGIN.version !== pin && !reload && !behind) || copy.version !== pin) return { ...where, dev, pin, problem: `versions differ: plugin ${PLUGIN.version}, package ${copy.version}, pin ${pin}` };
  const newer = newerThan(copy.dir, pin, raw, state);
  if (newer) return { ...where, dev, pin, problem: newer };
  return { ...where, dev, pin, dir: copy.dir, sha: copy.sha, ...(reload ? { reload: pin } : {}), ...(behind ? { behind: PLUGIN.version } : {}) };
}

/** A config or a state (its format.json, written by `update`) of a format the verified copy does not read, or null */
function newerThan(dir, pin, raw, state) {
  let format;
  try { format = require(path.join(dir, "scripts", "lib", "config.js")).FORMAT; } catch (error) { return `the pinned package v${pin} cannot be read (${error.message})`; }
  const config = raw.version ?? 1;
  if (config > format) return `${CONFIG} is format ${config}, newer than trickster ${pin} reads (${format}): update trickster to the version that wrote it`;
  let marker = {};  const file = path.join(state, "format.json");  try { if (fs.existsSync(file)) marker = readJson(file); } catch { /* no marker: a state no update migrated */ }
  if ((marker.format ?? 1) > format) return `the state was migrated to format ${marker.format} by trickster ${marker.version}; trickster ${pin} reads format ${format} (its update restores the backup it left)`;
  return null;
}

// #410: a hook's limit, below the plugin's 60 s; the variable only shortens it (tests), and only a finite number counts (0 or Infinity would mean no limit)
const hookMs = (env) => { const n = Number(env.TRICKSTER_HOOK_TIMEOUT_MS); return Number.isFinite(n) && n > 0 ? Math.min(50000, Math.max(1, Math.floor(n))) : 50000; };
const HOOK_MS = hookMs(process.env);
const fixLine = (pin) => `Type /trickster:update in Claude Code (it runs trickster update from the plugin at v${pin || "<pin>"}).`;

const GH = String.raw`\bgh(?:\.exe)?`, REPO = String.raw`(?:\s+(?:-R|--repo)(?:=|\s+)?\S+)*`;
// shortcut: a text match, not a parse (the stub must work when the pinned copy cannot): any guarded text counts, an echo of it too; over-refusing is the safe side
const GUARDED = [/\bgit\b[^\n;&|]*?\s(?:commit|push)\b/i, new RegExp(`${GH}${REPO}\\s+pr${REPO}\\s+merge\\b`, "i"), new RegExp(`${GH}\\s+alias\\s+(?:import\\b|set\\b[^\\n;&|]*\\bmerge\\b)`, "i")];
const isGitWrite = (command) => {
  const text = String(command || "").replace(/[\\`]\r?\n/g, " "); // a continued line is one command
  if (GUARDED.some((one) => one.test(text))) return true;
  if (!new RegExp(`${GH}\\s+api\\b`, "i").test(text)) return false;
  return /\b(?:mergePullRequest|enablePullRequestAutoMerge)\b/.test(text) || /\/merges\b/.test(text) || (/\/pulls\/[^/\s]+\/merge\b/.test(text) && /(?:-X\s*=?\s*|--method[=\s]\s*)PUT\b/i.test(text));
};

// the PreToolUse shell hooks whose unreadable input is matched as raw text (#824)
const RAW_TEXT_HOOKS = new Set(["shell-gates", "fact-guard"]);
/** A PreToolUse call with a guarded command: refused while the hook did not finish. Unreadable JSON: raw text, only for RAW_TEXT_HOOKS */
function refuses(input, name) {
  try {
    const payload = JSON.parse(input);
    return payload.hook_event_name === "PreToolUse" && isGitWrite(payload.tool_input?.command);
  } catch {
    return RAW_TEXT_HOOKS.has(name) && isGitWrite(input);
  }
}

const eventOf = (input) => { try { return JSON.parse(input).hook_event_name; } catch { return undefined; } };
const OWN_TERMINAL = "Run the command in your own terminal (outside Claude Code), where this hook does not run; try again when the machine is less busy.";

/** The hook did not finish: a guarded command is refused (2) with one line, anything else passes (0); text from a child or an error is cleaned (#824) */
function unfinished(name, input, cause, said = "", error = "") {
  name = ascii(name, 40);
  cause = ascii(cause, 200) + (said ? ` (child said: "${ascii(said, 200).replace(/"/g, "'")}")` : "");
  const why = error ? ` Cause: ${ascii(error, 200)}` : "";
  if (refuses(input, name)) { process.stderr.write(`Blocked: the ${name} hook ${cause}, so it was not checked. ${OWN_TERMINAL}${why}\n`); return 2; }
  process.stderr.write(`trickster hooks/pinned.js: the ${name} hook ${cause}, so this call was not checked.${why}\n`);
  return 0;
}

let stdin, caught; // stdin read once: main and the catch both need it
const readStdin = () => { if (stdin === undefined) { try { stdin = fs.readFileSync(0, "utf8"); } catch (error) { stdin = ""; process.stderr.write(`trickster hooks/pinned.js: no stdin (${ascii(error.code || error.message)})\n`); } } return stdin; };

// #825: the hooks whose failure refuses a commit, push or merge; every other hook only reports
const SAFETY = new Set(["fact-guard", "shell-gates", "references-write"]);
const LONG = new Set(["PreToolUse", "Stop", "SubagentStop"]); // 60 s in hooks.json; every other event has 15 and answers within 12

// #1204: stub-parts.js refuses a subagent after a lost safety hook; parts that cannot load: today's rule
const stopsAgent = (name, input, cause) => { try { return plugin().stopsAgent(name, input, ascii(cause, 200)); } catch { return false; } };

/** Writes the event's one answer, returns the exit code; `lost`: hooks with no answer (an older copy: any of them refuses) */
function answerWith({ answer: { code: said = 0, stderr = "", context, systemMessage, decision, reason, ask, raw }, lost, asToday }, input) {
  const blocks = (name) => asToday || SAFETY.has(name);
  const agent = lost.some((one) => SAFETY.has(one.name) && stopsAgent(one.name, input, one.error || one.said || one.cause));
  const code = agent || lost.some(({ name }) => blocks(name) && refuses(input, name)) ? 2 : said;
  process.stdout.write(raw || ""); process.stderr.write(stderr);
  for (const one of lost) unfinished(one.name, blocks(one.name) ? input : "", one.cause, one.said, one.error);
  if (code === 2) for (const one of [context, systemMessage]) { if (one) process.stderr.write(`${one}\n`); }
  else if (context || systemMessage || decision || ask) process.stdout.write(JSON.stringify({ ...(decision ? { decision, reason } : {}), ...(context || ask ? { hookSpecificOutput: { hookEventName: eventOf(input), ...ask, ...(context && { additionalContext: context }) } } : {}), ...(systemMessage ? { systemMessage } : {}) }));
  return code;
}

async function main(names) {
  const bad = names.find((name) => !/^[\w-]+$/.test(name));
  if (bad !== undefined || !names.length) { process.stderr.write(`trickster hooks/pinned.js: not a hook name: ${ascii(bad ?? "", 40)}\n`); return 0; }
  const input = readStdin();
  if (LOAD_ERROR) throw LOAD_ERROR;
  const guarded = names.some((name) => refuses(input, name));
  const line = names[0] === "statusline"; // the owner's status line (also run from <state>/githooks): its text goes through as it is
  const state = inspect(process.env.CLAUDE_PROJECT_DIR || process.cwd(), !guarded && !line);
  if (state.skip) return 0;
  if (state.problem) {
    const message = `trickster: ${ascii(state.problem)}. ${ascii(fixLine(state.pin))}\n`;
    if (guarded) { process.stderr.write(`Blocked: no commit, push or merge until the pinned package is trusted (${names.join(", ")} hook). ${message}`); return 2; }
    // the session-start version check: the session is told first, so it says so before any work
    if (eventOf(input) === "SessionStart") process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: "SessionStart", additionalContext: `trickster refused this session's workflow: ${message.trim()} Tell the user this first; no commit or push works until then.` } }));
    process.stderr.write(message);
    return 0;
  }
  if (line) return spawnSync(process.execPath, [path.join(state.dir, "bin", "trickster.js"), "hook", names[0]], { input, stdio: ["pipe", "inherit", "inherit"], windowsHide: true, timeout: HOOK_MS, killSignal: "SIGKILL" }).status === 2 ? 2 : 0;
  // #825: until every safety hook answered, no way out of this process passes a guarded command, or (#1204) a subagent's call
  const missing = new Set(names.filter((name) => SAFETY.has(name))), { write } = process.stderr; // run.js captures writes: restored for the line
  process.on("exit", () => { process.stderr.write = write; if (missing.size && (guarded || (!caught && stopsAgent([...missing][0], input, "ended without an answer")))) process.exitCode = 2; });
  Object.assign(process.env, { TRICKSTER_LOADED: PLUGIN.version, ...(state.reload ? { TRICKSTER_RELOAD: state.reload } : {}), ...(state.behind ? { TRICKSTER_BEHIND: state.behind } : {}) });
  const left = (limit) => Math.max(1000, limit - (Date.now() - START)); // #824: inspect() used part of the stub's limit
  const runner = path.join(state.dir, "scripts", "hooks", "run.js");
  let done;
  if (!fs.existsSync(runner) || (names.length === 1 && !plugin().hasMain(state.dir, names[0]))) done = await plugin().older(state.dir, names, input, process.env, left(HOOK_MS), SAFETY);
  else {
    const run = require(runner), ms = left(Math.min(HOOK_MS, LONG.has(eventOf(input)) ? 50000 : 12000));
    const answer = (guarded ? run.own(names, input, ms) : await run.run(names, input, ms)) || { answered: [] }; // own process: an exit, hang or garble is seen
    const lost = names.filter((name) => !answer.answered.includes(name)).map((name) => ({ name, cause: answer.crashed?.includes(name) ? "crashed" : answer.cause || "did not finish", error: answer.errors?.[name] }));
    done = { answer, lost };
  }
  const code = answerWith(done, input);
  missing.clear();
  return code;
}

/** A git hook (git runs it at the checkout's top): the verified copy's git-guard decides; anything else refuses (1) */
function gitHook([hook, ...args]) {
  const state = inspect(process.cwd()); // never CLAUDE_PROJECT_DIR: git, not the session, says where the commit is
  const refuse = (why) => { process.stderr.write(`trickster: ${ascii(hook, 40)} refused: ${ascii(why)}\n`); return 1; };
  if (state.skip) return refuse(`${state.skip}, so the protected branches are unknown. Setup pull request not merged yet? Merge it on GitHub first. Then: git merge ${spawnSync("git", ["symbolic-ref", "--short", "refs/remotes/origin/HEAD"], { encoding: "utf8", windowsHide: true }).stdout?.trim() || "origin/<your main branch>"}. Else restore it, or leave trickster with \`git config --unset core.hooksPath\` in your own terminal`);
  if (state.problem) return refuse(`${state.problem}. ${fixLine(state.pin)}`);
  const ran = spawnSync(process.execPath, [path.join(state.dir, "scripts", "git-guard.js"), hook, ...args], { stdio: "inherit", windowsHide: true });
  if (ran.error) return refuse(`the guard did not run (${ran.error.message})`);
  return ran.status === 0 ? 0 : 1;
}

if (require.main === module) {
  const argv = process.argv.slice(2);
  // #824: a crashed plugin hook checked nothing: a guarded command is refused, the rest passes; a crashed git hook refuses (fail closed)
  const git = argv[0] === "--git";
  new Promise((resolve) => resolve(git ? gitHook(argv.slice(1)) : main(argv))).then((code) => { process.exitCode = code; }, (error) => {
    caught = true; if (git) process.stderr.write(`trickster hooks/pinned.js: ${ascii(error.message)}\n`);
    const safety = argv.find((name) => SAFETY.has(name)), why = String(error.message).split("\n")[0];
    let code = git ? 0 : unfinished(safety || argv[0] || "", readStdin(), `crashed (${why})`);
    if (!git && safety && stopsAgent(safety, readStdin(), why)) code = 2;
    process.exitCode = git ? 1 : code;
  });
}

module.exports = { hide, ascii, hookMs, hashDir, verifyCopy, devVersion, cloneVersion, namedVersion, ownVersion, inspect, isGitWrite, fixLine, gitPaths, gitHook, OWNER };
