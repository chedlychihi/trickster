// The safety step of rtk's hook (#908, docs/specs/only-rtk.md value 6). `--rtk` copies this ONE file to ~/.trickster/bin; the hook entry runs
// `node '<copy>' '<rtk program>'` before every Bash command, with Claude Code's hook JSON on stdin. It asks `rtk hook claude` and prints rtk's answer
// only when that takes away no question or refusal the user has today and adds no new one; else it prints nothing and the command runs as typed.
// Always exit code 0, never a refusal, never longer than 5 seconds. It starts one program: the rtk it was given by full path. Node's own modules only.
// Doubt: for an ask or deny rule it matches (as typed); for an allow rule it does not. Tests: test/journeys/rtk-step*.test.js.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const FILE_TOOLS = /^(Read|Edit|Write|MultiEdit|NotebookEdit|Glob|Grep)$/;
// words that read files: with an ask or deny rule on files such a command runs as typed (a long list: in doubt it reads)
const READERS = new Set("cat bat head tail less more most grep egrep fgrep rg ag ack sed awk gawk sort uniq cut paste wc nl od xxd hexdump strings file stat diff cmp comm tac rev jq yq find fd tree ls dir type tee column fold expand split cp mv zip unzip tar gzip gunzip zcat base64 md5sum sha1sum sha256sum".split(" "));
const BOUNDARY = "(?:^|[\\s;&|()`\"'$<>{}/\\\\])";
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

/** Every settings file that can hold an ask or deny rule: the user's, the managed ones, the project's two from the session's folder up to the repository's top */
function settingsFiles(cwd) {
  const home = os.homedir(), user = path.join(process.env.CLAUDE_CONFIG_DIR || path.join(home, ".claude"), "settings.json");
  const managedDir = process.platform === "win32" ? path.join(process.env.ProgramFiles || "C:\\Program Files", "ClaudeCode")
    : process.platform === "darwin" ? "/Library/Application Support/ClaudeCode" : "/etc/claude-code";
  const files = [user, path.join(home, ".claude", "settings.json"), path.join(managedDir, "managed-settings.json")];
  const drop = path.join(managedDir, "managed-settings.d");
  if (fs.existsSync(drop)) for (const name of fs.readdirSync(drop).sort()) if (name.endsWith(".json")) files.push(path.join(drop, name)); // a throw ends as typed
  for (let dir = path.resolve(cwd); ; dir = path.dirname(dir)) {
    files.push(path.join(dir, ".claude", "settings.json"), path.join(dir, ".claude", "settings.local.json"));
    if (fs.existsSync(path.join(dir, ".git")) || path.dirname(dir) === dir) break;
  }
  return { user, all: [...new Set(files)] };
}

const escape = (text) => text.replace(/[.+?^${}()|[\]\\]/g, "\\$&");
/** A Bash rule's content ("gh pr merge:*", "gh * 1") as a regex body; null: it names every command */
function bodyOf(spec) {
  if (spec === undefined || spec === "" || spec === "*") return null;
  const prefix = spec.endsWith(":*");
  const body = (prefix ? spec.slice(0, -2) : spec).split("*").map(escape).join("[\\s\\S]*");
  return body;
}
/** A rule string as { tool, spec }; one that cannot be read is { tool: "Bash" } (names everything: in doubt) */
function parse(rule) {
  const found = /^\s*([A-Za-z_][\w.-]*)\s*(?:\(([\s\S]*)\))?\s*$/.exec(rule);
  return found ? { tool: found[1], spec: found[2] } : { tool: "Bash" };
}
const isBash = (tool) => tool === "Bash" || tool === "PowerShell";

/** true when an ask or deny rule could name the command or a part of it (any shape: after && ; | $( ) ` bash -c '…'; spaces and quotes ignored) */
function couldName(rules, command) {
  const plain = command.replace(/\s+/g, " "), bare = plain.replace(/["'\\]/g, "");
  return rules.map(parse).filter((rule) => isBash(rule.tool)).some((rule) => {
    const body = bodyOf(rule.spec?.replace(/(?::\*|[\s*])+$/, "")); // read as a prefix: a rule that ends in ` *` names the command without arguments too
    if (body === null) return true;
    const regex = new RegExp(BOUNDARY + body);
    return regex.test(command) || regex.test(plain) || regex.test(bare);
  });
}
const readsFiles = (command) => /[<]/.test(command) || command.split(/[^A-Za-z0-9_.-]+/).some((word) => READERS.has(word));

/** true when a rule of the user clearly names the whole command: a simple command only, the whole of it; in doubt no */
function allowed(rules, command) {
  if (/[&|;\n\r()<>`$'"\\{}]/.test(command)) return false;
  return rules.map(parse).filter((rule) => isBash(rule.tool)).some((rule) => {
    const body = bodyOf(rule.spec);
    if (body === null) return true;
    return new RegExp(rule.spec.endsWith(":*") ? `^${body}(?: [\\s\\S]*)?$` : `^${body}$`).test(command);
  });
}

function main() {
  const rtk = process.argv[2];
  if (!rtk || !path.isAbsolute(rtk)) return asTyped();
  let input;
  try { input = JSON.parse(fs.readFileSync(0, "utf8")); } catch { return asTyped(); }
  const command = input?.tool_input?.command;
  if (input?.tool_name !== "Bash" || typeof command !== "string" || !command.trim()) return asTyped();
  const { user, all } = settingsFiles(typeof input.cwd === "string" && input.cwd ? input.cwd : process.cwd());
  let allow = [], blocking = [];
  try {
    for (const file of all) {
      const settings = readSettings(file);
      blocking = blocking.concat(rulesOf(settings, "ask"), rulesOf(settings, "deny"));
      if (file === user) allow = rulesOf(settings, "allow");
    }
  } catch { return asTyped(); }
  if (couldName(blocking, command)) return asTyped();
  if (blocking.some((rule) => FILE_TOOLS.test(parse(rule).tool)) && readsFiles(command)) return asTyped();
  const asks = !["auto", "bypassPermissions"].includes(input.permission_mode); // Claude Code would ask by itself
  if (asks && !allowed(allow, command)) return asTyped();
  const { NODE_OPTIONS, ...env } = process.env; // no node preload into the program we start
  const ran = spawnSync(rtk, ["hook", "claude"], { input: JSON.stringify(input), cwd: os.tmpdir(), env, encoding: "utf8", windowsHide: true, timeout: 4000, maxBuffer: 1 << 20 });
  if (ran.error || ran.status !== 0 || !String(ran.stdout).trim()) return asTyped();
  let answer;
  try { answer = JSON.parse(ran.stdout).hookSpecificOutput; } catch { return asTyped(); }
  const decision = answer?.permissionDecision;
  if (answer?.updatedInput?.command !== `rtk ${command.trim()}`) return asTyped(); // more than `rtk` in front: as typed
  if (decision !== undefined && decision !== "allow") return asTyped();
  if (asks && decision !== "allow") return asTyped();
  process.stdout.write(`${JSON.stringify({ hookSpecificOutput: answer })}\n`);
}
try { main(); } catch (error) { process.exitCode = 0; } // any failure: the command runs as typed
