// Command splitting and word reading for hook git-flags (#388): the wrappers, runners and prefixes before a command's
// name, the raw calls of a command line, the raw-text refusals and the approvals-file write targets.
// A PowerShell command escapes with the backtick.

const PREFIXES = new Set(["do", "then", "else", "elif", "if", "while", "until", "!"]); // time: a wrapper below
// #388: the wrappers Claude Code strips before matching a rule: name -> its options that take a separate value
const WRAPPERS = new Map(Object.entries({ time: "-f -o --format --output", nohup: "", timeout: "-s -k --signal --kill-after",
  nice: "-n --adjustment", env: "-u --unset -C --chdir -a --argv0 -P", stdbuf: "-i -o -e --input --output --error", command: "",
}).map(([name, values]) => [name, new Set(values.split(" ").filter(Boolean))]));
const program = (text) => String(text || "").split(/[\\/]/).pop().toLowerCase().replace(/\.exe$/, "");
// #1184: the one answer to "is this word the trickster launcher?", by base name
const LAUNCHER = /^trickster(?:\.(?:cmd|exe|ps1|js|bat))?$/i;
// #391: an option not exactly known before a guarded command is refused, not read both ways (the redesign)
const UNCLEAR = "unclear";
// #391: one time budget for the whole check; git-flags.js sets start from performance.now() on its first line. Every
// loop ticks; over budget throws, and the hook refuses (a timed-out hook would let the command through)
const BUDGET_MS = 2000;
const TOO_COMPLEX = "too complex";
const clock = { start: performance.now(), budget: Number(process.env.TRICKSTER_GIT_FLAGS_BUDGET_MS) || BUDGET_MS };
const tick = () => { if (performance.now() - clock.start > clock.budget) throw new Error(TOO_COMPLEX); };
/** #391: the index past a wrapper's or runner's options and their values (env's lone - is its -i). A short cluster
 *  reads as getopt reads it: its first value letter takes the rest of the word, or the next word when it is last
 *  (-oL, -vk 1). An abbreviation of a long option that takes a value is unclear: read as taking the next word, its
 *  index given to onUnclear. */
function pastOptions(words, at, values, lower = false, onUnclear = null) {
  for (; /^-/.test(words[at] || ""); at += 1, tick()) {
    const flag = lower ? words[at].toLowerCase() : words[at];
    if (flag === "--") return at + 1;
    if (values.has(flag)) { at += 1; continue; }
    if (flag === "-" || flag.includes("=")) continue;
    if ([...values].some((value) => value.length > 2 && value.startsWith(flag))) { onUnclear?.(at); at += 1; continue; }
    if (flag.startsWith("--") || lower) continue;
    if ([...flag.slice(1)].findIndex((letter) => values.has(`-${letter}`)) === flag.length - 2) at += 1;
  }
  return at;
}
/** The words from the wrapped command on (from index from): wrappers (by path, escaped or .exe too), their options,
 *  timeout's duration (one word, whatever its form: inf, +1, ' 1') and env's VAR=val words stripped in a loop; input
 *  without a leading wrapper is returned unchanged; onUnclear gets an unclear option's index */
const unwrap = (words, from = 0, onUnclear = null) => words.slice(unwrapAt(words, from, onUnclear));
/** unwrap's index: callers in a loop use it, so a long wrapper chain costs no copy per step (#391 fix round 1) */
function unwrapAt(words, at = 0, onUnclear = null) {
  for (let values; (values = WRAPPERS.get(program(words[at])));) {
    tick();
    const name = program(words[at]);
    at = pastOptions(words, at + 1, values, false, onUnclear);
    if (name === "timeout") at += 1;
    if (name === "env") while (/^[A-Za-z_]\w*=/.test(words[at] || "")) at += 1;
  }
  return at;
}
// Runners whose next word is the command (#375): name -> its options that take a value, POSIX ones case-sensitive as
// written, PowerShell ones lower case; a PowerShell script block's braces are dropped, so its -ScriptBlock / -Process
// is a plain option
const SCRIPT_BLOCK = "-computername -session -argumentlist -credential -name -initializationscript -begin -end";
const POWERSHELL = new Set(["invoke-command", "icm", "start-job", "foreach-object", "%"]);
const RUNNERS = new Map(Object.entries({ exec: "-a",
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
const STORIES = "trickster audit --stories";
const MAIN_ONLY = {
  [SETUP]: "Blocked: a subagent never runs trickster setup (it widens the allow list), and its trickster subcommand is a plain word as written: ask the owner to run setup.",
  [STORIES]: "Blocked: a subagent never runs trickster audit --stories (it writes stories): the main conversation runs it.",
};
/** The words after `trickster` that only the main conversation may run: setup, and `audit --stories` (#1212) */
const mainOnly = (words) => { const [first, ...rest] = words.map((word) => word.replace(/["']/g, "")); return first === "setup" ? SETUP : first === "audit" && rest.includes("--stories") ? STORIES : null; };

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
    tick();
    // a quoted space stays in its word (`timeout ' 1' trickster …`): the quotes are kept, as written
    const words = call.trim().replace(/^[({!]+/, "").match(/(?:[^\s'"]+|'[^']*'?|"[^"]*"?)+/g) || [""];
    let at = 0;
    for (let last = -1; last !== at;) {
      last = at;
      at = unwrapAt(words, at);
      for (let runner; at < words.length; tick()) { // #388: runners (exec, sudo) and their option values, as refusal() skips them
        const values = RUNNERS.get((runner = program(words[at])));
        if (values) at = pastOptions(words, at + 1, values, POWERSHELL.has(runner));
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
    if (!agent || !(LAUNCHER.test(name) || script >= 0)) continue;
    const tail = rest.slice(script + 1).filter((one) => one !== "--"), [word] = tail;
    const first = String(rest[0] || "").replace(/["']/g, "");
    const otherScript = name === "node" && /^[\w./:\\ -]+$/.test(first) && !first.startsWith("-")
      && first !== "inspect" && !LAUNCHER.test(program(first)) && /[\\/]/.test(rest[script] || "");
    const only = call.includes("--%") || (!otherScript && word !== undefined && !/^[a-z][a-z-]*$/.test(word)) ? SETUP : mainOnly(tail);
    if (only) return only;
  }
  return null;
}

const trustFile = (text) => /(?:^|[\\/])(?:approvals|profile)\.json$/i.test(text || "");
const CONTENT = new Set(["out-file", "set-content", "add-content", "tee", "tee-object"]);
const COPY = new Set(["cp", "mv", "copy-item", "move-item"]);
const REMOVE = new Set(["rm", "remove-item"]);
const TARGETS = new Set(["-path", "-literalpath", "-filepath", "-destination", "-t", "--target-directory"]);
const PARAM_VALUES = new Set(["-value", "-inputobject", "-encoding", "-filter", "-include", "-exclude", "-credential", "-stream", "-variable", "-width",
  "-itemtype", "-type", "-erroraction", "-ea", "-warningaction", "-informationaction", "-errorvariable", "-warningvariable", "-informationvariable", "-outvariable", "-outbuffer", "-pipelinevariable"]);

/** Only write targets count: cp/mv sources and Set-Content's value are data, just like a commit message. */
function writeTargets(name, args) {
  if (!CONTENT.has(name) && !COPY.has(name) && !REMOVE.has(name)) return [];
  const positional = [];
  const named = [];
  let source = false;
  let literal = false;
  for (let at = 0; at < args.length; at += 1) {
    const arg = args[at];
    if (arg === "--") { literal = true; continue; }
    const [key, ...inline] = arg.toLowerCase().split(/[:=]/);
    if (!literal && arg !== "-T" && (TARGETS.has(key) || PARAM_VALUES.has(key))) { // cp -T is no target folder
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
  return targets.filter(Boolean);
}
const writeTarget = (name, args) => writeTargets(name, args).find(trustFile) || null;

const CONFIG_VALUES = new Set(["-f", "--file", "--blob", "--type", "--default", "--comment"]);
/** #792: removing or renaming git's core section, or editing the config file, changes core.hooksPath without naming it.
 *  git takes a unique prefix of a long option (--ed, --rem) and clustered short ones (-ze). */
function coreConfig(args) {
  const words = [];
  let section = false;
  for (let at = 0; at < args.length; at += 1) {
    const arg = args[at];
    if (CONFIG_VALUES.has(arg)) at += 1;
    else if (/^--ed/.test(arg) && "--edit".startsWith(arg)) return true;
    else if (/^-[^-f]*e/.test(arg)) return true;
    else if (/^--re[mn]/.test(arg)) section = true;
    else if (!arg.startsWith("-")) words.push(arg);
  }
  if (words[0] === "edit") return true;
  return (section || /^(?:remove|rename)-section$/.test(words[0])) && words.some((word) => /^core$/i.test(word));
}

// #1184: an include or an alias can switch the git hooks off without naming them; so can a key nobody can read
const detourKey = (key) => /^(?:include\.path|includeif\..*\.path|alias\..*)$|[\\$`]/i.test(key || "");
/** Does this `git config …` set such a key? Every read and every removal passes */
function detourConfig(args) {
  const words = [];
  let reads = false, renames = false;
  for (let at = 0; at < args.length; at += 1) {
    const arg = args[at];
    if (CONFIG_VALUES.has(arg)) at += 1;
    else if (arg === "-l" || /^--(?:get|list|unset|remove-section)/.test(arg)) reads = true;
    else if (arg === "--rename-section") renames = true;
    else if (!arg.startsWith("-")) words.push(arg);
  }
  if (renames || words[0] === "rename-section") return /^(?:alias|include|includeif)(?:\.|$)/i.test(words.at(-1) || "");
  if (reads || ["get", "list", "unset", "remove-section"].includes(words[0])) return false;
  if (words[0] === "set") words.shift();
  return words.length > 1 && detourKey(words[0]);
}

module.exports = { MAIN_ONLY, mainOnly, detourKey, detourConfig,  coreConfig, UNCLEAR, TOO_COMPLEX, clock, tick, unwrapAt, PREFIXES, POWERSHELL, RUNNERS, WRAPPERS, GLOBAL_VALUES, OUTPUT, SETUP, trustFile, program, plain, pastOptions, rawRefusal, unwrap, writeTarget, writeTargets, PARAM_VALUES, LAUNCHER };
