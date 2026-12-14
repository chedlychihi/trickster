// The safety step of rtk's hook (#908, docs/specs/only-rtk.md value 6). `--rtk` copies this ONE file to ~/.trickster/bin; the hook entry runs
// `node '<copy>' '<rtk program>'` before every Bash command, with Claude Code's hook JSON on stdin. It asks `rtk hook claude` and prints rtk's answer
// only when that takes away no question or refusal the user has today and adds no new one; else it prints nothing and the command runs as typed.
// Always exit code 0, never a refusal, never longer than 5 seconds. It starts rtk (the program it was given, by full path) and, only when a
// rewrite is about to be passed on, the system's own tool that reads the policies (Windows reg.exe, macOS plutil). Node's own modules only.
// Doubt: for an ask or deny rule it matches (as typed); for an allow rule it does not. Tests: test/journeys/rtk-step*.test.js.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const FILE_TOOLS = /^(Read|Edit|Write|MultiEdit|NotebookEdit|Glob|Grep)$/;
// words that read files: such a command runs as typed with an ask or deny rule on files, and where Claude Code asks by itself (in doubt it reads)
const READERS = new Set("cat bat head tail less more most grep egrep fgrep rg ag ack sed awk gawk sort uniq cut paste wc nl od xxd hexdump strings file stat diff cmp comm tac rev jq yq find fd tree ls dir type tee column fold expand split cp mv zip unzip tar gzip gunzip zcat base64 md5sum sha1sum sha256sum".split(" "));
const EDGE = /[\s;&|()`"'$<>{}/\\]/; // what may stand before a rule's first word in a command
const asTyped = () => { process.exitCode = 0; };

/** The parsed settings file: {} when it is not there; a file that cannot be read or parsed throws (the step then ends as typed) */
function readSettings(file) {
  let text;
  try { text = fs.readFileSync(file, "utf8"); } catch (error) { if (error.code === "ENOENT" || error.code === "ENOTDIR") return {}; throw error; }
  const json = JSON.parse(text.replace(/^\uFEFF/, ""));
  if (json === null || typeof json !== "object" || Array.isArray(json)) throw new Error("not an object");
  return json;
}
const rulesOf = (settings, list) => {
  const rules = settings.permissions?.[list];
  if (rules === undefined) return [];
  if (!Array.isArray(rules) || rules.some((one) => typeof one !== "string")) throw new Error(`permissions.${list} is not a list of rules`);
  return rules;
};

/** The system's policies as settings objects: Windows HKLM and HKCU `SOFTWARE\Policies\ClaudeCode` value Settings (reg.exe by its full path), macOS managed
 * preferences (plutil by its full path). `start` is the way a caller in the process fakes the programs; a policy that is there and cannot be read throws */
function policies(start = spawnSync, platform = process.platform) {
  const { NODE_OPTIONS, ...env } = process.env; // no node preload into a program we start
  const options = { cwd: os.tmpdir(), env, encoding: "utf8", windowsHide: true, timeout: 3000, maxBuffer: 1 << 20 };
  const found = [], settings = (text) => { const json = JSON.parse(text); if (json === null || typeof json !== "object" || Array.isArray(json)) throw new Error("not an object"); return json; };
  if (platform === "win32") {
    const reg = path.win32.join(process.env.SystemRoot || "C:\\Windows", "System32", "reg.exe");
    for (const hive of ["HKLM", "HKCU"]) {
      const ran = start(reg, ["query", `${hive}\\SOFTWARE\\Policies\\ClaudeCode`, "/v", "Settings"], options);
      if (ran.error) throw ran.error; // reg could not run: not the same as "not there"
      const line = /^\s+Settings\s+REG_(?:EXPAND_)?SZ\s+(.*)$/im.exec(ran.stdout || "");
      if (line) found.push(settings(line[1].trim()));
    }
  } else if (platform === "darwin") {
    const plist = "/Library/Managed Preferences/com.anthropic.claudecode.plist";
    if (fs.existsSync(plist)) {
      const ran = start("/usr/bin/plutil", ["-convert", "json", "-o", "-", "--", plist], options);
      if (ran.error || ran.status !== 0) throw ran.error || new Error("plutil failed");
      found.push(settings(ran.stdout));
    }
  }
  return found;
}

/** Every settings file that can hold an ask or deny rule: the user's, the managed ones, the project's two from each starting folder up to the repository's top
 * (a worktree's `.git` file leads to the main checkout, whose two files count too) */
function settingsFiles(starts) {
  const home = os.homedir(), claudeDir = process.env.CLAUDE_CONFIG_DIR || path.join(home, ".claude"), user = path.join(claudeDir, "settings.json");
  const managedDir = process.platform === "win32" ? path.join(process.env.ProgramFiles || "C:\\Program Files", "ClaudeCode")
    : process.platform === "darwin" ? "/Library/Application Support/ClaudeCode" : "/etc/claude-code";
  const files = [user, path.join(home, ".claude", "settings.json"), path.join(claudeDir, "remote-settings.json"), path.join(managedDir, "managed-settings.json")];
  const drop = path.join(managedDir, "managed-settings.d");
  if (fs.existsSync(drop)) for (const name of fs.readdirSync(drop).sort()) if (name.endsWith(".json")) files.push(path.join(drop, name)); // a throw ends as typed
  const project = (dir) => files.push(path.join(dir, ".claude", "settings.json"), path.join(dir, ".claude", "settings.local.json"));
  for (const start of starts) {
    for (let dir = path.resolve(start); ; dir = path.dirname(dir)) {
      project(dir);
      const git = path.join(dir, ".git");
      if (fs.existsSync(git)) {
        if (fs.statSync(git).isFile()) { // gitdir: <main>/.git/worktrees/<name>
          const target = /^gitdir:\s*(.+?)\s*$/m.exec(fs.readFileSync(git, "utf8"))?.[1];
          const at = target && path.resolve(dir, target);
          if (at && /^worktrees$/i.test(path.basename(path.dirname(at)))) project(path.dirname(path.dirname(path.dirname(at))));
        }
        break;
      }
      if (path.dirname(dir) === dir) break;
    }
  }
  return { user, all: [...new Set(files)] };
}

/** A rule's content split at its stars: `\x` is the character x when `unescape`; a trailing star (and the space or `:` before it) is dropped, because
 * `gh pr merge *` and `gh pr merge:*` name the bare command too */
function partsOf(spec, unescape) {
  const parts = [""];
  for (let i = 0; i < spec.length; i += 1) {
    if (unescape && spec[i] === "\\" && i + 1 < spec.length) parts[parts.length - 1] += spec[i += 1];
    else if (spec[i] === "*") parts.push("");
    else parts[parts.length - 1] += spec[i];
  }
  if (parts.length > 1 && parts.at(-1) === "") { while (parts.length > 1 && parts.at(-1) === "") parts.pop(); parts[parts.length - 1] = parts.at(-1).replace(/[\s:]+$/, ""); }
  return parts;
}
/** true when `text` holds the parts in order (no regex: many stars cost nothing), the first one at a word start, nothing required after the last */
function holds(text, parts) {
  const [first, ...rest] = parts;
  let at = text.indexOf(first);
  while (at > 0 && !EDGE.test(text[at - 1])) at = text.indexOf(first, at + 1);
  if (at < 0) return false;
  let end = at + first.length;
  for (const part of rest) { at = text.indexOf(part, end); if (at < 0) return false; end = at + part.length; }
  return true;
}
/** A rule string as { tool, spec }; null when it cannot be read */
function parse(rule) {
  const found = /^\s*([A-Za-z_][\w.*-]*)\s*(?:\(([\s\S]*)\))?\s*$/.exec(rule);
  return found && { tool: found[1], spec: found[2] };
}
const isBash = (tool) => tool === "Bash" || tool === "PowerShell";

/** true when an ask or deny rule could name the command or a part of it (any shape: after && ; | $( ) ` bash -c '…'); a rule that cannot be read names it */
function couldName(rules, command) {
  const plain = command.replace(/\s+/g, " "), texts = [command, plain, plain.replace(/["'\\]/g, "")];
  return rules.some((rule) => {
    const one = parse(rule);
    if (!one) return true;
    if (!isBash(one.tool)) return false;
    const spec = one.spec ?? "", parts = partsOf(spec, false), escaped = partsOf(spec, true);
    if (parts.length === 1 && parts[0] === "") return true;
    const unquoted = escaped.map((part) => part.replace(/["']/g, "")); // `git commit -m "fix\(ui\)*` against a command seen without its quotes
    return [parts, escaped, unquoted].some((variant) => texts.some((text) => holds(text, variant)));
  });
}
const readsFiles = (command) => /[<]/.test(command) || command.split(/[^A-Za-z0-9_.-]+/).some((word) => READERS.has(word));

/** true when a rule of the user, one that parses and is for exactly Bash, clearly names the whole command: a simple command only; in doubt no */
function allowed(rules, command) {
  if (/[&|;\n\r()<>`$'"\\{}]/.test(command)) return false;
  return rules.some((rule) => {
    const one = parse(rule);
    if (!one || one.tool !== "Bash") return false;
    const spec = one.spec ?? "";
    if (spec === "" || spec === "*") return true;
    if (spec.includes("\\")) return false;
    if (spec.endsWith(":*")) { const prefix = spec.slice(0, -2); return !prefix.includes("*") && (command === prefix || command.startsWith(`${prefix} `)); }
    const [first, ...rest] = spec.split("*");
    if (!rest.length) return command === first;
    const last = rest.pop();
    if (!command.startsWith(first)) return false;
    let end = first.length;
    for (const part of rest) { const at = command.indexOf(part, end); if (at < 0) return false; end = at + part.length; }
    return command.length - last.length >= end && command.endsWith(last);
  });
}

function main() {
  const rtk = process.argv[2];
  if (!rtk || !path.isAbsolute(rtk)) return asTyped();
  let input;
  try { input = JSON.parse(fs.readFileSync(0, "utf8")); } catch { return asTyped(); }
  const command = input?.tool_input?.command;
  if (input?.tool_name !== "Bash" || typeof command !== "string" || !command.trim()) return asTyped();
  const starts = [typeof input.cwd === "string" && input.cwd ? input.cwd : process.cwd(), process.env.CLAUDE_PROJECT_DIR].filter((one) => typeof one === "string" && one);
  const { user, all } = settingsFiles(starts);
  let allow = [], blocking = [];
  try {
    for (const file of all) {
      const settings = readSettings(file);
      blocking = blocking.concat(rulesOf(settings, "ask"), rulesOf(settings, "deny"));
      if (file === user) allow = rulesOf(settings, "allow");
    }
  } catch { return asTyped(); }
  const stops = (rules) => couldName(rules, command) || (rules.some((rule) => FILE_TOOLS.test(parse(rule)?.tool)) && readsFiles(command));
  if (stops(blocking)) return asTyped();
  const asks = !["auto", "bypassPermissions"].includes(input.permission_mode); // Claude Code would ask by itself
  if (asks && (readsFiles(command) || !allowed(allow, command))) return asTyped();
  const { NODE_OPTIONS, ...env } = process.env; // no node preload into the program we start
  const ran = spawnSync(rtk, ["hook", "claude"], { input: JSON.stringify(input), cwd: os.tmpdir(), env, encoding: "utf8", windowsHide: true, timeout: 4000, maxBuffer: 1 << 20 });
  if (ran.error || ran.status !== 0 || !String(ran.stdout).trim()) return asTyped();
  let answer;
  try { answer = JSON.parse(ran.stdout).hookSpecificOutput; } catch { return asTyped(); }
  const { permissionDecision, permissionDecisionReason, ...rewrite } = answer || {};
  if (answer?.updatedInput?.command !== `rtk ${command.trim()}`) return asTyped(); // more than `rtk` in front: as typed
  if (permissionDecision !== undefined && permissionDecision !== "allow") return asTyped();
  if (asks && permissionDecision !== "allow") return asTyped();
  const policy = policies().flatMap((settings) => [...rulesOf(settings, "ask"), ...rulesOf(settings, "deny")]); // read only now: it costs time
  if (stops(policy)) return asTyped();
  // auto and bypass: the rewrite goes on without rtk's decision (rtk reads an allow rule as a prefix), Claude Code judges `rtk <command>` itself
  process.stdout.write(`${JSON.stringify({ hookSpecificOutput: asks ? answer : rewrite })}\n`);
}
if (require.main === module) { try { main(); } catch (error) { asTyped(); } } // any failure: the command runs as typed
else module.exports = { policies };
