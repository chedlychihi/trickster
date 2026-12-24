#!/usr/bin/env node
// #1274 (docs/specs/moving-project.md values 4 and 5, side file moving-project-env-gate.md): no command and no Read prints
// an env file or all environment values. A secret is stopped where it would be shown, not where it is stored.
// One rule for commands: a line is refused when it names an env file (also as a pattern) AND a reader stands anywhere on it.
// Two entries: gate() for hook shell-gates (Bash / PowerShell), main() for the Read tool (hooks.json starts it for env files).
// Known limits (the side file): a file name in a variable, a script, a program printing its own environment, `grep -r`.
const fs = require("node:fs");
const { parse, commandOf } = require("./trust-guard");
const { isEnvFile } = require("../checks/secrets");

const COMMAND = "Blocked: this can print the secrets in .env. Names only: cut -d= -f1 .env; is a key there: grep -q KEY .env. A folder search names its files, e.g. -Include *.js,*.md. Or read .env.example, or ask the user which names are set.\n";
const READ = `${COMMAND}To change an existing .env use the shell: >> or sed -i. A new one can be written with Write.\n`;
const PRINTING = new Set(["cat", "get-content", "gc", "type", "head", "tail", "less", "more", "grep", "egrep", "fgrep", "rg", "select-string", "sls", "findstr", "sed", "awk", "diff", "sort", "nl", "tac", "bat", "cut", "read"]);
const GREPS = new Set(["grep", "egrep", "fgrep", "rg"]);
const PATTERN_FIRST = new Set([...GREPS, "select-string", "sls", "findstr", "sed", "awk"]);
const LISTINGS = new Set(["get-childitem", "gci", "ls", "dir"]);
const PIPE_READERS = new Set(["get-content", "gc", "cat", "type", "select-string", "sls"]);
const SEARCHES = new Set(["select-string", "sls"]);
// long options of grep and rg whose value may stand apart; the files among them are searched
const LONG_VALUE = new Set(["type", "type-not", "max-count", "max-depth", "context", "after-context", "before-context", "include", "exclude", "exclude-dir",
  "exclude-from", "glob", "iglob", "sort", "sortr", "replace", "threads", "encoding", "label", "directories", "devices", "max-columns", "max-filesize"]);
const SAMPLES = [".env", ".env.local", ".env.development", ".env.production", ".env.test"];

const posix = (word) => word.replace(/\\/g, "/").toLowerCase();
const envFile = (word) => isEnvFile(posix(word));
const baseName = (word) => posix(String(word ?? "")).split("/").pop().replace(/\.exe$/, "");
/** Can this file word, with a wildcard in its name, match an env file? A Bash `*` skips dot files */
function globs(word, powershell) {
  const name = posix(word).split("/").pop();
  if (!/[*?[]/.test(name) || (!powershell && !name.startsWith("."))) return false;
  const source = name.replace(/[.+^${}()|\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".");
  try { return SAMPLES.some((sample) => new RegExp(`^${source}$`).test(sample)); } catch { return false; }
}

/** The file words of a printing command: its search pattern, script and excluded names left out */
function filesOf(word, args) {
  const files = [], rest = [];
  const select = SEARCHES.has(word);
  let given = false;
  for (let at = 0; at < args.length; at++) {
    const arg = args[at];
    if (word === "findstr" && /^\/[a-z](?::|$)/i.test(arg)) { given = given || /^\/[cg]:/i.test(arg); continue; }
    if (!arg.startsWith("-") || arg === "-") { rest.push(arg); continue; }
    if (select) {
      const [, name, joined] = /^-(\w+)(?::(.*))?$/.exec(arg) || [];
      const is = (full) => Boolean(name) && full.startsWith(name.toLowerCase());
      const value = () => joined ?? args[++at] ?? "";
      if (is("pattern") && name.length > 2) { value(); given = true; }
      else if (is("path") || is("literalpath")) files.push(value());
      else if (is("exclude") || is("context") || is("encoding")) value();
    } else if (GREPS.has(word) && arg.startsWith("--")) {
      const [, name, joined] = /^--([\w-]*)(?:=([\s\S]*))?$/.exec(arg) || [];
      if (name === "regexp" || name === "file") { given = true; if (joined === undefined) at++; continue; }
      const value = joined ?? (LONG_VALUE.has(name) ? args[++at] : undefined);
      if (/^(?:include|glob|iglob)$/.test(name) && value && !value.startsWith("!")) files.push(value);
    } else if (GREPS.has(word)) {
      if (word === "rg" && arg.startsWith("-g")) { const glob = arg.slice(2) || args[++at] || ""; if (!glob.startsWith("!")) files.push(glob); continue; }
      const short = /^-[A-Za-z]*?([efABCmdDtT])(.*)$/.exec(arg);
      if (short) { given = given || /[ef]/.test(short[1]); if (!short[2]) at++; }
    } else if ((word === "sed" && /^(?:-[a-z]*[ef]|--expression|--file)$/.test(arg)) || (word === "awk" && arg === "-f")) {
      given = true; at++;
    } else if (/^-exclude$/i.test(arg)) at++;
  }
  if (PATTERN_FIRST.has(word) && !given) rest.shift();
  return [...files, ...rest];
}

/** The words of any other command that can name a file: exclusions left out, `--x=value` and `-x:value` give the value */
function otherNames(args) {
  const found = [];
  for (let at = 0; at < args.length; at++) {
    const arg = args[at];
    if (/^(?:--exclude(?:-dir|-from)?|-exclude)$/i.test(arg)) at++;
    else if (/^(?:\\?!|-not)$/.test(arg)) at += 2; // find: ! -name x
    else if (/^--exclude[\w-]*=/i.test(arg)) continue;
    else if (!arg.startsWith("-")) found.push(arg);
    else found.push(/^[^=:]+[=:]([\s\S]*)$/.exec(arg)?.[1] ?? "");
  }
  return found.filter((one) => !one.startsWith("!"));
}

/** Does this printing command only answer without a value (a count, names, nothing), or write in place? */
function silent(word, args) {
  if (GREPS.has(word)) return args.some((arg) => /^-[a-zA-Z]*[clqL]/.test(arg) || /^--(?:count|files-with(?:out)?-match(?:es)?|quiet|silent)$/.test(arg));
  if (SEARCHES.has(word)) return args.some((arg) => /^-q(?:uiet)?$/i.test(arg));
  if (word !== "sed" || !args.some((arg) => /^(?:-[a-hj-z]*i|--in-place)/.test(arg))) return false;
  return !args.some((arg) => /^(?:-[a-z]*n|--quiet|--silent)/.test(arg) || /(?:^|[;{}\d$/,\s])p(?=$|[;}\s])/.test(arg));
}

const cutsNames = (args) => /(?:^| )-d ?= /.test(`${args.join(" ")} `) && /(?:^| )-f ?1 /.test(`${args.join(" ")} `);

/** A pipe stage that keeps only names or a count */
function namesOnly(stage) {
  const { word, args = [] } = commandOf(stage.words);
  if (word === "cut") return cutsNames(args);
  if (word === "wc") return args.length > 0 && args.every((arg) => /^(?:-[lwcm]+|--(?:lines|words|bytes|chars))$/.test(arg));
  if (word === "measure" || word === "measure-object") return true;
  return (word === "select" || word === "select-object") && args.some((arg) => /^(?:name|key)$/i.test(arg))
    && args.every((arg) => /^(?:name|key|-expandproperty|-property|-first|-last|\d+)$/i.test(arg));
}

const toNothing = (stage) => stage.redirects.some((one) => one.op.startsWith(">") && /^(?:\/dev\/null|\$null|nul)$/i.test(one.word));
/** Is what stage `at` prints never shown as values: dropped, or cut to names or a count by a later stage? */
const hidden = (stages, at) => stages.slice(at).some((stage, index) => toNothing(stage) || (index > 0 && namesOnly(stage)));

const reads = (word, args, viaRtk, powershell) => (word === "read" ? Boolean(viaRtk) : word === "cut" ? !cutsNames(args)
  : word === "sort" ? !powershell : PRINTING.has(word));

/** `env` or `printenv` without a command or a name; `env` is read before commandOf, which drops it as a wrapper */
function allValues(words) {
  let at = 0;
  while (/^(?:rtk|sudo|time|call)$/i.test(words[at] || "")) at++;
  const name = baseName(words[at]);
  if (name !== "env" && name !== "printenv") return false;
  return !words.slice(at + 1).some((one) => !one.startsWith("-") && !(name === "env" && one.includes("=")));
}

/** A PowerShell listing that hands env files on: no filter, or a filter that can match one. A file name is a filter */
function listsEnv(args) {
  const filters = [];
  for (let at = 0; at < args.length; at++) {
    if (/^-(?:filter|include)$/i.test(args[at])) filters.push(...String(args[++at] || "").split(","));
    else if (/^-exclude$/i.test(args[at])) { if (/(?:^|,)\.env\*(?:,|$)/i.test(args[++at] || "")) return false; }
    else if (!args[at].startsWith("-") && (envFile(args[at]) || /[*?]|[^.]\.\w+$/.test(posix(args[at]).split("/").pop()))) filters.push(...args[at].split(","));
  }
  return !filters.length || filters.some((one) => envFile(one) || globs(one, true));
}

/** Adds to `seen` what stage `at` names and shows */
function judge(stages, at, powershell, depth, seen) {
  const stage = stages[at];
  // shell keywords and VAR=value words stand before the command itself
  const first = stage.words.findIndex((one) => !/^(?:[A-Za-z_]\w*=[\s\S]*|do|then|else|elif|if|while|until|!)$/.test(one));
  const words = first < 0 ? [] : stage.words.slice(first);
  if (allValues(words) && !hidden(stages, at)) seen.values = true;
  let { word, args = [], inner, viaRtk } = commandOf(/^env$/i.test(words[0] || "") ? words.slice(1).filter((one) => !/^-|=/.test(one)) : words);
  if (inner !== undefined) return walk(inner, powershell || /^(?:cmd|powershell|pwsh)$/.test(baseName(words[0])), depth + 1, seen);
  const grep = word === "git" ? args.indexOf("grep") : -1;
  if (grep >= 0) [word, args] = ["grep", args.slice(grep + 1)];
  if (powershell && LISTINGS.has(word)) {
    const has = (flag) => args.some((arg) => flag.test(arg));
    if (has(/^env:[\\/]?\*?$/i) && !has(/^-name$/i) && !hidden(stages, at)) seen.values = true;
    const later = stages.slice(at + 1).map((one) => commandOf(one.words).word);
    // names (-Name) and the listing's own text (Out-String) may be searched
    const searched = has(/^-name$/i) || later.includes("out-string");
    if (listsEnv(args) && later.some((one) => PIPE_READERS.has(one) && !(searched && SEARCHES.has(one)))) seen.values = true;
  }
  // a reader started by xargs or find
  const run = word === "xargs" ? args.findIndex((arg) => PRINTING.has(baseName(arg))) : args.findIndex((arg) => /^-(?:exec|execdir|ok)$/.test(arg)) + 1 || -1;
  if (run >= 0 && reads(baseName(args[run]), args.slice(run + 1), false, powershell) && !silent(baseName(args[run]), args.slice(run + 1)) && !hidden(stages, at)) seen.read = true;
  const printing = PRINTING.has(word);
  if (reads(word, args, viaRtk, powershell) && !silent(word, args) && !hidden(stages, at)) seen.read = true;
  const inputs = stage.redirects.filter((one) => one.op === "<").map((one) => one.word);
  const named = [...(printing ? filesOf(word, args) : otherNames(args)), ...inputs].flatMap((one) => one.split(","));
  if (named.some((one) => envFile(one) || globs(one, powershell && printing))) seen.named = true;
}

const QUOTED = /'[^']*'|"[^"]*"/.source;
/** `text` with `pattern` replaced outside quotes */
const outside = (text, pattern, replace) => text.replace(new RegExp(`(${QUOTED})|${pattern}`, "g"), (all, quoted) => quoted ?? replace);
const SUBSHELL = /\$\((?:'[^']*'|"[^"]*"|[^()'"])*\)/.source;
// a Bash assignment prints nothing: VAR=$(…) or `…`, with local, declare, readonly or export before it, and `export $(…)`
const ASSIGNMENT = new RegExp(`(^|[;&|\\n({][ \\t]*)(?:(?:(?:export|local|declare|readonly|typeset)(?:[ \\t]+-\\w+)*[ \\t]+)?[A-Za-z_]\\w*\\+?=(?:"${SUBSHELL}"|${SUBSHELL}|"\`[^\`"]*\`"|\`[^\`]*\`)|export[ \\t]+${SUBSHELL})`, "g");

/** Adds to `seen` what this command line names and shows */
function walk(command, powershell, depth, seen) {
  if (depth > 3) return;
  let text = command
    .replace(/(?:\\|`)\r?\n/g, " ")
    .replace(powershell ? /`["']/g : /\\["']/g, "_")
    // the text of a heredoc or a here-string is data
    .replace(/((?<!<)<<-?[ \t]*(["']?)([A-Za-z_]\w*)\2[^\n]*)\n(?:[\s\S]*?\n)??[ \t]*\3(?![\w-])/g, "$1\n")
    .replace(/@(["'])[ \t]*\r?\n[\s\S]*?\n\1@/g, "''");
  // a comment, which may hold an apostrophe
  text = outside(text, /(?<![^\s;|&(])#[^\n]*/.source, "");
  // stderr redirects print nothing of their own; a digit before `>` is no word
  text = outside(text, /(?<![^\s;|&(])2>>?(?:&[0-9-]|[ \t]*(?:"[^"]*"|'[^']*'|[^\s;|&()<>]+))/.source, " ");
  text = outside(outside(text, /(?<![^\s;|&(])1>/.source, ">"), /&>/.source, ">");
  if (powershell) {
    // a count or the names of a result; then assignments (judged by what stands after the `=`) and `foreach ($x in …)`
    text = outside(text, /\([^()"]*\)\.(?:Count|Name)(?![\w([.]|[ \t]*\|)/.source, "''");
    text = outside(outside(text, /\$[\w:]+[ \t]*\+?=(?!=)/.source, " "), /\$\w+[ \t]+in[ \t]+/.source, " ");
  } else text = text.replace(ASSIGNMENT, "$1");
  // "$(…)" runs inside double quotes too
  for (const [quoted] of text.matchAll(new RegExp(QUOTED, "g"))) {
    if (quoted[0] === '"') for (const [, inner] of quoted.matchAll(/\$\(([^()]*)\)/g)) walk(inner, powershell, depth + 1, seen);
  }
  // read as written (a pipeline stays whole) and with every group opened (a command inside ( ) { } $( ) is judged too)
  const opened = outside(text, powershell ? /\$\(|[(){}]/.source : /\$\(|[(){}`]/.source, "\n");
  for (const one of [text, opened]) for (const { stages } of parse(one)) stages.forEach((_, at) => judge(stages, at, powershell, depth, seen));
}

/** Does this command line print a secret? */
function leaks(command, powershell) {
  const seen = { named: false, read: false, values: false };
  walk(command, powershell, 0, seen);
  return seen.values || (seen.named && seen.read);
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
