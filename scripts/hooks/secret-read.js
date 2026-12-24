#!/usr/bin/env node
// #1274 (docs/specs/moving-project.md values 4 and 5, side file moving-project-env-gate.md): no command and no Read prints
// an env file or all environment values. A secret is stopped where it would be shown, not where it is stored.
// Two entries: gate() for hook shell-gates (Bash / PowerShell), main() for the Read tool (hooks.json starts it for env files).
// Known limits (the side file): a file name in a variable, a script, a program printing its own environment, `grep -r`.
const fs = require("node:fs");
const { parse, commandOf } = require("./trust-guard");
const { isEnvFile } = require("../checks/secrets");

const COMMAND = "Blocked: this can print the secrets in .env. Name the files, e.g. *.js, read .env.example, or ask the user which names are set.\n";
const READ = `${COMMAND}To change an existing .env use the shell: >> or sed -i. A new one can be written with Write.\n`;
const PRINTING = new Set(["cat", "get-content", "gc", "type", "head", "tail", "less", "more", "grep", "egrep", "fgrep", "rg", "select-string", "sls", "findstr", "sed", "awk"]);
const GREPS = new Set(["grep", "egrep", "fgrep", "rg"]);
const PATTERN_FIRST = new Set([...GREPS, "select-string", "sls", "findstr", "sed", "awk"]);
const LISTINGS = new Set(["get-childitem", "gci", "ls", "dir"]);
const PIPE_READERS = new Set(["get-content", "gc", "cat", "type", "select-string", "sls"]);
const SAMPLES = [".env", ".env.local", ".env.development", ".env.production", ".env.test"];

const posix = (word) => word.replace(/\\/g, "/").toLowerCase();
const envFile = (word) => isEnvFile(posix(word));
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
  const select = word === "select-string" || word === "sls";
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
    } else if (GREPS.has(word)) {
      if (/^--(?:regexp|file)(?:=|$)/.test(arg)) { given = true; if (!arg.includes("=")) at++; continue; }
      if (word === "rg" && /^(?:-g|--i?glob)$/.test(arg)) { const glob = args[++at] || ""; if (!glob.startsWith("!")) files.push(glob); continue; }
      const short = arg.startsWith("--") ? null : /^-[A-Za-z]*?([efABCmdDtT])(.*)$/.exec(arg);
      if (short) { given = given || /[ef]/.test(short[1]); if (!short[2]) at++; }
    } else if ((word === "sed" && /^(?:-[a-z]*[ef]|--expression|--file)$/.test(arg)) || (word === "awk" && arg === "-f")) {
      given = true; at++;
    }
  }
  if (PATTERN_FIRST.has(word) && !given) rest.shift();
  return [...files, ...rest];
}

/** Does this printing command only answer without a value (a count, names, nothing), or write in place? */
function silent(word, args) {
  if (GREPS.has(word)) return args.some((arg) => /^-[a-zA-Z]*[clqL]/.test(arg) || /^--(?:count|files-with(?:out)?-match(?:es)?|quiet|silent)$/.test(arg));
  if (word === "select-string" || word === "sls") return args.some((arg) => /^-q(?:uiet)?$/i.test(arg));
  if (word !== "sed" || !args.some((arg) => /^(?:-[a-hj-z]*i|--in-place)/.test(arg))) return false;
  return !args.some((arg) => /^(?:-[a-z]*n|--quiet|--silent)/.test(arg) || /(?:^|[;{}\d$/,\s])p(?=$|[;}\s])/.test(arg));
}

/** The next pipe stage keeps only the names */
function namesOnly(stage) {
  if (!stage) return false;
  const { word, args = [] } = commandOf(stage.words);
  if (word === "cut") return /(?:^| )-d ?= /.test(`${args.join(" ")} `) && /(?:^| )-f ?1 /.test(`${args.join(" ")} `);
  return (word === "select" || word === "select-object") && args.some((arg) => /^(?:name|key)$/i.test(arg))
    && args.every((arg) => /^(?:name|key|-expandproperty|-property|-first|-last|\d+)$/i.test(arg));
}

/** `env` or `printenv` without a command or a name; `env` is read before commandOf, which drops it as a wrapper */
function allValues(words) {
  let at = 0;
  while (/^(?:rtk|sudo|time|call)$/i.test(words[at] || "")) at++;
  const name = posix(words[at] || "").split("/").pop().replace(/\.exe$/, "");
  if (name !== "env" && name !== "printenv") return false;
  return !words.slice(at + 1).some((one) => !one.startsWith("-") && !(name === "env" && one.includes("=")));
}

/** A PowerShell listing that hands env files on: no filter, or a filter that can match one */
function listsEnv(args) {
  const filters = [];
  for (let at = 0; at < args.length; at++) {
    if (/^-(?:filter|include)$/i.test(args[at])) filters.push(...String(args[++at] || "").split(","));
    else if (/^-exclude$/i.test(args[at])) { if (/(?:^|,)\.env\*(?:,|$)/i.test(args[++at] || "")) return false; }
    else if (!args[at].startsWith("-") && /[*?]/.test(posix(args[at]).split("/").pop())) filters.push(args[at]);
  }
  return !filters.length || filters.some((one) => envFile(one) || globs(one, true));
}

function stageLeaks(stages, at, powershell, depth) {
  const stage = stages[at];
  // shell keywords and VAR=value words stand before the command itself
  const first = stage.words.findIndex((one) => !/^(?:[A-Za-z_]\w*=[\s\S]*|do|then|else|elif|if|while|until|!)$/.test(one));
  const words = first < 0 ? [] : stage.words.slice(first);
  if (allValues(words) && !namesOnly(stages[at + 1])) return true;
  const command = /^env$/i.test(words[0] || "") ? words.slice(1).filter((one) => !/^-|=/.test(one)) : words;
  const { word, args, inner } = commandOf(command);
  if (inner !== undefined) return leaks(inner, powershell || /(?:^|[\\/])(?:cmd|powershell|pwsh)(?:\.exe)?$/i.test(words[0]), depth + 1);
  if (powershell && LISTINGS.has(word)) {
    if (args.some((arg) => /^env:[\\/]?\*?$/i.test(arg)) && !namesOnly(stages[at + 1])) return true;
    if (listsEnv(args) && stages.slice(at + 1).some((later) => PIPE_READERS.has(commandOf(later.words).word))) return true;
  }
  if (!PRINTING.has(word) || silent(word, args)) return false;
  const inputs = stage.redirects.filter((one) => one.op === "<").map((one) => one.word);
  return [...filesOf(word, args), ...inputs].flatMap((one) => one.split(",")).some((one) => envFile(one) || globs(one, powershell));
}

const QUOTED = /'[^']*'|"[^"]*"/.source;
/** `text` with `pattern` replaced outside quotes */
const outside = (text, pattern, replace) => text.replace(new RegExp(`(${QUOTED})|${pattern}`, "g"), (all, quoted) => quoted ?? replace);

/** Does this command line print a secret? */
function leaks(command, powershell, depth = 0) {
  if (depth > 3) return false;
  let text = command
    .replace(/(?:\\|`)\r?\n/g, " ")
    .replace(powershell ? /`["']/g : /\\["']/g, "_")
    // the text of a heredoc or a here-string is data
    .replace(/((?<!<)<<-?[ \t]*(["']?)([A-Za-z_]\w*)\2[^\n]*)\n(?:[\s\S]*?\n)??[ \t]*\3(?![\w-])/g, "$1\n")
    .replace(/@(["'])[ \t]*\r?\n[\s\S]*?\n\1@/g, "''");
  // a Bash assignment prints nothing; a PowerShell one is judged by what stands after the `=`
  text = powershell ? outside(text, /\$[\w:]+[ \t]*\+?=(?!=)/.source, " ")
    : text.replace(/(^|[;&|\n][ \t]*)(?:export[ \t]+)?[A-Za-z_]\w*=(?:"\$\([^()"]*\)"|\$\([^()]*\))/g, "$1");
  // "$(…)" runs inside double quotes too
  for (const [quoted] of text.matchAll(new RegExp(QUOTED, "g"))) {
    if (quoted[0] === '"') for (const [, inner] of quoted.matchAll(/\$\(([^()]*)\)/g)) if (leaks(inner, powershell, depth + 1)) return true;
  }
  // read as written (a pipeline stays whole) and with every group opened (a command inside ( ) { } $( ) is judged too)
  const opened = outside(text, powershell ? /\$\(|[(){}]/.source : /\$\(|[(){}`]/.source, "\n");
  return [text, opened].some((one) => parse(one).some(({ stages }) => stages.some((_, at) => stageLeaks(stages, at, powershell, depth))));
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
