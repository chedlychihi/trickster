#!/usr/bin/env node
// PreToolUse (Bash / PowerShell): refuse hook skips, gh's own PR merge and approvals-file writes, never message or file contents.
// parse keeps quoted words and shell commands apart; its opt-in redirect tokens retain the operator's meaning.
// Exit 2 blocks with the flag or target on stderr; unreadable input passes, like the other plugin hooks.
const fs = require("node:fs");
const { parse } = require("./shell-traps");
const { PREFIXES, POWERSHELL, RUNNERS, GLOBAL_VALUES, OUTPUT, SETUP, program, plain, pastOptions, rawRefusal, unwrap, xargsReplace } = require("./git-flags-parse");

const GUARDED = new Set(["commit", "push", "merge", "rebase", "am", "cherry-pick"]);
const VALUES = {
  commit: ["mFCctUSu", "message file reuse-message reedit-message template author date cleanup fixup squash trailer pathspec-from-file untracked-files gpg-sign unified"],
  push: ["o", "repo receive-pack exec push-option"],
  merge: ["mFsXS", "message file strategy strategy-option into-name cleanup gpg-sign"],
  rebase: ["xsXS", "onto exec strategy strategy-option empty whitespace gpg-sign"],
  am: ["dpC", "patch-format directory whitespace include exclude"],
  "cherry-pick": ["mXS", "mainline strategy strategy-option cleanup gpg-sign"],
};
const approvals = (text) => /(?:^|[\\/])approvals\.json$/i.test(text || "");
const hooksPath = (text) => /^core\.hookspath(?:=|$)/i.test(text || "");
const configEnv = (text) => /^(?:\$env:)?(GIT_CONFIG_PARAMETERS|GIT_CONFIG_COUNT)=/i.exec(text || "")?.[1];
const OPTIONAL = new Set(["untracked-files", "gpg-sign"]);
const STASH = "git stash";
const XARGS = "xargs";
const ESCAPED = "escaped";
const output = (arg) => arg.split("=")[0] === OUTPUT;
function setup(name, args) {
  if (/^trickster(?:\.cmd|\.ps1)?$/.test(name)) return args[0] === "setup";
  if (!["node", "npx", "npm", "pnpm", "yarn", "bunx"].includes(name)) return false;
  const words = args.filter((arg) => arg !== "--"); // `npm exec trickster -- setup`; node's option values are skipped too
  return words.some((arg, at) => /trickster/i.test(arg) && words[at + 1] === "setup");
}

/** Find the subcommand past git's global options, checking config overrides as we go; through xargs (#388), which
 *  appends words read from stdin, a hook-guarded subcommand's flags cannot be seen; #391: nor a missing or config
 *  subcommand, nor one or a global option -I can replace (xargs: its replace strings, null without xargs). */
function gitFlag(args, xargs = null) {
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
  if (/[\\`]/.test(sub || "")) return ESCAPED; // #391: odd input is refused, not guessed
  const fed = xargs && (!/^[a-z][a-z-]*$/.test(sub || "") || args.slice(0, at).some((arg) => xargs.some((text) => arg.includes(text))));
  if (sub === "config") return args.slice(at).some(hooksPath) ? "core.hooksPath" : xargs ? XARGS : null;
  if (fed) return XARGS;
  if (sub === "stash") return STASH; // every form: the stash list is shared by every worktree
  // any position, `--` included: with --no-index, `-G --` takes `--` as its value and later words are options again
  if (args.slice(at).some(output)) return OUTPUT;
  if (!GUARDED.has(sub)) return null;
  const [shortValues, longValues] = VALUES[sub];
  const takesLong = new Set(longValues.split(" "));
  for (; at < args.length; at += 1) {
    const arg = args[at];
    if (arg === "--") break; // later words are paths, even when they look like flags
    if (/^-[^=]*[\\`]/.test(arg)) return ESCAPED;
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
  return xargs ? XARGS : null; // a flag seen as written is named first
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
 *  Known limits (#375, the spec's value 1; #391's open list): pwsh -EncodedCommand, Start-Process -ArgumentList, env -S, a graphql query
 *  read from a file (-F query=@f), node -e child_process, curl with a gh token, wsl, a script written now and run later. */
function refusal(command, inherited = new Set(), agent = false, powershell = false) {
  const raw = rawRefusal(command, agent, powershell);
  if (raw) return raw;
  const environment = new Set(inherited);
  for (const item of parse(command, { redirects: true, powershell })) {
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
    let xargs = null;
    const callEnv = new Set(environment);
    const addKey = (word) => { const key = configEnv(word); if (key) callEnv.add(key.toUpperCase()); };
    while (at < words.length) {
      const inner = words.length - unwrap(words.slice(at)).length; // #388: env's VAR=val words still count
      if (inner > at) {
        words.slice(at, inner).forEach(addKey);
        const replace = xargsReplace(words.slice(at, inner));
        if (replace) xargs = [...(xargs || []), ...replace];
        at = inner;
        continue;
      }
      if (!(PREFIXES.has(words[at].toLowerCase()) || RUNNERS.has(program(words[at])) || /^(?:\$env:)?[A-Za-z_]\w*=/.test(words[at]))) break;
      const runner = program(words[at]), values = RUNNERS.get(runner);
      if (values) {
        at = pastOptions(words, at + 1, values, POWERSHELL.has(runner)).at;
        continue;
      }
      addKey(words[at++]);
    }
    const name = program(words[at++]);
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
        const nested = refusal(posix ? args[flag + 1] : args.slice(flag + 1).join(" "), callEnv, agent, !posix);
        if (nested) return nested;
      }
    }
    const run = name === "cmd" ? args.findIndex((arg) => /^\/[ckr]/i.test(arg)) : -1; // `/c x`, `/k x`, a glued `/c"x"`
    const shellText = run >= 0 ? [args[run].slice(2), ...args.slice(run + 1)].join(" ")
      : ["iex", "invoke-expression"].includes(name) ? args.slice(/^-command$/i.test(args[0] || "") ? 1 : 0).join(" ") : null;
    if (shellText !== null) {
      const nested = refusal(shellText, callEnv, agent, name === "cmd" ? powershell : true);
      if (nested) return nested;
    }
    if (agent && setup(name, args)) return SETUP;
    if (name === "gh" && ghMerge(args)) return GH_MERGE;
    if (name === "git") {
      if (callEnv.size) return [...callEnv][0];
      const flag = gitFlag(args, xargs);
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
  const agent = Boolean(input?.agent_id);
  // #388: PowerShell's escape is the backtick, never the backslash; no or an unknown tool_name gets both readings
  const tool = String(input?.tool_name || "");
  const readings = /^powershell$/i.test(tool) ? [true] : /^bash$/i.test(tool) ? [false] : [false, true];
  // #391: a lone CR ends a PowerShell statement; the blanks PowerShell splits words on are spaces (quoted text stays)
  const command = String(input?.tool_input?.command ?? "").replace(/\r(?!\n)/g, "\n")
    .replace(/[\f\v\u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]/g, " ");
  let reason = null;
  for (const powershell of readings) {
    reason = reason || refusal(command, new Set(), agent, powershell) || refusal(plain(command, powershell), new Set(), agent, powershell);
  }
  if (!reason) return 0;
  if (reason === XARGS) {
    process.stderr.write("Blocked: xargs appends words read from stdin to git (its subcommand, config, or commit, push, merge, rebase, am or cherry-pick), so their hook-skip flags cannot be checked: write the git command out.\n");
    return 2;
  }
  if (reason === ESCAPED) {
    process.stderr.write("Blocked: a git subcommand or commit/push/merge flag written with an escape (\\ or `) cannot be checked and may hide one that skips git hooks: write it plainly.\n");
    return 2;
  }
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
