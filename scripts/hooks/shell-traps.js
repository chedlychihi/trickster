#!/usr/bin/env node
// Hook PreToolUse (Bash / PowerShell): refuse the two shell mistakes agents kept making although the agent traps list
// them (in the first project, 781 of 2,724 builder commands were inline scripts, 96 of them failed; sleep in 62): a
// foreground `sleep N` / `Start-Sleep` (unless the call has run_in_background) and an inline script that breaks on
// quotes: a multi-line `node -e` / `-p`, or a heredoc / here-string fed to an interpreter (node, bash, sh).
// Python has its own hook (no-python.js). The command is read as words (quotes, heredoc bodies and here-strings kept
// apart), so text that only mentions these (a commit message, a grep, a heredoc into git or cat) passes.
// Exit 2 = command blocked, the reason on stderr is given to the agent; unreadable input passes.
// Story #295: a command auto mode sends to the user as a permission prompt (git reset --hard origin/<b>, a scratch merge,
// a CPU affinity set by hand) is not blocked: its prompt-free alternative is printed as PreToolUse context, exit 0.
const fs = require("node:fs");

const MESSAGES = {
  "runner-env": "Blocked by shell-traps: do not set GITHUB_ACTIONS by hand; only the GitHub runner supplies its CI markers. Use the clone's lane approvals locally.",
  sleep: [
    "Blocked: a foreground sleep wastes the turn (agent trap `sleep`).",
    "Start the command with run_in_background and wait for its notice, or use Monitor with an until-loop (until <check>; do sleep 2; done).",
  ].join("\n"),
  inline: [
    "Blocked: a multi-line `node -e` or a heredoc script breaks on quotes and escaping (agent trap `inline script`).",
    "Write the script with the Write tool as a .js file and run it with node (a one-line `node -e \"…\"` is fine).",
  ].join("\n"),
  "reset-hard": [
    "This command prompts the user in auto mode (agent trap `reset-hard`): `git reset --hard origin/<b>` throws away local work.",
    "Bring the branch up to date with `git merge origin/<b>` instead.",
  ].join("\n"),
  "scratch-merge": [
    "This command prompts the user in auto mode (agent trap `scratch-merge`): a scratch merge (`git merge --no-commit`) to review a branch.",
    "Review on the PR branch itself, in its own worktree, instead.",
  ].join("\n"),
  "cpu-affinity": [
    "This command prompts the user in auto mode (agent trap `cpu-affinity`): a CPU affinity set by hand.",
    "Use the CPU-cap starter; it is not there yet, so say so in your report instead of setting the affinity yourself.",
  ].join("\n"),
};

const INTERPRETERS = new Set(["node", "nodejs", "bash", "sh", "zsh"]);
const PREFIXES = new Set(["do", "then", "else", "elif", "if", "while", "until", "!", "time"]);
const EVAL_FLAGS = new Set(["-e", "--eval", "-p", "--print", "-pe"]);

/**
 * The simple commands of a shell text: { words: [{ text, multiline }], heredoc, afterPipe }. Quoted text stays one word
 * (multiline when it holds a line break); heredoc bodies and PowerShell here-strings are skipped and mark their command.
 * powershell (#388): the escape is the backtick, never the backslash; an escaped line break (a continuation) is nothing.
 */
function parse(text, { redirects = false, powershell = false } = {}) {
  const s = String(text || "");
  const commands = [];
  let words = [];
  let word = null;
  let heredoc = false;
  let afterPipe = false;
  let pending = [];
  const endWord = () => { if (word) words.push(word); word = null; };
  const endCommand = (sep) => {
    endWord();
    if (words.length || heredoc) commands.push({ words, heredoc, afterPipe });
    words = [];
    heredoc = false;
    afterPipe = sep === "|";
  };
  const add = (chars, multiline = false) => { word = word || { text: "", multiline: false }; word.text += chars; word.multiline = word.multiline || multiline; };
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    if (c === "\n") {
      endCommand("\n");
      i += 1;
      for (const delimiter of pending) {
        // the body: up to the line that is the delimiter alone
        const lines = s.slice(i).split("\n");
        let used = 0;
        for (const line of lines) { used += line.length + 1; if (line.trim() === delimiter) break; }
        i += used;
      }
      pending = [];
    } else if (c === " " || c === "\t" || c === "\r") { endWord(); i += 1; }
    // Keep a PowerShell static call with its first argument, so setters can distinguish a target from data.
    else if (c === "(" && /^\[[\w.]+\]::\w+$/.test(word?.text || "")) { add(c); i += 1; }
    else if (c === ";" || c === "&" || c === "|" || c === "(" || c === ")") { endCommand(c); i += 1; }
    else if (redirects && c === ">") {
      // Opt-in operator tokens distinguish a real redirect (even >file) from quoted message text.
      if (/^(?:\d+|\*)$/.test(word?.text || "")) word = null;
      endWord();
      const operator = s[i + 1] === ">" ? ">>" : ">";
      words.push({ text: operator, redirect: true });
      i += operator.length;
    }
    else if (c === "'") {
      const end = s.indexOf("'", i + 1);
      const stop = end < 0 ? s.length : end;
      add(s.slice(i + 1, stop), s.slice(i + 1, stop).includes("\n"));
      i = stop + 1;
    } else if (c === "\"") {
      let j = i + 1;
      while (j < s.length && s[j] !== "\"") j += (s[j] === "\\" && !powershell) || ((redirects || powershell) && s[j] === "`") ? 2 : 1;
      const quoted = s.slice(i + 1, j);
      // #391: Bash drops a backslash-newline inside double quotes too (a continuation)
      const inner = powershell ? quoted.replace(/`(["$`])/g, "$1")
        : redirects ? quoted.replace(/\\(\r?\n)|(?:\\|`)(["\\$`])/g, (all, line, char) => (line ? "" : char)) : quoted;
      add(inner, inner.includes("\n"));
      i = j + 1;
    } else if ((c === "@") && !word && (s[i + 1] === "'" || s[i + 1] === "\"") && /^[ \t]*\r?\n/.test(s.slice(i + 2))) {
      // a PowerShell here-string: up to the line that is its closing quote and @
      const close = new RegExp(`\\n[ \\t]*${s[i + 1]}@`);
      const found = close.exec(s.slice(i + 2));
      add("@here", true);
      heredoc = true;
      i = found ? i + 2 + found.index + found[0].length : s.length;
    } else if (c === "<" && s[i + 1] === "<" && s[i + 2] !== "<") {
      const match = /^<<-?[ \t]*(?:'([^']*)'|"([^"]*)"|([^\s;&|()<>]+))/.exec(s.slice(i));
      if (match) { pending.push(match[1] ?? match[2] ?? match[3]); heredoc = true; i += match[0].length; endWord(); }
      else { add(c); i += 1; }
    } else if (c === (powershell ? "`" : "\\") && s[i + 1]) {
      const continuation = /^\r?\n/.exec(s.slice(i + 1, i + 3));
      if (continuation) i += 1 + continuation[0].length;
      else { add(c + s[i + 1]); i += 2; }
    }
    else { add(c); i += 1; }
  }
  endCommand("\n");
  return commands;
}

/** The command's own words: leading keywords (do, then, if…) and VAR=value words dropped; name = its program without path or .exe */
function head(command) {
  const words = command.words.map((item) => item.text);
  let at = 0;
  while (at < words.length && (PREFIXES.has(words[at]) || /^[A-Za-z_]\w*=/.test(words[at]))) at += 1;
  const name = String(words[at] || "").split(/[\\/]/).pop().toLowerCase().replace(/\.exe$/, "");
  return { name, args: command.words.slice(at + 1) };
}

/** The prompting trap of one simple command (story #295), or null; `cmd /c start …` is read as its `start` */
function promptingTrap(item, name, args) {
  // the property is the command's own first word (a quoted mention is one word after echo); `=` in it or the next word
  const [first = "", second = ""] = item.words.map((word) => word.text);
  const property = /\.ProcessorAffinity(\s*=(?!=)|$)/i.exec(first);
  if (property && (property[1] || /^=(?!=)/.test(second))) return "cpu-affinity";
  if (name === "cmd") {
    const at = args.findIndex((arg) => /^\/[ck]$/i.test(arg.text));
    if (at >= 0) ({ name, args } = head({ words: args.slice(at + 1) }));
  }
  if (name === "start" && /^\/affinity$/i.test(args[0]?.text || "")) return "cpu-affinity";
  if (name !== "git") return null;
  let at = 0;
  while (args[at]?.text.startsWith("-")) at += /^-[Cc]$/.test(args[at].text) ? 2 : 1; // git's own flags (-C <dir>, -c <k=v>)
  const [sub, ...rest] = args.slice(at).map((arg) => arg.text);
  if (sub === "reset" && rest.includes("--hard") && rest.some((arg) => arg.startsWith("origin/"))) return "reset-hard";
  if (sub === "merge" && rest.includes("--no-commit")) return "scratch-merge";
  return null;
}

/** Assignments are commands; an echo, search, message or heredoc mentioning the marker is data. */
function setsRunner(item) {
  const { name, args } = head(item);
  const words = item.words.map((word) => word.text);
  let at = 0;
  while (PREFIXES.has(words[at])) at += 1;
  while (/^[A-Za-z_]\w*=/.test(words[at] || "")) {
    if (/^GITHUB_ACTIONS=/i.test(words[at++])) return true;
  }
  if (/^\$env:GITHUB_ACTIONS(?:=(?!=)|$)/i.test(words[at] || "") &&
      (words[at].includes("=") || /^=(?!=)/.test(words[at + 1] || ""))) return true;
  if (["set-item", "new-item", "set-content"].includes(name) &&
      args.some((arg) => /^env:[\\/]?GITHUB_ACTIONS$/i.test(arg.text))) return true;
  if (/^\[(?:System\.)?Environment\]::SetEnvironmentVariable\(\s*GITHUB_ACTIONS\s*,/i.test(words.slice(at).join(" "))) return true;
  if (name === "setx" && /^GITHUB_ACTIONS$/i.test(args.find((arg) => !arg.text.startsWith("/"))?.text || "")) return true;
  if (["export", "set", "declare", "typeset"].includes(name) && args.some((arg) => /^GITHUB_ACTIONS=/i.test(arg.text))) return true;
  if (name === "env") {
    let index = 0;
    for (; index < args.length; index += 1) {
      const text = args[index].text;
      if (["-u", "--unset", "-C", "--chdir"].includes(text)) { index += 1; continue; }
      if (text.startsWith("-")) continue;
      if (/^GITHUB_ACTIONS=/i.test(text)) return true;
      if (!/^[A-Za-z_]\w*=/.test(text)) break;
    }
    return setsRunner({ words: args.slice(index) });
  }
  const powershell = ["powershell", "pwsh"].includes(name);
  if (["cmd", "bash", "sh", "eval"].includes(name) || powershell) {
    const at = name === "eval" ? -1 : args.findIndex((arg) => (name === "cmd" ? /^\/[ck]$/i : powershell ? /^-(?:Command|c)$/i : /^-c$/).test(arg.text));
    if (name === "eval" || at >= 0) {
      const body = ["bash", "sh"].includes(name) ? args[at + 1]?.text : args.slice(at + 1).map((arg) => arg.text).join(" ");
      return parse(body, { powershell }).some(setsRunner);
    }
  }
  return false;
}

/**
 * The trap a shell text falls in, { trap: "sleep" | "inline" | a prompting trap, message, prompts? }, or null; a blocking
 * trap anywhere in the text wins over a prompting one. options.background: the call runs in the background (a sleep in
 * a waiting loop is what run_in_background is for)
 */
function trapFor(command, { background = false } = {}) {
  let previous = null;
  let prompting = null;
  for (const item of parse(command)) {
    if (setsRunner(item)) return { trap: "runner-env", message: MESSAGES["runner-env"] };
    const { name, args } = head(item);
    const positional = args.filter((arg) => !arg.text.startsWith("-"));
    if (!background && (name === "sleep" || name === "start-sleep")) return { trap: "sleep", message: MESSAGES.sleep };
    if (INTERPRETERS.has(name)) {
      const evalAt = args.findIndex((arg) => EVAL_FLAGS.has(arg.text));
      const multilineEval = evalAt >= 0 && Boolean(args[evalAt + 1]?.multiline);
      const fromStdin = !positional.length && (item.heredoc || (item.afterPipe && previous?.heredoc));
      if (multilineEval || fromStdin) return { trap: "inline", message: MESSAGES.inline };
    }
    prompting = prompting || promptingTrap(item, name, args);
    previous = item;
  }
  return prompting ? { trap: prompting, message: MESSAGES[prompting], prompts: true } : null;
}

/** The gate shell-gates runs: { code, message, context } for a parsed input; a prompting trap is code 0 with its context */
function gate(input) {
  let trap;
  try {
    trap = trapFor(input?.tool_input?.command, { background: input?.tool_input?.run_in_background === true });
  } catch {
    return { code: 0 }; // the hook keeps no state: a throw passes the command, silent
  }
  if (!trap) return { code: 0 };
  return trap.prompts ? { code: 0, context: trap.message } : { code: 2, message: trap.message };
}

function main() {
  let input;
  try {
    input = JSON.parse(fs.readFileSync(0, "utf8") || "{}");
  } catch {
    return 0;
  }
  const result = gate(input);
  if (result.context) process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", additionalContext: result.context } }));
  if (result.message) process.stderr.write(result.message);
  return result.code;
}

if (require.main === module) process.exitCode = main();
module.exports = { trapFor, parse, gate };
