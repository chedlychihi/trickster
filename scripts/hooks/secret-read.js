#!/usr/bin/env node
// #1274 (docs/specs/moving-project.md values 4 and 5, side file moving-project-env-gate.md): no command and no Read prints
// an env file or all environment values. A secret is stopped where it would be shown, not where it is stored.
// One rule for commands: a command that names an env file is refused unless every place that names it is a harmless use.
// Printing the whole environment is a short list of its own.
// Two entries: gate() for hook shell-gates (Bash / PowerShell), main() for the Read tool (hooks.json starts it for env files).
// Known limits (the side file): a file name in a variable, a script, a program printing its own environment, `grep -r`.
const fs = require("node:fs");
const { parse, commandOf } = require("./trust-guard");
const uses = require("./secret-words");

const { envFile, baseName, namesEnv, filesOf, otherNames, patterns, harmless, unwrap, allValues, listsEnv, hidden } = uses;
const { SEARCHES, PATTERN_FIRST, PRINTING, LISTINGS, PIPE_READERS, NAME_FILTERS, PS_NAME_FILTERS } = uses;

const BLOCKED = "Blocked: this can print the secrets in .env. Names only: cut -s -d= -f1 .env; is a key there: grep -q KEY .env. A folder search names its files, e.g. -Include *.js,*.md. Or read .env.example, or ask the user which names are set.";
const COMMAND = `${BLOCKED} If the line does not read .env, split it into two calls.\n`;
const READ = `${BLOCKED} To change an existing .env use the shell: >> or sed -i. A new one can be written with Write.\n`;

/** Judges stage `at`: sets seen.refused for a shown value, seen.named when an env file is named at all */
function judge(stages, at, powershell, depth, seen) {
  const stage = stages[at];
  const words = unwrap(stage.words);
  if (allValues(words) && !hidden(stages, at)) seen.refused = true;
  if (stage.redirects.some((one) => one.op.startsWith("<") && namesEnv(one.word))) seen.refused = seen.named = true;
  // a shell started behind another command (docker exec web sh -c "…")
  const shell = words.findIndex((one, index) => index > 0 && /^(?:ba|z)?sh$|^(?:cmd|powershell|pwsh)$/.test(baseName(one)));
  if (shell > 0 && /^(?:-\w*c|\/c|-command)$/i.test(words[shell + 1] || "")) walk(words[shell + 2] || "", powershell, depth + 1, seen);
  if (!words.length) return;
  // a command word that is itself an env file: what stood before it was a call, as in ReadAllText('.env')
  if (envFile(words[0])) seen.refused = seen.named = true;
  let { word, args = [], inner } = commandOf(/^env$/i.test(words[0]) ? words.slice(1).filter((one) => !/^-|=/.test(one)) : words);
  if (word === "eval") inner = args.join(" ");
  if (inner !== undefined) return walk(inner, powershell || /^(?:cmd|powershell|pwsh)$/.test(baseName(words[0])), depth + 1, seen);
  if (powershell && (LISTINGS.has(word) || word === "get-item" || word === "gi")) {
    const has = (flag) => args.some((arg) => flag.test(arg));
    if (has(/^env:[\\/]?\*?$/i) && !has(/^-name$/i) && !hidden(stages, at)) seen.refused = true;
    const later = stages.slice(at + 1).map((one) => commandOf(one.words).word);
    // names (-Name) and the listing's own text (Out-String) may be searched; a ForEach-Object may read what it gets
    const searched = has(/^-name$/i) || later.includes("out-string");
    const read = later.some((one) => PIPE_READERS.has(one) && !(searched && SEARCHES.has(one)))
      || (later.some((one) => one === "foreach-object" || one === "%") && seen.reader);
    if (LISTINGS.has(word) && listsEnv(args) && read) seen.refused = true;
  }
  const grep = word === "git" ? args.indexOf("grep") : -1;
  if (grep >= 0) [word, args] = ["grep", args.slice(grep + 1)];
  const files = PATTERN_FIRST.has(word) ? filesOf(word, args) : otherNames(word, args);
  if (!files.some((one) => namesEnv(one, powershell && PRINTING.has(word))) && !patterns(word, args).some((one) => namesEnv(one, true))) return;
  seen.named = true;
  if (word === "source" || word === ".") seen.sourced = true;
  const use = harmless(word, args);
  const filter = (next, index) => {
    const { word: follower } = commandOf(next.words);
    if (!powershell) return NAME_FILTERS.has(follower);
    const names = args.some((arg) => /^-name$/i.test(arg)) || stages.slice(at + 1, at + 1 + index).some((one) => commandOf(one.words).word === "out-string");
    return PS_NAME_FILTERS.has(follower) || (names && SEARCHES.has(follower));
  };
  if (!use || (use === "names" && !stages.slice(at + 1).every(filter))) seen.refused = true;
}

const QUOTED = /'[^']*'|"[^"]*"/.source;
/** `text` with `pattern` replaced outside quotes */
const outside = (text, pattern, replace) => text.replace(new RegExp(`(${QUOTED})|${pattern}`, "gi"), (all, quoted) => quoted ?? replace);
const SUBSHELL = /\$\(((?:'[^']*'|"[^"]*"|[^()'"])*)\)/g;

/** Judges this command line into `seen` */
function walk(command, powershell, depth, seen) {
  if (depth > 3) return;
  let text = command
    .replace(/(?:\\|`)\r?\n/g, " ")
    .replace(powershell ? /`["']/g : /\\["'()]/g, "_")
    // the text of a heredoc or a here-string is data
    .replace(/((?<!<)<<-?[ \t]*(["']?)([A-Za-z_]\w*)\2[^\n]*)\n(?:[\s\S]*?\n)??[ \t]*\3(?![\w-])/g, "$1\n")
    .replace(/@(["'])[ \t]*\r?\n[\s\S]*?\n\1@/g, "''")
    // ${DIR} is a name's part, {a,b} is a list of words
    .replace(/\$\{[^}]*\}/g, "_").replace(/\{([^{}\s]*,[^{}\s]*)\}/g, ",$1,");
  if (!powershell) text = text.replace(/`([^`]*)`/g, "$$($1)");
  // a comment, which may hold an apostrophe
  text = outside(text, /(?<![^\s;|&(])#[^\n]*/.source, "");
  // stderr redirects print nothing of their own; a digit before `>` is no word
  text = outside(text, /(?<![^\s;|&(])2>>?(?:&[0-9-]|[ \t]*(?:"[^"]*"|'[^']*'|[^\s;|&()<>]+))/.source, " ");
  text = outside(outside(text, /(?<![^\s;|&(])1>/.source, ">"), /&>/.source, ">");
  if (powershell) {
    // names of the environment; then assignments (judged by what stands after the `=`) and `foreach ($x in …)`
    text = outside(text, /\(\s*(?:gci|ls|dir|Get-ChildItem)\s+env:[\\/]?\*?\s*\)\.(?:Count|Name)/.source, "''");
    text = outside(outside(text, /\$[\w:]+[ \t]*\+?=(?!=)/.source, " "), /\$\w+[ \t]+in[ \t]+/.source, " ");
  }
  // $(…) is judged on its own; where it stood, one word: the env name it mentions, else a part of a name
  for (let before; before !== text;) {
    before = text;
    text = text.replace(SUBSHELL, (all, inner) => {
      const own = { named: false, refused: false, reader: seen.reader };
      walk(inner, powershell, depth + 1, own);
      seen.sourced = seen.sourced || own.sourced;
      seen.refused = seen.refused || own.refused;
      seen.named = seen.named || own.named;
      return own.named ? ".env" : "_";
    });
  }
  // every group opened, so a command inside ( ) { } is judged too
  for (const { stages } of parse(outside(text, /[(){}]/.source, "\n"))) stages.forEach((_, at) => judge(stages, at, powershell, depth, seen));
}

/** Does this command line print a secret? */
function leaks(command, powershell) {
  const seen = { named: false, refused: false, reader: /(?:^|[\s({|;])(?:get-content|gc|cat|type|select-string|sls)(?=$|[\s)}|;])/i.test(command) };
  walk(command, powershell, 0, seen);
  // a sourced env file is shown by a later echo of a variable or by printenv
  return seen.refused || Boolean(seen.sourced && /\.env[\s\S]*?(?:\b(?:echo|printf)\b[^;&|\n]*\$|\bprintenv\b)/.test(command));
}

/** The gate shell-gates runs: { code, message } for a parsed input */
function gate(input) {
  const command = input?.tool_input?.command;
  if (typeof command !== "string" || !leaks(command, /^powershell$/i.test(String(input.tool_name)))) return { code: 0 };
  return { code: 2, message: COMMAND, rule: "a command that can print an env file or all environment values is refused" };
}

/** The Read tool */
function main(raw) {
  let input;
  try { input = JSON.parse((raw ?? fs.readFileSync(0, "utf8")) || "{}"); } catch { return 0; }
  const file = input?.tool_input?.file_path;
  if (input?.tool_name !== "Read" || typeof file !== "string" || !envFile(file)) return 0;
  process.stderr.write(READ);
  return 2;
}

if (require.main === module) process.exitCode = main();
module.exports = { main, gate };
