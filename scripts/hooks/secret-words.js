// #1274: what the words of one command do with an env file, for hook secret-read (docs/specs/moving-project-env-gate.md):
// which of them name a file, which uses are harmless, and what prints the whole environment. Tests: secret-read-gate.test.js.
const { commandOf } = require("./trust-guard");
const { isEnvFile } = require("../checks/secrets");

const GREPS = new Set(["grep", "egrep", "fgrep", "rg"]);
const SEARCHES = new Set(["select-string", "sls"]);
const PATTERN_FIRST = new Set([...GREPS, ...SEARCHES, "findstr", "sed", "awk"]);
// only for these can a PowerShell wildcard such as `*` reach an env file
const PRINTING = new Set([...PATTERN_FIRST, "cat", "get-content", "gc", "type", "head", "tail", "less", "more"]);
const LISTINGS = new Set(["get-childitem", "gci", "ls", "dir"]);
const PIPE_READERS = new Set(["get-content", "gc", "cat", "type", "select-string", "sls"]);
// harmless whatever they name: they print no content. The second set prints names, which a later stage could read
const QUIET = new Set(["test", "[", "[[", "test-path", "touch", "rm", "remove-item", "del", "ri", "chmod", "mkdir", "set-content", "add-content", "out-file", "source", ".", "new-item", "ni", "tee"]);
const NAMING = new Set([...LISTINGS, "echo", "printf"]);
const GIT_QUIET = new Set(["add", "rm", "check-ignore", "status", "ls-files", "restore", "reset"]);
const COPIES = new Set(["cp", "copy", "cpi", "copy-item", "mv", "move", "mi", "move-item", "ln"]);
// git log and diff flags that print the content
const PATCH = /^-[a-zA-Z]*[puULc]|^--(?:patch|unified|cc$|full-diff|word-diff|color-words|binary)/;
// stages that may follow a command printing names: they read the names, never the files
const NAME_FILTERS = new Set(["grep", "egrep", "fgrep", "rg", "wc", "sort", "head", "tail", "uniq", "cut", "tee", "less", "more", "cat"]);
const PS_NAME_FILTERS = new Set(["select-object", "select", "measure-object", "measure", "sort-object", "sort", "format-table", "ft", "format-list", "fl", "out-string", "out-null", "where-object", "where", "findstr"]);
// long options of grep and rg whose value may stand apart; the files among them are searched
const LONG_VALUE = new Set(["type", "type-not", "max-count", "max-depth", "context", "after-context", "before-context", "include", "exclude", "exclude-dir",
  "exclude-from", "glob", "iglob", "sort", "sortr", "replace", "threads", "encoding", "label", "directories", "devices", "max-columns", "max-filesize"]);
const SAMPLES = [".env", ".env.local", ".env.development", ".env.production", ".env.test"];

const posix = (word) => word.replace(/\\/g, "/").toLowerCase();
const envFile = (word) => isEnvFile(posix(word));
const baseName = (word) => posix(String(word ?? "")).split("/").pop().replace(/\.exe$/, "");
/** The names a word can hold: `--x=.env`, `-Path:.env`, `HEAD:.env`, `@.env`, `a,.env` */
const parts = (word) => [word, ...word.split(/[=:@,]/)].filter(Boolean);
/** Can this file word, with a wildcard in its name, match an env file? A Bash `*` skips dot files */
function globs(word, powershell) {
  const name = posix(word).split("/").pop();
  if (!/[*?[]/.test(name) || (!powershell && !name.startsWith("."))) return false;
  const source = name.replace(/[.+^${}()|\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".");
  try { return SAMPLES.some((sample) => new RegExp(`^${source}$`).test(sample)); } catch { return false; }
}
const namesEnv = (word, powershell) => parts(word).some((one) => envFile(one) || globs(one, powershell));

/** The file words of a search or a script command: its pattern, script and excluded names left out */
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
    }
  }
  if (!given) rest.shift();
  return [...files, ...rest];
}

/** File patterns a tool matches itself, so their wildcard reaches the dot: `--include`, rg `-g`, find `-name` */
function patterns(word, args) {
  const found = [];
  args.forEach((arg, at) => {
    const joined = /^--(?:include|glob|iglob)=([\s\S]*)$/.exec(arg)?.[1] ?? (word === "rg" && /^-g./.test(arg) ? arg.slice(2) : undefined);
    if (joined !== undefined) found.push(joined);
    else if (/^--(?:include|glob|iglob)$/.test(arg) || (word === "rg" && arg === "-g")) found.push(args[at + 1] || "");
    else if (word === "find" && /^-i?name$/.test(arg) && !/^(?:\\?!|-not)$/.test(args[at - 1] || "")) found.push(args[at + 1] || "");
  });
  return found.filter((one) => !one.startsWith("!"));
}

/** The words of any other command that can name a file: exclusions and `--env-file` values left out */
function otherNames(word, args) {
  const found = [];
  const dotenv = word === "dotenv" || args.includes("dotenv");
  // the text of a commit message or a pull request may hold a path
  const text = (word === "git" && args.includes("commit")) || (word === "gh" && args[0] === "pr" && args[1] === "create");
  for (let at = 0; at < args.length; at++) {
    const arg = args[at];
    if (/^(?:--exclude(?:-dir|-from)?|-exclude|--env-file|--grep)$/i.test(arg) || (dotenv && arg === "-e")) at++;
    else if (text && /^(?:-[a-z]*m|--message|--title|--body)$/.test(arg)) at++;
    else if (text && /^--(?:message|title|body)=/.test(arg)) continue;
    else if (/^(?:\\?!|-not)$/.test(arg)) at += 2; // find: ! -name x
    else if (!/^(?:--exclude[\w-]*=|--env-file=|--grep=|!)/i.test(arg)) found.push(arg);
  }
  if (word === "jq") found.splice(found.findIndex((one) => !one.startsWith("-")), 1); // its filter, not a file
  return found;
}

/** Does this search only answer without a value (a count, names, nothing), or does sed write in place? */
function silent(word, args) {
  if (GREPS.has(word)) return args.some((arg) => /^-[a-zA-Z]*[clqL]/.test(arg) || /^--(?:count|files-with(?:out)?-match(?:es)?|quiet|silent)$/.test(arg));
  if (SEARCHES.has(word)) return args.some((arg) => /^-q(?:uiet)?$/i.test(arg));
  if (word !== "sed" || !args.some((arg) => /^(?:-[a-hj-z]*i|--in-place)/.test(arg))) return false;
  return !args.some((arg) => /^(?:-[a-z]*n|--quiet|--silent)/.test(arg) || /(?:^|[;{}\d$/,\s])p(?=$|[;}\s])/.test(arg));
}

const cutsNames = (args) => /(?:^| )-d ?= /.test(`${args.join(" ")} `) && /(?:^| )-f ?1 /.test(`${args.join(" ")} `);

/** A copy or a move is harmless when an env file is only its target, or everything it takes is one */
function copiesSafely(args) {
  const words = [];
  let target;
  for (let at = 0; at < args.length; at++) {
    if (/^-(?:destination)$/i.test(args[at])) target = args[++at] || "";
    else if (/^-t$|^--target-directory/.test(args[at])) return false;
    else if (!args[at].startsWith("-")) words.push(args[at]);
  }
  target = target ?? words.pop() ?? "";
  // a copy into a folder keeps the name
  if (/^\.$|[\\/]$/.test(target)) return true;
  return words.every((one) => !namesEnv(one)) || (envFile(target) && words.every((one) => envFile(one)));
}

/** How a command uses the env file it names: "quiet" (prints nothing of it), "names" (prints file names), null (refused) */
function harmless(word, args) {
  if (NAMING.has(word) || (word === "find" && !args.some((arg) => /^-(?:exec|execdir|ok|okdir)$/.test(arg)))) return "names";
  if (word === "git") {
    const sub = args[0] === "-C" ? args[2] : args[0];
    const rest = args.slice(args.indexOf(sub) + 1);
    if (sub === "log") return rest.some((arg) => PATCH.test(arg)) ? null : "names";
    if (sub === "diff") return rest.some((arg) => /^--(?:stat|name-only)/.test(arg)) && !rest.some((arg) => PATCH.test(arg)) ? "names" : null;
    return GIT_QUIET.has(sub) && !args.includes("-p") ? "names" : null;
  }
  if (/^(?:npx )?vercel env pull /.test(`${[word, ...args].join(" ")} `)) return "quiet";
  if (QUIET.has(word)) return "quiet";
  if (COPIES.has(word)) return copiesSafely(args) ? "quiet" : null;
  if (silent(word, args)) return "names";
  // without -s a line with no "=" is printed whole, such as the body of a private key
  return word === "cut" && cutsNames(args) && args.some((arg) => arg === "-s" || arg === "--only-delimited") ? "quiet" : null;
}

/** A pipe stage that keeps only names or a count of the environment */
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

/** The words from the command itself on: shell keywords, VAR=value words and wrappers stepped over */
function unwrap(words) {
  let at = 0;
  const flags = () => { while (/^-/.test(words[at] || "")) at += /^-[ugnskew]$/.test(words[at]) ? 2 : 1; };
  for (;;) {
    const name = baseName(words[at]);
    if (/^(?:[A-Za-z_]\w*=[\s\S]*|do|then|else|elif|if|while|until|!)$/.test(words[at] || "")) at++;
    else if (/^(?:rtk|sudo|time|call|nohup|command|exec|nice|stdbuf|timeout)$/.test(name)) {
      at++;
      if (name === "command" && /^-[vV]$/.test(words[at] || "")) return [];
      flags();
      if (name === "timeout") at++;
    } else if (/^(?:docker|docker-compose|podman)$/.test(name)) {
      const run = words.findIndex((one, index) => index > at && /^(?:exec|run)$/.test(one));
      if (run < 0) break;
      at = run + 1;
      flags();
      at++; // the service or container
    } else break;
  }
  return words.slice(at);
}

/** A command that prints every environment value */
function allValues(words) {
  const [first, ...args] = words;
  const name = baseName(first);
  const bare = !args.some((one) => !one.startsWith("-"));
  if (name === "env") return !args.some((one) => !one.startsWith("-") && !one.includes("="));
  if (name === "printenv") return bare;
  if (name === "set") return !args.length;
  if (name === "export") return bare && args.every((one) => one === "-p");
  return (name === "declare" || name === "typeset") && bare && args.every((one) => /^-[px]+$/.test(one));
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

module.exports = { envFile, baseName, namesEnv, filesOf, otherNames, patterns, harmless, unwrap, allValues, listsEnv, hidden,
  GREPS, SEARCHES, PATTERN_FIRST, PRINTING, LISTINGS, PIPE_READERS, NAME_FILTERS, PS_NAME_FILTERS };
