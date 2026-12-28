// #1317 (docs/specs/allow-questions.md): the gate behind a question. A change runs alone and its question carries
// trickster's own sentence (lib/asks.js) as `description`; reading never asks; a night run or Away holds a change. It
// answers `ask` or refuses, never `allow`, and never changes `command`. If it throws, today's question stays.
// Tests: test/unit/ask-gate.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { program, clock, mainOnly, LAUNCHER } =require("./git-flags-parse");
const { scan, cleaned, behindWrapper } = require("./shell-runs");

const TOKEN = /(?:[^\s'"]+|'[^']*'?|"(?:\\.|[^"\\])*"?)+/g;
const bare = (word) => word.replace(/'([^']*)'?|"((?:\\.|[^"\\])*)"?/g, (all, single, double) => single ?? double);
const SHELLS = /^(?:bash|sh|zsh|dash|pwsh|powershell|cmd|eval|iex|invoke-expression)(?:\.cmd)?$/;
const CD = new Set(["cd", "chdir", "sl", "set-location", "pushd", "push-location"]);
const WAY_OUT = new Set(["switch nightRun off", "switch nightRun --clear", "work --away off"]);

/** The trickster call a command's words make ({ args, typed: as written from the program on, direct }), or null */
function callOf(words) {
  const plain = words.map(bare);
  while (/^[({&]+$|^[({]/.test(plain[0] || "")) { // `(x`, `{ x`, `& x`
    plain[0] = plain[0].replace(/^[({&]+/, "");
    if (!plain[0]) { plain.shift(); words = words.slice(1); }
  }
  const rest = behindWrapper(plain);
  let at = words.length - rest.length, direct = at === 0;
  if (program(rest[0]) === "rtk") { // rtk runs the rest of its line
    const next = plain.findIndex((word, i) => i > at && (LAUNCHER.test(program(word)) || program(word) === "node"));
    if (next < 0) return null;
    at = next; direct = false;
  }
  const from = at;
  if (program(plain[at]) === "node") at += 1;
  if (!LAUNCHER.test(program(plain[at]))) return null;
  const args = plain.slice(at + 1), end = args.findIndex((word) => /^\d*[<>]|^&>|[)}]$/.test(word));
  const kept = end < 0 ? args : args.slice(0, end);
  return { args: kept, node: program(plain[from]) === "node", typed: words.slice(from, at + 1 + kept.length).join(" "), direct };
}

/** Every trickster call a line runs, its shell strings and the heredocs a shell reads too; { calls, count, folder } */
function read(line, powershell, depth = 0, found = { calls: [], count: 0, folder: null }) {
  const out = { levels: [], bodies: [], found: [] };
  scan(cleaned(line, powershell), 0, null, powershell, out);
  for (const command of out.levels.flat()) {
    found.count += 1;
    const words = command.text.match(TOKEN) || [];
    const plain = behindWrapper(words.map(bare));
    const name = program(plain[0]);
    if (CD.has(name) && !found.calls.length) found.folder = words.at(-1);
    const call = callOf(words);
    if (call) found.calls.push({ ...call, direct: call.direct && !depth });
    if (depth > 3 || !SHELLS.test(name)) continue;
    const flag = plain.findIndex((word) => /^(?:-[a-z]*c|-command|\/[ck])$/i.test(word));
    const inner = /^(?:eval|iex|invoke-expression)$/.test(name) ? plain.slice(1).join(" ") : flag > 0 ? plain.slice(flag + 1).join(" ") : "";
    for (const text of [inner, command.body]) if (text) read(text, /^(?:pwsh|powershell|iex|invoke-expression)/.test(name) || (name === "eval" && powershell), depth + 1, found);
  }
  return found;
}

/** Is the whole line this one call: no second command, pipe, redirection, substitution or bracket outside quotes */
const alone = (line, found, powershell) => found.count === 1 && found.calls[0].direct
  && !/[;&|<>(){}`$\r\n]/.test(line.trim().replace(powershell ? /^&/ : "", "").replace(/'[^']*'|"[^"]*"/g, ""));

/** Does the checkout's own settings ask before this verb in this shell (`setup --ship ask`)? Unreadable: no */
function shipAsks(root, tool, verb) {
  const rules = require("../install/ship-ask").RULES.filter((rule) => rule.startsWith(`${tool}(`) && new RegExp(` ${verb}[:*]`).test(rule));
  return !!root && ["settings.json", "settings.local.json"].some((file) => {
    try {
      const { ask } = JSON.parse(fs.readFileSync(path.join(root, ".claude", file), "utf8").replace(/^\uFEFF/, "")).permissions;
      return ask.some((rule) => rules.includes(rule));
    } catch { return false; }
  });
}

/** "change", "read" (an asking command that only reads), "help", "all" (approve --all) or null (never asks) */
function kindOf({ args: [verb, ...args], node }, { root, tool }) {
  if (verb === "settings") return node && args[0] !== "--ready" ? "read" : null; // the node form matches the `set*` rule
  if (!require("../lib/asks").VERBS.includes(verb) || (verb === "audit" && !args.includes("--stories"))) return null;
  if ((verb === "ship" || verb === "merge") && !shipAsks(root, tool, verb)) return null;
  if (args.includes("--help") || args.includes("-h")) return "help";
  if (verb === "ship" && args[0] === "--queue") return null; // prints the queue only
  if (verb === "switch" && args.length < 2) return "read";
  if (verb === "work" && !args.length) return "read";
  if (verb === "profile" && (!args.length || (args.length === 2 && args[0] === "--story"))) return "read";
  if (verb === "setup" && args[0] === "--detect") return "read";
  return verb === "approve" && args.includes("--all") ? "all" : "change";
}

/** Is this a line the chat hook would apply (#1417)? Unreadable: no */
function typed1417(root, args) {
  try {
    const Typed = require("../settings/typed");
    return !(args[0] === "set" && Typed.silent(args[1] || "")) && Typed.judge(root, args) === "pass";
  } catch { return false; }
}

/** In a night run or Away: { text: the refusal, night }; else null */
function held(root) {
  if (!root) return null;
  const WM = require("../lib/workflow-mode"), C = require("../lib/config");
  const night = require("../lib/switches").nightOn(root);
  const word = night ? "night run off"
    : WM.currentMode(root, C.loadConfig(root) || C.withDefaults({})) === "Away" ? "back" : null;
  return word && { night, text: `Not run: put it in the morning report and go on with other work; do not try again. If the user is here, they type "${word}", then ask again.` };
}

const refuse = (text) => ({ code: 2, message: `${text}\n` });

/** The gate: a refusal, { ask: the hook's answer fields } or nothing */
function gate(input) {
  const tool = input?.tool_name, line = input?.tool_input?.command;
  if ((tool !== "Bash" && tool !== "PowerShell") || typeof line !== "string" || !/trickster/i.test(line)) return;
  clock.start = performance.now(); // the shared reader's time budget is this gate's own
  const found = read(line, tool === "PowerShell");
  if (!found.calls.length) return;
  const cwd = input.cwd || process.cwd();
  const root = require("../../hooks/pinned").gitPaths(cwd)?.top || null;
  for (const call of found.calls) {
    const kind = kindOf(call, { root, tool }), [verb] = call.args;
    if (!kind || (input.agent_id && mainOnly(call.args))) continue; // a subagent's setup is git-flags' to refuse, in its own words
    if (kind === "read") return refuse(`Reading never asks: run trickster ${verb === "settings" ? "settings" : verb === "setup" ? "show --detect" : "show"}`);
    if (kind === "help") return refuse("Reading never asks: run trickster --help");
    if (kind === "all") return refuse("Approve one command at a time: trickster approve <lane>");
    const powershell = tool === "PowerShell", typed = powershell && /^['"]/.test(call.typed) ? `& ${call.typed}` : call.typed; // a quoted program needs its & there
    if (!alone(line, found, powershell)) return refuse(found.folder ? `Go to ${found.folder} first, as its own command. Then run alone: ${typed}` : `Run it alone: ${typed}`);
    const wait = !WAY_OUT.has(call.args.join(" ")) && held(root);
    if (wait) return refuse(wait.night && typed1417(root, call.args) ? `${wait.text}\nA setting: the user sends that line alone in chat.` : wait.text);
    let description;
    try { description = require("../lib/asks").sentence(verb, call.args.slice(1), { root, cwd }); } catch (error) {
      if (error.refuse) return refuse(error.message);
      throw error;
    }
    if (description) return { ask: { permissionDecision: "ask", updatedInput: { ...input.tool_input, description } } };
  }
}

module.exports = { gate };
