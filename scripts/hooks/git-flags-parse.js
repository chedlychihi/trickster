// Command splitting and word reading for hook git-flags (#388 step 1, moved unchanged from git-flags.js): the runners
// and prefixes before a command's name, the raw calls of a command line and the raw-text refusals.

const PREFIXES = new Set(["do", "then", "else", "elif", "if", "while", "until", "!", "time"]);
// Runners whose next word is the command (#375): name -> its options that take a value, POSIX ones case-sensitive as
// written (xargs -i takes none, -I one), PowerShell ones lower case; timeout's duration follows them; a PowerShell script
// block's braces are dropped, so its -ScriptBlock / -Process is a plain option
const SCRIPT_BLOCK = "-computername -session -argumentlist -credential -name -initializationscript -begin -end";
const POWERSHELL = new Set(["invoke-command", "icm", "start-job", "foreach-object", "%"]);
const RUNNERS = new Map(Object.entries({ command: "", exec: "-a", nohup: "", nice: "-n --adjustment", ".": "",
  env: "-u --unset -C --chdir", sudo: "-u -g -C -D -h -p -r -t -U --user --group --chdir --host --prompt --role --type --other-user",
  xargs: "-a -d -E -I -L -n -P -s --arg-file --delimiter --max-args --max-lines --max-procs --max-chars", timeout: "-s -k --signal --kill-after",
  "invoke-command": SCRIPT_BLOCK, icm: SCRIPT_BLOCK, "start-job": SCRIPT_BLOCK, "foreach-object": SCRIPT_BLOCK, "%": SCRIPT_BLOCK,
}).map(([name, values]) => [name, new Set(values.split(" ").filter(Boolean))]));
const GLOBAL_VALUES = new Set(["-C", "-c", "--git-dir", "--work-tree", "--namespace", "--config-env", "--super-prefix"]);
const program = (text) => String(text || "").split(/[\\/]/).pop().toLowerCase().replace(/\.exe$/, "");
// #383: the allowed git reads must not write files: --output writes at any path, for every subcommand
const OUTPUT = "--output";
// #383 fix round 1: a second pass sees the words as the program gets them: PowerShell backticks, bash $'…', (…), @(…)
const plain = (command) => String(command || "").replace(/`/g, "").replace(/\$'/g, "'").replace(/@?\(|\)/g, " ");
// #383: a subagent (hook input with agent_id) never runs trickster setup: it would widen its own allow list
const SETUP = "trickster setup";

// #383 fix round 2: allow lists on the raw text, since each unquoting step strips only one way of writing a word
const PACKAGE_RUNNERS = new Set(["node", "npx", "npm", "pnpm", "yarn", "bunx"]);
const ESCAPE = /[\\$`{(@^]|--%/;
/** The raw calls of a command: split at ; & | and line breaks outside quotes, so a here-string stays whole */
function rawCalls(text) {
  const calls = [];
  let quote = null;
  let start = 0;
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (quote) { if (c === quote) quote = null; else if (c === "\\" && quote === "\"") i += 1; }
    else if (c === "'" || c === "\"") quote = c;
    else if (c === "\\") i += 1;
    else if (";&|\n".includes(c)) { calls.push(text.slice(start, i)); start = i + 1; }
  }
  return [...calls, text.slice(start)];
}
/** A git call (not commit or merge: their message is data) with an escape or expansion whose letters spell --output;
 * for a subagent, a trickster call whose subcommand as written is not a plain word, is setup, or holds --% */
function rawRefusal(command, agent) {
  for (const call of rawCalls(String(command || ""))) {
    const words = call.trim().replace(/^[({!]+/, "").split(/\s+/);
    let at = 0;
    while (at < words.length && (PREFIXES.has(words[at]) || /^(?:\$env:)?[A-Za-z_]\w*=/.test(words[at]))) at += 1;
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

module.exports = { PREFIXES, POWERSHELL, RUNNERS, GLOBAL_VALUES, OUTPUT, SETUP, program, plain, rawRefusal };
