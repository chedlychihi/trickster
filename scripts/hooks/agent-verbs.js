// #1113 (docs/specs/story-agent-guard.md): the two lists fact-guard refuses a subagent: the commands that end a story
// (R1, R4) and trickster's own story files (R2, R3). Limits: a script file, a name built at run time, a launcher behind
// another program (the sloppy-agent limit).
const fs = require("node:fs");
const path = require("node:path");
const { loadConfig } = require("../lib/config");
const { stateDir } = require("../lib/main-checkout");

const STATE_FILE = "(?:stories\\.json|facts\\.jsonl|view\\.json|sync\\.json|check-snapshot\\.json|hook-calls\\.jsonl|runs\\.jsonl|checks\\.json|(?:backups/)?archive\\.jsonl|backups/list/manifest\\.jsonl|(?:cards|pkg)(?:/.*)?)";
const WRITER = /^(?:tee|tee-object|cp|mv|copy|move|ren|rename|rm|rmdir|rd|del|ri|truncate|dd|install|ln|set-content|add-content|out-file|copy-item|move-item|rename-item|remove-item|clear-content|new-item|sc|ac|ni|mi|cpi|xcopy|robocopy)$/i;
const LAUNCHER = /^trickster(?:\.(?:cmd|exe))?$/i;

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
    if (char === escape && quote !== "'" && (next === '"' || (!quote && next === "'"))) { word = (word ?? "") + next; at++; }
    else if (quote) { if (char === quote) quote = null; else word += char; }
    else if (char === '"' || char === "'") { quote = char; word ??= ""; }
    else if (char === "#" && word === null) { while (at + 1 < text.length && text[at + 1] !== "\n") at++; }
    else if (/[;&|\r\n(){}]/.test(char)) { end(); all.push([]); }
    else if (char === ">") { end(); if (all.at(-1).at(-1) !== ">") all.at(-1).push(">"); }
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
  if (sub === "resolve") return Boolean(id) && !/^#?\d+\.\d+$/.test(id); // a step passes
  if (sub === "main") return id === "merge" || id === "retire";
  if (sub === "sweep") return id === "apply";
  return sub === "triage" && (choice === "decline" || choice === "duplicate");
}

/** The path with `..` and 8.3 names resolved (the deepest existing folder through realpath, the rest appended) */
function resolved(file, cwd) {
  let head = path.resolve(cwd, file);
  const tail = [];
  while (!fs.existsSync(head) && path.dirname(head) !== head) { tail.unshift(path.basename(head)); head = path.dirname(head); }
  return path.join(fs.realpathSync.native(head), ...tail);
}

/** The project's state folder, or null (no trickster project, no git checkout): never throws */
function stateFolder(root) {
  try {
    const config = loadConfig(root);
    return config ? stateDir(root, { config }) : null;
  } catch { return null; }
}

/** The story file a path names inside the state folder, or null */
function storyFile(file, cwd, state) {
  try {
    // a PowerShell path typed with backslashes still names the file when the hook runs on a system where they are no separator
    const inside = path.relative(resolved(state, cwd), resolved(String(file).replace(/\\/g, "/"), cwd)).replace(/\\/g, "/");
    return new RegExp(`^${STATE_FILE}$`, "i").test(inside) ? inside : null;
  } catch { return null; }
}

/** R2: the refusal for a subagent's Write or Edit of this path, or null */
function fileRefusal(file, { root, cwd = root }) {
  const state = file && stateFolder(root);
  const name = state && storyFile(file, cwd, state);
  return name ? `${name} is trickster's own story file, written only by its commands: report what should change in your hand-off` : null;
}

/** R1, R3: the refusal for a command a subagent typed, or null */
function commandRefusal(command, { root, cwd = root, tool }) {
  const written = [];
  for (const words of parts(command, tool)) {
    const args = tricksterArgs(words);
    if (args && endsStory(args)) return "ending a story or restoring the list is the main conversation's: report it in your hand-off";
    written.push(...words.filter((one, at) => words[at - 1] === ">"));
    const [first, ...rest] = fromCommand(words);
    const name = baseName(first);
    if (WRITER.test(name) || (name === "sed" && rest.some((one) => /^(?:-[a-z]*i|--in-place)/i.test(one)))) written.push(...rest);
  }
  const state = written.length && stateFolder(root);
  if (!state) return null;
  // a relative path starting at the state folder's name counts too: the shell may have changed folder first
  const named = new RegExp(`^(?:\\./)?${path.basename(state).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}/${STATE_FILE}$`, "i");
  const hit = written.map((one) => one.replace(/^(?:of=|-\w+:)/i, "")).find((one) => named.test(one.replace(/\\/g, "/")) || storyFile(one, cwd, state));
  return hit ? `${hit} is trickster's own story file, written only by its commands: report what should change in your hand-off` : null;
}

module.exports = { commandRefusal, fileRefusal, resolved };
