// Command splitting and word reading for hook git-flags (#388): the wrappers, runners and prefixes before a command's
// name, the raw calls of a command line, the raw-text refusals and the approvals-file write targets.
// A PowerShell command escapes with the backtick.

const PREFIXES = new Set(["do", "then", "else", "elif", "if", "while", "until", "!"]); // time: a wrapper below
// #388: the wrappers Claude Code strips before matching a rule: name -> its options that take a separate value
const WRAPPERS = new Map(Object.entries({ time: "-f -o --format --output", nohup: "", timeout: "-s -k --signal --kill-after",
  nice: "-n --adjustment", env: "-u --unset -C --chdir -a --argv0 -P", stdbuf: "-i -o -e --input --output --error", command: "",
  xargs: "-a -d -E -I -J -L -R -n -P -s --arg-file --delimiter --max-args --max-lines --max-procs --max-chars",
}).map(([name, values]) => [name, new Set(values.split(" ").filter(Boolean))]));
const program = (text) => String(text || "").split(/[\\/]/).pop().toLowerCase().replace(/\.exe$/, "");
// #391 round 4: a call with more readings than this (unclear options read both ways) is refused, not judged
const UNCLEAR = "unclear";
const MAX_READINGS = 64;
/** #391: the index past a wrapper's or runner's options and their values (env's lone - is its -i). An option not
 *  exactly known (an abbreviation of one that takes a value, a short cluster holding one) is read both ways: here as
 *  taking the next word, and in a reading added to forks (when given) as taking none (env's lone - in its place). */
function pastOptions(words, at, values, lower = false, forks = null) {
  for (; /^-/.test(words[at] || ""); at += 1) {
    const flag = lower ? words[at].toLowerCase() : words[at];
    if (flag === "--") return at + 1;
    if (values.has(flag)) { at += 1; continue; }
    if (flag === "-" || flag.includes("=")) continue;
    const known = ![...values].some((value) => value.length > 2 && value.startsWith(flag)) &&
      (flag.startsWith("--") || ![...flag.slice(1)].some((letter) => values.has(`-${letter}`)));
    if (!known) { forks?.push([...words.slice(0, at), "-", ...words.slice(at + 1)]); at += 1; }
  }
  return at;
}
/** The words from the wrapped command on (from index from): wrappers (by path, escaped or .exe too), their options,
 *  timeout's duration (one word, whatever its form: inf, +1, ' 1') and env's VAR=val words stripped in a loop; input
 *  without a leading wrapper is returned unchanged; an unclear option's other reading goes to forks */
function unwrap(words, from = 0, forks = null) {
  let at = from;
  for (let values; (values = WRAPPERS.get(program(words[at])));) {
    const name = program(words[at]);
    at = pastOptions(words, at + 1, values, false, forks);
    if (name === "timeout") at += 1;
    if (name === "env") while (/^[A-Za-z_]\w*=/.test(words[at] || "")) at += 1;
  }
  return words.slice(at);
}
/** #391: the replace strings of the xargs among wrapper words (-I x, -Ix, -i, --replace[=x], -0I{}; a cluster with a
 *  value letter before its i or I: ""), or null when there is no xargs; a git word holding one is fed from stdin */
function xargsReplace(words) {
  let found = null;
  for (let i = 0; i < words.length; i += 1) {
    const word = words[i];
    if (program(word) === "xargs") found = found || [];
    else if (!found || !/^-/.test(word)) continue;
    else if (/^--r[a-z-]*(?:=|$)/.test(word) && "--replace".startsWith(word.split("=")[0])) found.push(word.includes("=") ? word.slice(word.indexOf("=") + 1) : "{}");
    else if (/^-[^-]/.test(word) && /[iI]/.test(word)) { // a cluster: the text after its i or I (-0I{}), the next word or {}
      const letter = word.search(/[iI]/), rest = word.slice(letter + 1);
      const valued = [...word.slice(1, letter)].some((one) => WRAPPERS.get("xargs").has(`-${one}`)); // -dI: d's value
      found.push(valued ? "" : rest || (word[letter] === "I" ? words[++i] ?? "" : "{}"));
    }
  }
  return found;
}
// Runners whose next word is the command (#375): name -> its options that take a value, POSIX ones case-sensitive as
// written, PowerShell ones lower case; a PowerShell script block's braces are dropped, so its -ScriptBlock / -Process
// is a plain option
const SCRIPT_BLOCK = "-computername -session -argumentlist -credential -name -initializationscript -begin -end";
const POWERSHELL = new Set(["invoke-command", "icm", "start-job", "foreach-object", "%"]);
const RUNNERS = new Map(Object.entries({ exec: "-a", ".": "",
  sudo: "-u -g -C -D -h -p -r -t -U --user --group --chdir --host --prompt --role --type --other-user",
  "invoke-command": SCRIPT_BLOCK, icm: SCRIPT_BLOCK, "start-job": SCRIPT_BLOCK, "foreach-object": SCRIPT_BLOCK, "%": SCRIPT_BLOCK,
}).map(([name, values]) => [name, new Set(values.split(" ").filter(Boolean))]));
const GLOBAL_VALUES = new Set(["-C", "-c", "--git-dir", "--work-tree", "--namespace", "--config-env", "--super-prefix"]);
// #383: the allowed git reads must not write files: --output writes at any path, for every subcommand
const OUTPUT = "--output";
// #383 fix round 1: a second pass sees the words as the program gets them: backticks dropped, bash $'…', (…), @(…);
// #388: PowerShell keeps a backtick-escaped quote (the parse reads it as escaped) and a doubled backtick ends no string;
// a backtick line continuation reads as nothing
const plain = (command, powershell = false) => String(command || "")
  .replace(/`(\r?\n|[^"']?)/g, (all, next) => (next === "`" || next.endsWith("\n") ? "" : next || (powershell ? all : "")))
  .replace(/\$'/g, "'").replace(/@?\(|\)/g, " ");
// #383: a subagent (hook input with agent_id) never runs trickster setup: it would widen its own allow list
const SETUP = "trickster setup";

// #383 fix round 2: allow lists on the raw text, since each unquoting step strips only one way of writing a word
const PACKAGE_RUNNERS = new Set(["node", "npx", "npm", "pnpm", "yarn", "bunx"]);
const ESCAPE = /[\\$`{(@^]|--%/;
/** The raw calls of a command: split at ; & | and line breaks outside quotes, so a here-string stays whole; the escape
 *  is the backtick in PowerShell ('' in single quotes closes and reopens), the backslash in Bash; an escaped line break
 *  outside quotes (a continuation, CRLF too) is dropped, as the shell drops it */
function rawCalls(text, powershell = false) {
  const escape = powershell ? "`" : "\\";
  const calls = [];
  let quote = null;
  let call = "";
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    const continuation = !quote && c === escape && /^\r?\n/.exec(text.slice(i + 1, i + 3));
    if (continuation) { i += continuation[0].length; continue; }
    if (!quote && ";&|\n".includes(c)) { calls.push(call); call = ""; continue; }
    call += c;
    if (quote) { if (c === quote) quote = null; else if (c === escape && quote === "\"") call += text[++i] ?? ""; }
    else if (c === "'" || c === "\"") quote = c;
    else if (c === escape) call += text[++i] ?? "";
  }
  return [...calls, call];
}
/** A git call (not commit or merge: their message is data) with an escape or expansion whose letters spell --output;
 * for a subagent, a trickster call whose subcommand as written is not a plain word, is setup, or holds --% */
function rawRefusal(command, agent, powershell = false) {
  for (const call of rawCalls(String(command || ""), powershell)) {
    // a quoted space stays in its word (`timeout ' 1' trickster …`): the quotes are kept, as written
    const lists = [call.trim().replace(/^[({!]+/, "").match(/(?:[^\s'"]+|'[^']*'?|"[^"]*"?)+/g) || [""]];
    for (const words of lists) { // #391 round 4: each reading of the call's unclear options
      if (lists.length > MAX_READINGS) return UNCLEAR;
      let at = 0;
      for (let last = -1; last !== at;) {
        last = at;
        at = words.length - unwrap(words, at, lists).length;
        for (let runner; at < words.length;) { // #388: runners (exec, sudo, `.`) and their option values, as refusal() skips them
          const values = RUNNERS.get((runner = program(words[at])));
          if (values) at = pastOptions(words, at + 1, values, POWERSHELL.has(runner), lists);
          else if (PREFIXES.has(words[at]) || /^(?:\$env:)?[A-Za-z_]\w*=/.test(words[at])) at += 1;
          else break;
        }
      }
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
  }
  return null;
}

const approvals = (text) => /(?:^|[\\/])approvals\.json$/i.test(text || "");
const CONTENT = new Set(["out-file", "set-content", "add-content", "tee", "tee-object"]);
const COPY = new Set(["cp", "mv", "copy-item", "move-item"]);
const REMOVE = new Set(["rm", "remove-item"]);
const TARGETS = new Set(["-path", "-literalpath", "-filepath", "-destination", "-t", "--target-directory"]);
const PARAM_VALUES = new Set(["-value", "-inputobject", "-encoding", "-filter", "-include", "-exclude", "-credential", "-stream", "-variable", "-width"]);

/** Only write targets count: cp/mv sources and Set-Content's value are data, just like a commit message. */
function writeTarget(name, args) {
  if (!CONTENT.has(name) && !COPY.has(name) && !REMOVE.has(name)) return null;
  const positional = [];
  const named = [];
  let source = false;
  let literal = false;
  for (let at = 0; at < args.length; at += 1) {
    const arg = args[at];
    if (arg === "--") { literal = true; continue; }
    const [key, ...inline] = arg.toLowerCase().split(/[:=]/);
    if (!literal && (TARGETS.has(key) || PARAM_VALUES.has(key))) {
      const value = inline.length ? arg.slice(key.length + 1) : args[++at];
      const destination = COPY.has(name) ? ["-destination", "-t", "--target-directory"].includes(key) : TARGETS.has(key);
      if (destination) named.push(value);
      else if (COPY.has(name) && ["-path", "-literalpath"].includes(key)) source = true;
    } else if (literal || !arg.startsWith("-")) positional.push(arg);
  }
  let targets = named;
  if (!named.length) {
    if (COPY.has(name)) targets = positional.length > (source ? 0 : 1) ? positional.slice(-1) : [];
    else if (REMOVE.has(name) || name === "tee") targets = positional;
    else targets = positional.slice(0, 1);
  }
  return targets.find(approvals) || null;
}

module.exports = { MAX_READINGS, UNCLEAR, PREFIXES, POWERSHELL, RUNNERS, GLOBAL_VALUES, OUTPUT, SETUP, approvals, program, plain, pastOptions, rawRefusal, unwrap, writeTarget, xargsReplace };
