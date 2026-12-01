// Command splitting and word reading for hook git-flags (#388): the wrappers, runners and prefixes before a command's
// name, the raw calls of a command line and the raw-text refusals. A PowerShell command escapes with the backtick.

const PREFIXES = new Set(["do", "then", "else", "elif", "if", "while", "until", "!", "time"]);
// #388: the wrappers Claude Code strips before matching a rule: name -> its options that take a separate value
const WRAPPERS = new Map(Object.entries({ time: "-f -o --format --output", nohup: "", timeout: "-s -k --signal --kill-after",
  nice: "-n --adjustment", env: "-u --unset -C --chdir", stdbuf: "-i -o -e --input --output --error", command: "",
  xargs: "-a -d -E -I -L -n -P -s --arg-file --delimiter --max-args --max-lines --max-procs --max-chars",
}).map(([name, values]) => [name, new Set(values.split(" ").filter(Boolean))]));
/** The words from the wrapped command on: wrappers, their options, timeout's duration and env's VAR=val words stripped
 *  in a loop; input without a leading wrapper is returned unchanged */
function unwrap(words) {
  let at = 0;
  for (let values; (values = WRAPPERS.get(String(words[at]).toLowerCase()));) {
    const name = words[at++].toLowerCase();
    while (/^-./.test(words[at] || "")) {
      const flag = words[at++];
      if (flag === "--") break;
      if (values.has(flag)) at += 1;
    }
    if (name === "timeout" && /^[\d.]/.test(words[at] || "")) at += 1;
    if (name === "env") while (/^[A-Za-z_]\w*=/.test(words[at] || "")) at += 1;
  }
  return words.slice(at);
}
// Runners whose next word is the command (#375): name -> its options that take a value, POSIX ones case-sensitive as
// written, PowerShell ones lower case; a PowerShell script block's braces are dropped, so its -ScriptBlock / -Process
// is a plain option
const SCRIPT_BLOCK = "-computername -session -argumentlist -credential -name -initializationscript -begin -end";
const POWERSHELL = new Set(["invoke-command", "icm", "start-job", "foreach-object", "%"]);
const RUNNERS = new Map(Object.entries({ exec: "-a", ".": "",
  sudo: "-u -g -C -D -h -p -r -t -U --user --group --chdir --host --prompt --role --type --other-user",
  "invoke-command": SCRIPT_BLOCK, icm: SCRIPT_BLOCK, "start-job": SCRIPT_BLOCK, "foreach-object": SCRIPT_BLOCK, "%": SCRIPT_BLOCK,
}).map(([name, values]) => [name, new Set(values.split(" ").filter(Boolean))]));
const GLOBAL_VALUES = new Set(["-C", "-c", "--git-dir", "--work-tree", "--namespace", "--config-env", "--super-prefix"]);
const program = (text) => String(text || "").split(/[\\/]/).pop().toLowerCase().replace(/\.exe$/, "");
// #383: the allowed git reads must not write files: --output writes at any path, for every subcommand
const OUTPUT = "--output";
// #383 fix round 1: a second pass sees the words as the program gets them: backticks dropped, bash $'…', (…), @(…);
// #388: PowerShell keeps a backtick-escaped quote (the parse reads it as escaped) and a doubled backtick ends no string
const plain = (command, powershell = false) => String(command || "")
  .replace(/`([^"']?)/g, (all, next) => (next === "`" ? "" : next || (powershell ? all : "")))
  .replace(/\$'/g, "'").replace(/@?\(|\)/g, " ");
// #383: a subagent (hook input with agent_id) never runs trickster setup: it would widen its own allow list
const SETUP = "trickster setup";

// #383 fix round 2: allow lists on the raw text, since each unquoting step strips only one way of writing a word
const PACKAGE_RUNNERS = new Set(["node", "npx", "npm", "pnpm", "yarn", "bunx"]);
const ESCAPE = /[\\$`{(@^]|--%/;
/** The raw calls of a command: split at ; & | and line breaks outside quotes, so a here-string stays whole; the escape
 *  is the backtick in PowerShell ('' in single quotes closes and reopens), the backslash in Bash */
function rawCalls(text, powershell = false) {
  const escape = powershell ? "`" : "\\";
  const calls = [];
  let quote = null;
  let start = 0;
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (quote) { if (c === quote) quote = null; else if (c === escape && quote === "\"") i += 1; }
    else if (c === "'" || c === "\"") quote = c;
    else if (c === escape) i += 1;
    else if (";&|\n".includes(c)) { calls.push(text.slice(start, i)); start = i + 1; }
  }
  return [...calls, text.slice(start)];
}
/** A git call (not commit or merge: their message is data) with an escape or expansion whose letters spell --output;
 * for a subagent, a trickster call whose subcommand as written is not a plain word, is setup, or holds --% */
function rawRefusal(command, agent, powershell = false) {
  for (const call of rawCalls(String(command || ""), powershell)) {
    const words = call.trim().replace(/^[({!]+/, "").split(/\s+/);
    let at = 0;
    for (let last = -1; last !== at;) {
      last = at;
      at = words.length - unwrap(words.slice(at)).length;
      while (at < words.length && (PREFIXES.has(words[at]) || /^(?:\$env:)?[A-Za-z_]\w*=/.test(words[at]))) at += 1;
    }
    const name = program(String(words[at] || "").replace(/["']/g, ""));
    const rest = words.slice(at + 1);
    if (name === "git") {
      let sub = 0;
      while (sub < rest.length && rest[sub].startsWith("-")) sub += GLOBAL_VALUES.has(rest[sub]) ? 2 : 1;
      const text = rest.join(" ");
      if (!["commit", "merge"].includes(rest[sub]) && ESCAPE.test(text) && /output(?!-indicator)/i.test(text.replace(/[^A-Za-z0-9=-]/g, ""))) return OUTPUT;
    }
    const script = PACKAGE_RUNNERS.has(name) ? rest.findIndex((word) => /trickster/i.test(word)) : -1;
    if (!agent || !(/^trickster(?:\.cmd|\.ps1|\.bat)?$/.test(name) || script >= 0)) continue;
    const [word] = rest.slice(script + 1).filter((one) => one !== "--");
    if (call.includes("--%") || (word !== undefined && (!/^[a-z][a-z-]*$/.test(word) || word === "setup"))) return SETUP;
  }
  return null;
}

module.exports = { PREFIXES, POWERSHELL, RUNNERS, GLOBAL_VALUES, OUTPUT, SETUP, program, plain, rawRefusal, unwrap };
