#!/usr/bin/env node
// Hook PreToolUse (Bash / PowerShell): refuse the two shell mistakes agents kept making although the agent traps list
// them (in the first project, 781 of 2,724 builder commands were inline scripts, 96 of them failed; sleep in 62): a
// foreground `sleep N` / `Start-Sleep` (unless the call has run_in_background) and an inline script that breaks on
// quotes: a multi-line `node -e` / `-p`, or a heredoc / here-string fed to an interpreter (node, bash, sh).
// Python has its own hook (no-python.js). The command is read as words (quotes, heredoc bodies and here-strings kept
// apart), so text that only mentions these (a commit message, a grep, a heredoc into git or cat) passes.
// Exit 2 = command blocked, the reason on stderr is given to the agent; unreadable input passes.
const fs = require("node:fs");

const MESSAGES = {
  sleep: [
    "Blocked: a foreground sleep wastes the turn (agent trap `sleep`).",
    "Start the command with run_in_background and wait for its notice, or use Monitor with an until-loop (until <check>; do sleep 2; done).",
  ].join("\n"),
  inline: [
    "Blocked: a multi-line `node -e` or a heredoc script breaks on quotes and escaping (agent trap `inline script`).",
    "Write the script with the Write tool as a .js file and run it with node (a one-line `node -e \"…\"` is fine).",
  ].join("\n"),
};

const INTERPRETERS = new Set(["node", "nodejs", "bash", "sh", "zsh"]);
const PREFIXES = new Set(["do", "then", "else", "elif", "if", "while", "until", "!", "time"]);
const EVAL_FLAGS = new Set(["-e", "--eval", "-p", "--print", "-pe"]);

/**
 * The simple commands of a shell text: { words: [{ text, multiline }], heredoc, afterPipe }. Quoted text stays one word
 * (multiline when it holds a line break); heredoc bodies and PowerShell here-strings are skipped and mark their command.
 */
function parse(text, { redirects = false } = {}) {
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
      while (j < s.length && s[j] !== "\"") j += s[j] === "\\" || (redirects && s[j] === "`") ? 2 : 1;
      const quoted = s.slice(i + 1, j);
      const inner = redirects ? quoted.replace(/(?:\\|`)(["\\$`])/g, "$1") : quoted;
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
    } else if (c === "\\" && s[i + 1]) { add(c + s[i + 1]); i += 2; }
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

/**
 * The trap a shell text falls in, { trap: "sleep" | "inline", message }, or null. options.background: the call runs in
 * the background (a sleep in a waiting loop is what run_in_background is for)
 */
function trapFor(command, { background = false } = {}) {
  let previous = null;
  for (const item of parse(command)) {
    const { name, args } = head(item);
    const positional = args.filter((arg) => !arg.text.startsWith("-"));
    if (!background && (name === "sleep" || name === "start-sleep")) return { trap: "sleep", message: MESSAGES.sleep };
    if (INTERPRETERS.has(name)) {
      const evalAt = args.findIndex((arg) => EVAL_FLAGS.has(arg.text));
      const multilineEval = evalAt >= 0 && Boolean(args[evalAt + 1]?.multiline);
      const fromStdin = !positional.length && (item.heredoc || (item.afterPipe && previous?.heredoc));
      if (multilineEval || fromStdin) return { trap: "inline", message: MESSAGES.inline };
    }
    previous = item;
  }
  return null;
}

function main() {
  let input;
  try {
    input = JSON.parse(fs.readFileSync(0, "utf8") || "{}");
  } catch {
    return 0;
  }
  const trap = trapFor(input.tool_input?.command, { background: input.tool_input?.run_in_background === true });
  if (!trap) return 0;
  process.stderr.write(trap.message);
  return 2;
}

if (require.main === module) process.exitCode = main();
module.exports = { trapFor, parse };
