// #1113 (docs/specs/story-agent-guard.md): what fact-guard refuses a subagent: the commands that end a story (R1, R4) and a
// write into trickster's own folders (R2, R3; own-folders.js, #1184). Limits: a script file, a name built at run time, a launcher behind
// another program (the sloppy-agent limit).
const { commandHit, fileHit, why, resolved } = require("./own-folders");
const { LAUNCHER } = require("./git-flags-parse");

/** The command split outside quotes into parts, each a list of unquoted words; `>` is its own word. Heredoc bodies are text */
function parts(command, tool) {
  const text = String(command || "").replace(/\\\r?\n|`\r?\n/g, " ")
    .replace(/@(["'])\r?\n[\s\S]*?\r?\n\1@/g, "''")
    .replace(/((?<!<)<<-?[ \t]*(["']?)([A-Za-z_]\w*)\2[^\n]*)\n(?:[\s\S]*?\n)??[ \t]*\3(?![\w-])/g, "$1\n");
  const escape = tool === "PowerShell" ? "`" : "\\";
  const all = [[]];
  let word = null, quote = null;
  const end = () => { if (word !== null) all.at(-1).push(word); word = null; };
  for (let at = 0; at < text.length; at++) {
    const char = text[at], next = text[at + 1];
    // `{}`, `\(` and `\;` are words of the command (find), never the end of it
    if (!quote && (char === "{" && next === "}" || char === escape && "(){};".includes(next))) { word = (word ?? "") + char + next; at++; continue; }
    // a doubled escape is one character: the quote after it is a real quote
    if (char === escape && next === escape && quote !== "'") { word = (word ?? "") + char + next; at++; }
    else if (char === escape && quote !== "'" && (next === '"' || (!quote && next === "'"))) { word = (word ?? "") + next; at++; }
    else if (quote) { if (char === quote) quote = null; else word += char; }
    else if (char === '"' || char === "'") { quote = char; word ??= ""; }
    else if (char === "#" && word === null) { while (at + 1 < text.length && text[at + 1] !== "\n") at++; }
    else if (/[;&|\r\n(){}]/.test(char)) { end(); all.push([]); }
    else if (char === ">") {
      // a stream's number (PowerShell: `*` too) goes with its redirect, it is no argument
      if ((tool === "PowerShell" ? /^(?:\d|\*)$/ : /^\d+$/).test(word ?? "") && /[\d*]/.test(text[at - 1])) word = null;
      end(); if (all.at(-1).at(-1) !== ">") all.at(-1).push(">");
    }
    else if (/\s/.test(char)) end();
    else word = (word ?? "") + char;
  }
  end();
  return all;
}

const baseName = (word) => String(word || "").split(/[\\/]/).pop();
const fromCommand = (words) => words.slice(words.findIndex((one) => !/^[A-Za-z_]\w*=/.test(one)) >>> 0);

/** The words after the trickster launcher, or null when the part does not begin with it */
function tricksterArgs(words) {
  const [first, ...rest] = fromCommand(words);
  if (LAUNCHER.test(baseName(first))) return rest;
  if (!/^node(?:\.exe)?$/i.test(baseName(first))) return null;
  const script = rest.findIndex((one) => !one.startsWith("-"));
  return script >= 0 && /trickster/i.test(rest[script]) ? rest.slice(script + 1) : null;
}

/** Does this command line end a story? */
function endsStory([verb, sub, id, choice, ...more]) {
  if (verb === "import") return true;
  if (verb === "doctor") return [sub, id, choice, ...more].some((one) => /^--restore(?:=|$)/.test(one || ""));
  if (verb !== "story") return false;
  if (["done", "drop", "delete", "merge", "release-import"].includes(sub)) return true;
  if (sub === "resolve") return Boolean(id) && !/^#?(?:[a-z]+-)?\d+\.\d+$/i.test(id); // a step passes
  if (sub === "main") return id === "merge" || id === "retire";
  if (sub === "sweep") return id === "apply";
  return sub === "triage" && (choice === "decline" || choice === "duplicate");
}

/** R2: the refusal for a subagent's Write or Edit of this path, or null */
function fileRefusal(file, { root, cwd = root }) {
  const hit = file && fileHit(file, { root, cwd });
  return hit ? why(hit) : null;
}

/** R1, R3: the refusal for a command a subagent typed, or null */
function commandRefusal(command, { root, cwd = root, tool }) {
  // `>|` is a redirect too: its `|` is no pipe
  const split = (text, shell = tool) => parts(String(text || "").replace(/>\|/g, ">"), shell);
  const list = split(command);
  if (list.some((words) => { const args = tricksterArgs(words); return args && endsStory(args); })) return "ending a story or restoring the list is the main conversation's: report it in your hand-off";
  const hit = commandHit(list, { root, cwd, tool, split, also: (word) => /(?:^|[\\/])(?:runs\.jsonl|checks\.json)$/i.test(word) });
  if (!hit) return null;
  return hit.own ? why(hit.target) : "the runs log and the saved checks are the check's own: a subagent never writes runs.jsonl or checks.json; run `trickster check` to record a result";
}

module.exports = { commandRefusal, fileRefusal, resolved };
