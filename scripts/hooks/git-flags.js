#!/usr/bin/env node
// PreToolUse (Bash / PowerShell): refuse hook skips, gh's own PR merge and approvals-file writes, never message or file contents.
// parse keeps quoted words and shell commands apart; its opt-in redirect tokens retain the operator's meaning.
// Exit 2 blocks with the flag or target on stderr; unreadable input passes, like the other plugin hooks.
const fs = require("node:fs");
const { parse } = require("./shell-traps");

const GUARDED = new Set(["commit", "push", "merge", "rebase", "am", "cherry-pick"]);
const PREFIXES = new Set(["do", "then", "else", "elif", "if", "while", "until", "!", "time"]);
// Runners whose next word is the command (#375): name -> its options that take a value, POSIX ones case-sensitive as
// written (xargs -i takes none, -I one), PowerShell ones lower case; timeout's duration follows them; a PowerShell script
// block's braces are dropped, so its -ScriptBlock / -Process is a plain option
const SCRIPT_BLOCK = "-computername -session -argumentlist -credential -name -initializationscript -begin -end";
const POWERSHELL = new Set(["invoke-command", "icm", "start-job", "foreach-object", "%"]);
const RUNNERS = new Map(Object.entries({ command: "", exec: "-a", nohup: "", nice: "-n --adjustment", ".": "",
  env: "-u --unset -C --chdir", sudo: "-u -g -C -D -h -p -r -t -U --user --group --chdir --host --prompt --role --type --other-user",
  xargs: "-a -d -E -I -L -n -P -s --arg-file --delimiter --max-args --max-lines --max-procs --max-chars", timeout: "-s -k --signal --kill-after",
  "invoke-command": SCRIPT_BLOCK, icm: SCRIPT_BLOCK, "start-job": SCRIPT_BLOCK, "foreach-object": SCRIPT_BLOCK, "%": SCRIPT_BLOCK,
}).map(([name, values]) => [name, new Set(values.split(" ").filter(Boolean))]));
const GLOBAL_VALUES = new Set(["-C", "-c", "--git-dir", "--work-tree", "--namespace", "--config-env", "--super-prefix"]);
const VALUES = {
  commit: ["mFCctUSu", "message file reuse-message reedit-message template author date cleanup fixup squash trailer pathspec-from-file untracked-files gpg-sign unified"],
  push: ["o", "repo receive-pack exec push-option"],
  merge: ["mFsXS", "message file strategy strategy-option into-name cleanup gpg-sign"],
  rebase: ["xsXS", "onto exec strategy strategy-option empty whitespace gpg-sign"],
  am: ["dpC", "patch-format directory whitespace include exclude"],
  "cherry-pick": ["mXS", "mainline strategy strategy-option cleanup gpg-sign"],
};
const program = (text) => String(text || "").split(/[\\/]/).pop().toLowerCase().replace(/\.exe$/, "");
const approvals = (text) => /(?:^|[\\/])approvals\.json$/i.test(text || "");
const hooksPath = (text) => /^core\.hookspath(?:=|$)/i.test(text || "");
const configEnv = (text) => /^(?:\$env:)?(GIT_CONFIG_PARAMETERS|GIT_CONFIG_COUNT)=/i.exec(text || "")?.[1];
const OPTIONAL = new Set(["untracked-files", "gpg-sign"]);
const STASH = "git stash";
// #383: the allowed git reads must not write files: --output writes at any path, for every subcommand
const OUTPUT = "--output";
const output = (arg) => arg.split("=")[0] === OUTPUT;
// #383 fix round 1: a second pass sees the words as the program gets them: PowerShell backticks, bash $'…', (…), @(…)
const plain = (command) => String(command || "").replace(/`/g, "").replace(/\$'/g, "'").replace(/@?\(|\)/g, " ");
// #383: a subagent (hook input with agent_id) never runs trickster setup: it would widen its own allow list
const SETUP = "trickster setup";
function setup(name, args) {
  if (/^trickster(?:\.cmd|\.ps1)?$/.test(name)) return args[0] === "setup";
  if (!["node", "npx", "npm", "pnpm", "yarn", "bunx"].includes(name)) return false;
  const words = args.filter((arg) => arg !== "--"); // `npm exec trickster -- setup`; node's option values are skipped too
  return words.some((arg, at) => /trickster/i.test(arg) && words[at + 1] === "setup");
}

// #383 fix round 2: allow lists on the raw text, since each unquoting step strips only one way of writing a word
const PACKAGE_RUNNERS = new Set(["node", "npx", "npm", "pnpm", "yarn", "bunx"]);
const ESCAPE = /[\\$`{(@^]|--%/;
/** The raw calls of a command: split at ; & | and line breaks outside quotes, so a here-string stays whole */
function rawCalls(text) {
  const calls = [];
  let quote = null;
  let start = 0;
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (quote) { if (c === quote) quote = null; else if (c === "\\" && quote === "\"") i += 1; }
    else if (c === "'" || c === "\"") quote = c;
    else if (c === "\\") i += 1;
    else if (";&|\n".includes(c)) { calls.push(text.slice(start, i)); start = i + 1; }
  }
  return [...calls, text.slice(start)];
}
/** A git call (not commit or merge: their message is data) with an escape or expansion whose letters spell --output;
 * for a subagent, a trickster call whose subcommand as written is not a plain word, is setup, or holds --% */
function rawRefusal(command, agent) {
  for (const call of rawCalls(String(command || ""))) {
    const words = call.trim().replace(/^[({!]+/, "").split(/\s+/);
    let at = 0;
    while (at < words.length && (PREFIXES.has(words[at]) || /^(?:\$env:)?[A-Za-z_]\w*=/.test(words[at]))) at += 1;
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
  return null;
}

/** Find the subcommand past git's global options, checking config overrides as we go. */
function gitFlag(args) {
  let at = 0;
  while (at < args.length && args[at].startsWith("-")) {
    const arg = args[at++];
    if (arg === "--") break;
    if ((arg === "-c" && hooksPath(args[at])) || (/^-c.+/.test(arg) && hooksPath(arg.slice(2))) ||
        (/^--config-env=/.test(arg) && hooksPath(arg.slice(13)))) return "core.hooksPath";
    if (GLOBAL_VALUES.has(arg)) {
      if (arg === "--config-env" && hooksPath(args[at])) return "core.hooksPath";
      at += 1;
    }
  }
  const sub = args[at++];
  if (sub === "config") return args.slice(at).some(hooksPath) ? "core.hooksPath" : null;
  if (sub === "stash") return STASH; // every form: the stash list is shared by every worktree
  // any position, `--` included: with --no-index, `-G --` takes `--` as its value and later words are options again
  if (args.slice(at).some(output)) return OUTPUT;
  if (!GUARDED.has(sub)) return null;
  const [shortValues, longValues] = VALUES[sub];
  const takesLong = new Set(longValues.split(" "));
  for (; at < args.length; at += 1) {
    const arg = args[at];
    if (arg === "--") break; // later words are paths, even when they look like flags
    if (arg.startsWith("--")) {
      const [flag] = arg.split("=");
      if (flag.startsWith("--no-v") && "--no-verify".startsWith(flag)) return "--no-verify";
      if (!arg.includes("=") && takesLong.has(flag.slice(2)) && !OPTIONAL.has(flag.slice(2))) at += 1;
    } else if (arg.startsWith("-")) {
      for (let i = 1; i < arg.length; i += 1) {
        if (sub === "commit" && arg[i] === "n") return "-n";
        if (shortValues.includes(arg[i])) {
          if (i === arg.length - 1 && arg[i] !== "S" && !(sub === "commit" && arg[i] === "u")) at += 1;
          break; // remaining characters are this option's value (-amn means -a -m n)
        }
      }
    }
  }
  return null;
}

const GH_MERGE = "gh pr merge";
/** gh's own PR merge (#375): `gh [-R repo] pr [-R repo] merge …`, `gh api` with a PUT to `…/pulls/<n>/merge` or a graphql
 *  merge mutation, and an alias that merges (`gh alias set mm 'pr merge'`: its later use cannot be seen). */
function ghMerge(args) {
  const pastRepo = (at) => {
    while (/^(?:-R|--repo)$/.test(args[at] || "") || /^(?:-R.|--repo=)/.test(args[at] || "")) at += /^(?:-R|--repo)$/.test(args[at]) ? 2 : 1;
    return at;
  };
  const at = pastRepo(0);
  if (args[at] === "pr") return args[pastRepo(at + 1)] === "merge";
  if (args[at] === "alias") return args[at + 1] === "import" || (args[at + 1] === "set" && args.slice(at + 2).some((arg) => /\bmerge\b/i.test(arg)));
  if (args[at] !== "api") return false;
  const rest = args.slice(at + 1);
  if (rest.some((arg) => /(?:^|\/)graphql$/i.test(arg))) return rest.some((arg) => /\b(?:mergePullRequest|enablePullRequestAutoMerge)\b/.test(arg));
  const put = rest.some((arg, i) => /^(?:-X=?|--method=)put$/i.test(arg) || (/^(?:-X|--method)$/.test(arg) && /^put$/i.test(rest[i + 1] || "")));
  return put && rest.some((arg) => /(?:^|\/)pulls\/[^/?\s]+\/merge\/?(?:\?|$)/.test(arg));
}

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

/** Inspect simple commands, recursively inspecting only shell command arguments (never arbitrary quoted data).
 *  Known limits (#375, the spec's value 1): pwsh -EncodedCommand, Start-Process -ArgumentList, env -S, a graphql query
 *  read from a file (-F query=@f), node -e child_process, curl with a gh token, wsl, a script written now and run later. */
function refusal(command, inherited = new Set(), agent = false) {
  const raw = rawRefusal(command, agent);
  if (raw) return raw;
  const environment = new Set(inherited);
  for (const item of parse(command, { redirects: true })) {
    const words = [];
    for (let i = 0; i < item.words.length; i += 1) {
      const word = item.words[i];
      if (word.redirect) {
        const target = item.words[++i]?.text;
        if (approvals(target)) return target;
      } else if (word.text !== "{" && word.text !== "}") words.push(word.text); // a script block's braces
    }
    if (words[0]?.startsWith("{")) words[0] = words[0].slice(1); // glued braces: `{gh pr merge 1}`
    if (words.at(-1)?.endsWith("}")) words[words.length - 1] = words.at(-1).slice(0, -1);
    if (words[0] === "") words.shift();
    const setter = /^\$env:(GIT_CONFIG_PARAMETERS|GIT_CONFIG_COUNT)(?:=|$)/i.exec(words[0] || "");
    if (setter && (words[0].includes("=") || words[1] === "=")) {
      environment.add(setter[1].toUpperCase());
      continue;
    }
    let at = 0;
    const callEnv = new Set(environment);
    while (at < words.length && (PREFIXES.has(words[at].toLowerCase()) || RUNNERS.has(words[at].toLowerCase()) || /^(?:\$env:)?[A-Za-z_]\w*=/.test(words[at]))) {
      const runner = words[at].toLowerCase(), values = RUNNERS.get(runner);
      if (values) {
        for (at += 1; /^-/.test(words[at] || ""); at += 1) if (values.has(POWERSHELL.has(runner) ? words[at].toLowerCase() : words[at])) at += 1;
        if (runner === "timeout" && /^\d/.test(words[at] || "")) at += 1;
        continue;
      }
      const key = configEnv(words[at++]);
      if (key) callEnv.add(key.toUpperCase());
    }
    const name = program(words[at++]); // `env` is a runner; its VAR=value words are read above
    const args = words.slice(at);
    // Environment setters in an earlier simple command also apply to the subsequent git call.
    if (!name) { for (const key of callEnv) environment.add(key); continue; }
    if (name === "export" || name === "set") {
      for (const arg of args) { const key = configEnv(arg); if (key) environment.add(key.toUpperCase()); }
    }
    if (["bash", "sh", "pwsh", "powershell"].includes(name)) {
      const posix = name === "bash" || name === "sh";
      const flag = args.findIndex((arg) => posix ? /^-[a-z]*c[a-z]*$/.test(arg) : /^-(?:command|c)$/i.test(arg));
      if (flag >= 0 && args[flag + 1]) {
        const nested = refusal(posix ? args[flag + 1] : args.slice(flag + 1).join(" "), callEnv, agent);
        if (nested) return nested;
      }
    }
    const run = name === "cmd" ? args.findIndex((arg) => /^\/[ckr]/i.test(arg)) : -1; // `/c x`, `/k x`, a glued `/c"x"`
    const shellText = run >= 0 ? [args[run].slice(2), ...args.slice(run + 1)].join(" ")
      : ["iex", "invoke-expression"].includes(name) ? args.slice(/^-command$/i.test(args[0] || "") ? 1 : 0).join(" ") : null;
    if (shellText !== null) {
      const nested = refusal(shellText, callEnv, agent);
      if (nested) return nested;
    }
    if (agent && setup(name, args)) return SETUP;
    if (name === "gh" && ghMerge(args)) return GH_MERGE;
    if (name === "git") {
      if (callEnv.size) return [...callEnv][0];
      const flag = gitFlag(args);
      if (flag) return flag;
    }
    const target = writeTarget(name, args);
    if (target) return target;
  }
  return null;
}

function main() {
  let input;
  try { input = JSON.parse(fs.readFileSync(0, "utf8") || "{}"); } catch { return 0; }
  const agent = Boolean(input.agent_id);
  const reason = refusal(input.tool_input?.command, new Set(), agent) || refusal(plain(input.tool_input?.command), new Set(), agent);
  if (!reason) return 0;
  if (reason === SETUP) {
    process.stderr.write("Blocked: a subagent never runs trickster setup (it widens the allow list), and its trickster subcommand is a plain word as written: ask the owner to run setup.\n");
    return 2;
  }
  if (reason === STASH) {
    process.stderr.write("Blocked: git stash is shared by every worktree: commit WIP on your own branch instead.\n");
    return 2;
  }
  if (reason === OUTPUT) {
    process.stderr.write("Blocked: git --output writes a file at any path: let the command print to the terminal instead.\n");
    return 2;
  }
  if (reason === GH_MERGE) {
    process.stderr.write("Blocked: gh's own PR merge skips the merge gate: use `trickster merge <pr>` (or `trickster merge --train`).\n");
    return 2;
  }
  process.stderr.write(`Blocked: ${reason} skips git hooks or writes the approvals file. Use the normal git hooks and the chat approval step.\n`);
  return 2;
}

if (require.main === module) process.exitCode = main();
module.exports = { refusal };
