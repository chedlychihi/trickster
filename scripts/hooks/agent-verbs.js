// #1113 (docs/specs/story-agent-guard.md): what fact-guard refuses a subagent: the commands that end a story (R1, R4) and a
// write into trickster's own folders (R2, R3; own-folders.js, #1184). What else the line runs is judged too
// (#1200, shell-runs.js). Limits: a script file, a name built at run time, `npx -c`, another package runner (the sloppy-agent limit).
const { commandHit, fileHit, why, resolved, movesFolder, unfinished } = require("./own-folders");
const { LAUNCHER, clock, tick } = require("./git-flags-parse");
const { bodiesOf, cleaned, behindWrapper, partsBefore } = require("./shell-runs");
const { readings } = require("./behind-rtk");

const UNREAD = "an rtk call in this line could not be read to its end (too many rtk in a row). Read behind rtk; if this is only text, run it without rtk";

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

/** The words after the trickster launcher, or null when the part does not begin with it */
function tricksterArgs(words) {
  const [first, ...rest] = behindWrapper(words);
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
  if (["done", "drop", "delete", "merge", "release-import", "put", "end", "accept"].includes(sub)) return true;
  if (sub === "step") return id === "move" || id === "drop";
  if (sub === "points") return [id, choice, ...more].includes("--apply"); // an answer ticks or drops a line (#689)
  if (sub === "resolve") return Boolean(id) && !/^#?(?:[a-z]+-)?\d+\.\d+$/i.test(id); // a step passes
  if (sub === "main") return id === "merge" || id === "retire";
  if (sub === "sweep") return id === "apply";
  return sub === "triage" && (choice === "decline" || choice === "duplicate");
}

/** The parts of the command and of every other text it runs: its cleaned line, the rtk readings and the bodies, a body
 *  after the folder moves of the text before its command (spec value 3); null: an rtk is left unread */
function texts(command, powershell, split) {
  const all = new Map(), before = partsBefore(split, movesFolder);
  let unclear = false, size = 0;
  const behind = (text) => {
    const found = readings(text, { powershell });
    unclear ||= found.unclear;
    return [text, ...found.lines];
  };
  for (const line of [...new Set([command, cleaned(command, powershell)])].flatMap(behind)) {
    all.set(line, split(line));
    for (const { text, levels } of bodiesOf(line, powershell)) {
      const moves = before(levels), key = moves.map((words) => words.join(" ")).join("\n");
      for (const one of behind(text)) {
        tick();
        if ((size += one.length) > 2e6) throw new Error("too many bodies"); // nested ones repeat their text
        all.set(`${key}\n${one}`, [...moves, ...split(one)]);
      }
    }
  }
  return unclear ? null : [...all.values()];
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
  clock.start = performance.now(); // the reading's own time budget (git-flags-parse.js)
  let lists, hit;
  try { // nothing thrown in here may reach fact-guard's unfinished(): it lets by what does not name the state folder
    lists = texts(String(command || ""), tool === "PowerShell", split);
    if (!lists) return UNREAD;
    if (lists.some((list) => list.some((words) => { const args = tricksterArgs(words); return args && endsStory(args); }))) return "ending a story or restoring the list is the main conversation's: report it in your hand-off";
    hit = commandHit(lists, { root, cwd, tool, split, also: (word) => /(?:^|[\\/])(?:runs\.jsonl|checks\.json)$/i.test(word) });
  } catch (error) {
    if (error.code === "ETIMEDOUT") throw error; // a git that hung keeps its own rule (unfinished, #991)
    return unfinished(String(command || ""), root, error) || "the command is too complex to check: run each command as its own call";
  }
  if (!hit) return null;
  return hit.own ? why(hit.target) : "the runs log and the saved checks are the check's own: a subagent never writes runs.jsonl or checks.json; run `trickster check` to record a result";
}

module.exports = { commandRefusal, fileRefusal, resolved };
