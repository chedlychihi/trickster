#!/usr/bin/env node
// PreToolUse (Bash / PowerShell): refuse hook skips, gh's own PR merge and trust-file writes, never message or file contents.
// parse keeps quoted words and shell commands apart; its opt-in redirect tokens retain the operator's meaning.
// #391 redesign: a guarded command reached through a runner is refused, never unwrapped
// (git-flags-nest.js); substitution bodies get the plain checks level by level; one time budget, over it refuses.
// Exit 2 blocks with the flag or target on stderr; unreadable input passes, like the other plugin hooks.
const START = performance.now(); // #391: the check's time budget counts from here, the first statement
const fs = require("node:fs");
const { parse } = require("./shell-traps");
const { UNCLEAR, TOO_COMPLEX, PREFIXES, POWERSHELL, RUNNERS, GLOBAL_VALUES, OUTPUT, SETUP, trustFile, clock, program, plain, pastOptions, rawRefusal, tick, unwrapAt, writeTarget, coreConfig, LAUNCHER, detourKey, detourConfig, mainOnly } = require("./git-flags-parse");
const { ENCODED, nesting } = require("./git-flags-nest");
const { withCleaned, pastAssignment } = require("./shell-runs");
const { REF_WRITE, ghRefWrite, storyPush } = require("./story-refs");
clock.start = START;

const GUARDED = new Set(["commit", "push", "merge", "rebase", "am", "cherry-pick"]);
const VALUES = {
  commit: ["mFCctUSu", "message file reuse-message reedit-message template author date cleanup fixup squash trailer pathspec-from-file untracked-files gpg-sign unified"],
  push: ["o", "repo receive-pack exec push-option"],
  merge: ["mFsXS", "message file strategy strategy-option into-name cleanup gpg-sign"],
  rebase: ["xsXS", "onto exec strategy strategy-option empty whitespace gpg-sign"],
  am: ["dpC", "patch-format directory whitespace include exclude"],
  "cherry-pick": ["mXS", "mainline strategy strategy-option cleanup gpg-sign"],
};
const hooksPath = (text) => /^core\.hookspath(?:=|$)/i.test(text || "");
const configEnv = (text) => /^(?:\$env:)?(GIT_CONFIG_PARAMETERS|GIT_CONFIG_COUNT)=/i.exec(text || "")?.[1];
const OPTIONAL = new Set(["untracked-files", "gpg-sign"]);
const STASH = "git stash";
const ESCAPED = "escaped";
const CORE_CONFIG = "git config core";
const DETOUR = "git config detour";
const detours = (text) => detourKey(String(text || "").split("=")[0]);
const output = (arg) => arg.split("=")[0] === OUTPUT;
function setup(name, args) {
  if (LAUNCHER.test(name)) return mainOnly(args);
  if (!["node", "npx", "npm", "pnpm", "yarn", "bunx"].includes(name)) return false;
  const words = args.filter((arg) => arg !== "--"); // `npm exec trickster -- setup`; node's option values are skipped too
  return words.some((arg, at) => /trickster/i.test(arg) && mainOnly(words.slice(at + 1)));
}
/** git's subcommand, past its global options and their values */
function gitSub(args) {
  let at = 0;
  while (at < args.length && args[at].startsWith("-") && args[at] !== "--") at += GLOBAL_VALUES.has(args[at]) ? 2 : 1;
  return args[at];
}

/** Find the subcommand past git's global options, checking config overrides as we go */
function gitFlag(args) {
  let at = 0;
  while (at < args.length && args[at].startsWith("-")) {
    const arg = args[at++];
    if (arg === "--") break;
    if ((arg === "-c" && hooksPath(args[at])) || (/^-c.+/.test(arg) && hooksPath(arg.slice(2))) ||
        (/^--config-env=/.test(arg) && hooksPath(arg.slice(13)))) return "core.hooksPath";
    if ((arg === "-c" || arg === "--config-env") ? detours(args[at]) : /^-c.|^--config-env=/.test(arg) && detours(arg.replace(/^-c|^--config-env=/, ""))) return DETOUR;
    if (GLOBAL_VALUES.has(arg)) {
      if (arg === "--config-env" && hooksPath(args[at])) return "core.hooksPath";
      at += 1;
    }
  }
  const sub = args[at++];
  if (/[\\`]/.test(sub || "")) return ESCAPED; // #391: odd input is refused, not guessed
  if (sub === "config") return args.slice(at).some(hooksPath) ? "core.hooksPath" : coreConfig(args.slice(at)) ? CORE_CONFIG : detourConfig(args.slice(at)) ? DETOUR : null;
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
/** A call the plain checks guard: git commit/push/merge/rebase/am/cherry-pick, stash or config, gh's merge, a subagent's setup */
const guarded = (name, args, agent) => (name === "git" && (GUARDED.has(gitSub(args)) || ["stash", "config"].includes(gitSub(args)))) ||
  (name === "gh" && (ghMerge(args) || (agent && ghRefWrite(args)))) || (agent && setup(name, args));

/** The plain checks of a command line's simple commands (a runner's body is never read here: git-flags-nest.js).
 *  Known limits: docs/specs/git-flags-nested.md. */
function refusal(command, inherited = new Set(), agent = false, powershell = false) {
  const raw = rawRefusal(command, agent, powershell);
  if (raw) return raw;
  const environment = new Set(inherited);
  for (const item of parse(command, { redirects: true, powershell })) {
    tick();
    const words = [];
    for (let i = 0; i < item.words.length; i += 1) {
      const word = item.words[i];
      if (word.redirect) {
        const target = item.words[++i]?.text;
        if (trustFile(target)) return target;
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
    let unclear = -1; // #391: the first wrapper option not exactly known
    const onUnclear = (index) => { if (unclear < 0) unclear = index; };
    const callEnv = new Set(environment);
    const addKey = (word) => { const key = configEnv(word); if (key) callEnv.add(key.toUpperCase()); };
    while (at < words.length) {
      tick();
      const inner = unwrapAt(words, at, onUnclear); // #388: env's VAR=val words still count
      if (inner > at) {
        words.slice(at, inner).forEach(addKey);
        at = inner;
        continue;
      }
      const written = words[at], assigned = pastAssignment(words, at); // #1200: `$o = git …`
      if (assigned !== at || words[at] !== written) { at = assigned; continue; }
      if (!(PREFIXES.has(words[at].toLowerCase()) || RUNNERS.has(program(words[at])) || /^(?:\$env:)?[A-Za-z_]\w*=/.test(words[at]))) break;
      const runner = program(words[at]), values = RUNNERS.get(runner);
      if (values) {
        at = pastOptions(words, at + 1, values, POWERSHELL.has(runner), onUnclear);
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
    if (agent && setup(name, args)) return SETUP;
    if (name === "gh" && agent && ghRefWrite(args)) return REF_WRITE;
    if (name === "gh" && ghMerge(args)) return GH_MERGE;
    if (name === "git") {
      if (storyPush(args)) return REF_WRITE;
      if (callEnv.size) return [...callEnv][0];
      const flag = gitFlag(args);
      if (flag) return flag;
    }
    const target = writeTarget(name, args);
    if (target) return target;
    // a flag seen as written is named first; else an unclear option before a guarded call, in either reading, refuses
    if (unclear >= 0 && (guarded(name, args, agent) || guarded(program(words[unclear + 1]), words.slice(unclear + 2), agent))) return UNCLEAR;
  }
  return null;
}

const MESSAGES = {
  "core.hooksPath": "Blocked: core.hooksPath skips git hooks: use the normal git hooks. To check that the git hooks run, run `trickster doctor --setup`.",
  [CORE_CONFIG]: "Blocked: removing or renaming git's core section, or editing the config file, can switch the git hooks off: set one key with `git config <name> <value>`.",
  [DETOUR]: "Blocked: include and alias settings (and a key holding a backslash or a variable) can switch the git hooks off by a detour: the owner sets them in their own terminal.",
  [REF_WRITE]: "Blocked: story branch refs and merges change only through trickster's merge gate; write the endpoint and GraphQL query as plain text.",
  [TOO_COMPLEX]: "git-flags: command too complex to check within its time budget; run each git command as its own call",
  [ENCODED]: "git-flags: -EncodedCommand can't be checked; run the command as plain text",
  [UNCLEAR]: "git-flags: a wrapper option that is abbreviated or clustered can't be checked and may hide a flag that skips git hooks; write it in full",
  [ESCAPED]: "Blocked: a git subcommand or commit/push/merge flag written with an escape (\\ or `) cannot be checked and may hide one that skips git hooks: write it plainly.",
  [SETUP]: "Blocked: a subagent never runs trickster setup (it widens the allow list) or audit --stories (it writes stories), and its trickster subcommand is a plain word as written: ask the owner to run setup.",
  [STASH]: "Blocked: git stash is shared by every worktree: commit WIP on your own branch instead.",
  [OUTPUT]: "Blocked: git --output writes a file at any path: let the command print to the terminal instead.",
  [GH_MERGE]: "Blocked: gh's own PR merge skips the merge gate: use `trickster merge <pr>` (or `trickster merge --train`).",
};
function message(reason) {
  if (reason.failed) return `git-flags: the check failed (${reason.failed}); split the command`;
  if (reason.word) return `git-flags: ${reason.word} reached through ${reason.runner} can't be checked; run it as a plain command: ${reason.plain || reason.word} …. If it is only text, write it with the Write or Edit tool, not through the shell.`;
  return MESSAGES[reason] || `Blocked: ${reason} skips git hooks or writes a trust file. Use the normal git hooks and Claude Code's Allow prompt.`;
}

/** A saved rule never includes the nested command, a target path, or a parser exception's text. */
function savedRule(reason) {
  if (reason.failed) return "git-flags check failed; split the command";
  if (reason.word) return "a guarded command reached through a runner cannot be checked; run it as a plain command";
  if (MESSAGES[reason]) return MESSAGES[reason];
  return ["--no-verify", "-n", "GIT_CONFIG_PARAMETERS", "GIT_CONFIG_COUNT"].includes(reason)
    ? `${reason} skips git hooks; use the normal git hooks` : "trust-file writes require Claude Code's Allow prompt";
}

/** The first refusal of the line's readings: the nesting rule first, then the plain checks on the line and on each
 *  substitution body; over the budget or a failing check refuses (crash halfway after reading: the spec's Failure modes) */
function check(typed, agent) {
  try {
    const readings = withCleaned(typed), bodies = []; // #1200: and the line as the shell's own rules read it
    for (const [command, powershell] of readings) {
      const found = nesting(command, powershell);
      if (found.refusal) return found.refusal;
      bodies.push(...found.bodies.map((body) => [body, powershell]));
    }
    for (const [command, powershell] of [...readings, ...bodies]) {
      const reason = refusal(command, new Set(), agent, powershell) || refusal(plain(command, powershell), new Set(), agent, powershell);
      if (reason) return reason;
    }
    return null;
  } catch (error) {
    return error.message === TOO_COMPLEX || error instanceof RangeError ? TOO_COMPLEX : { failed: error.message }; // a stack overflow: too deep
  }
}

/** The gate shell-gates runs: { code, message } for a parsed input (null or a non-object passes) */
function gate(input) {
  if (!input || typeof input !== "object") return { code: 0 };
  const agent = Boolean(input?.agent_id);
  // #388: PowerShell's escape is the backtick, never the backslash; no or an unknown tool_name gets both readings
  const tool = String(input?.tool_name || "");
  const shells = /^powershell$/i.test(tool) ? [true] : /^bash$/i.test(tool) ? [false] : [false, true];
  // #391: a lone CR ends a PowerShell statement; the blanks PowerShell splits words on are spaces (quoted text stays).
  // Round 4: Bash keeps them in the word (a stand-in that is no blank); its spaced reading keeps the earlier refusals
  const raw = String(input?.tool_input?.command ?? "");
  const blanks = /[\f\v\u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]/g;
  const spaced = raw.replace(/\r(?!\n)/g, "\n").replace(blanks, " ");
  const kept = raw.replace(/\r(?!\n)/g, "\u0001").replace(blanks, "\u0001");
  const readings = shells.flatMap((powershell) => (powershell ? [spaced] : [kept, spaced]).map((command) => [command, powershell]));
  const reason = check(readings, agent);
  return reason ? { code: 2, message: `${message(reason)}\n`, rule: savedRule(reason) } : { code: 0 };
}

function main() {
  let input;
  try { input = JSON.parse(fs.readFileSync(0, "utf8") || "{}"); } catch { return 0; }
  const result = gate(input);
  if (result.message) process.stderr.write(result.message);
  return result.code;
}

if (require.main === module) process.exitCode = main();
module.exports = { refusal, gate };
