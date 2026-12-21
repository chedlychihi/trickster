#!/usr/bin/env node
/// Hook PreToolUse (Bash / PowerShell / Monitor; Write / Edit: the .git/config path only, #448), #313 part 3: a subagent never forces a fact. Two layers (owner 29-11):
// 1. Call log: every Bash, PowerShell and Monitor call of a trickster project is appended to <state>/hook-calls.jsonl with
//    its agent (agent_type, else agent_id; null for the main conversation), the last 200 kept (scripts/story/call-log.js).
//    The story CLI asks who called it: the latest call in the 30 s before its start whose text holds its own command, id,
//    kind and flags decides; with none matching, any agent call in the window refuses. It refuses `story fact ... --force`,
//    `story fact ... look-ok` and `story set ... --force` for an agent. Nothing is rewritten (a rewritten command broke the
//    user's allow rules). Limits (call-log.js): it errs toward refusing the main conversation for 30 s after an agent's
//    call; an agent whose command reaches the CLI after the window passes; a main call with the same words, logged later,
//    clears an agent's; the log is writable by an agent's shell (a command naming it is refused here, no more). Monitor's
//    input is read from tool_input.command, else from every string field (the field is not documented).
// 2. Text layer: a command part holding `story fact|set` with `--force`, `look-ok` after `fact`, `story undo|restore` (#376),
//    `story retro close` (#395), a write of tracks or plan notes (#698) or `story answer` (#84), typed by a subagent (the
//    input carries agent_id), is refused (exit 2). It matches words after dropping quotes, escape characters and empty
//    $() / ${...}; the launcher is not matched. A leading echo is text, unless the part holds a backtick or a parenthesis.
//    Limits: variables, splatting and command substitution inside a word (the call log covers them). A commit message
//    quoting the words is refused too (accepted).
//    Switch part D: a subagent's command naming awayEndedAt, `traps flush` (or `traps $var`), .git/config, a git config of
//    trickster.mode, awayUntil or work (#813), `trickster work <anything>` but a bare print, or `--remove-section trickster`
//    is refused, raw or normalised. Limits: a script file, `node -e` building the words, a key built at run time, another
//    tool writing .git/config; `traps flush` also asks the call log (scripts/lib/traps.js).
//    #448: awayStarted joins the mode keys; on Write|Edit a subagent's file_path naming .git/config is refused.
// #420 Part 1: a subagent's write to runs.jsonl or checks.json is refused (redirect, tee, copy, move, writing cmdlet, sed -i).
//    Limits: a variable holding the path, `node -e`, a .NET call, Write and Edit; the merge gate re-runs the base's lanes.
// #749: a call naming profile.json, approvals.json, switches.json or .git/trickster is refused unless a reader (cat, grep,
//    Get-Content ...) starts it; limits: a name built at run time, a script file or a variable (the sloppy-agent limit).
// #957: a subagent writing a repository variable with `gh` (`variable set|delete`, an `api` write on `.../variables`) or typing `profile --ci` is refused.
// #1113: a subagent never ends a story or writes trickster's own story files (scripts/hooks/agent-verbs.js).
// Anything else passes and a failure never blocks. Tests: test/journeys/story-facts-by-tool.test.js.
const fs = require("node:fs");
const { loadConfig } = require("../lib/config");
const path = require("node:path");
const { stateDir, gitCommonDir } = require("../lib/main-checkout");
const { logCall, storyText, verdictText } = require("../story/call-log");
const { commandRefusal, fileRefusal, resolved } = require("./agent-verbs");

// #1028 R1 (docs/specs/punch-list-speed.md): does a command run the Codex review? The WHOLE command is read, never its first word; fails closed.
//  1. The two words in order outside quoted text (quotes, ^, backslashes, dollar-quote dropped) are refused, so are a variable-built first word and an unbalanced quote.
//  2. The words only inside a quoted string or heredoc body are text and pass, unless a runner could run them (RUNNER, git exec forms, gh config, rg --pre, find -exec) or they sit in $(, backticks, <(.
//  Limits: a script file written and run later; a variable that builds the second word.
const QUOTED = /"(?:\\[\s\S]|[^"\\])*"|'[^']*'/g;
const HAS = /\bcodex\b[\s\S]*\breview\b/i;
const RUNNER = /^(?:sh|bash|zsh|dash|ksh|cmd|powershell|pwsh|iex|invoke-expression|xargs|eval|env|time|nohup|start|call|exec|command|source|sed|awk|perl|ruby|python3?|ssh|timeout|watch)$/;
const GIT_EXEC = /(?:^|\s)(?:-x|-u|-O\S*|-c(?=\s|$)|-c\w+\.\S*=|--exec(?:-path)?\b|--extcmd|--upload-pack|--receive-pack|--[\w-]*-filter\b|--open-files-in-pager)|\b(?:foreach|filter-branch|difftool|mergetool|config|bisect\s+run)\b/;
const GH_EXEC = /\b(?:config|alias|extension|ext)\b/;

/** the first word of a part: env assignments, `!`, `&`, a path and .exe dropped; lower case */
const firstWord = (part) => ((part.replace(/^[\s!&]+/, "").split(/\s+/).find((one) => !/^\w+=/.test(one)) || "").split(/[\\/]/).pop().replace(/\.exe$/i, "").toLowerCase());

/** the words in order, a backslash dropped (co\dex) or read as a path separator (C:\x\codex.exe) */
const has = (one) => HAS.test(one.replace(/[`\\]/g, "")) || HAS.test(one.replace(/[`\\]/g, "/"));

/** True when the command (or a heredoc in it) would run, or may run, `codex review` */
function codexReview(command) {
  let text = String(command || "").replace(/\\\r?\n|`\r?\n/g, " ").replace(/\^/g, "");
  const bare = text.replace(/[$'"\\`]/g, "");
  if (!/review/i.test(bare) || !/codex/i.test(bare)) return false; // both words (quotes and escapes dropped) must be there
  // a heredoc body is quoted text (a runner reading it is caught below); it is cut out so a message built by $(cat <<EOF) passes
  text = text.replace(/(<<-?\s*(['"]?)([\w-]+)\2)([^\n]*)\n[\s\S]*?\n[ \t]*\3[ \t]*(?=\n|$|\))/g, (all, head, q, id, rest) => `${head}${rest} Q`);
  if (/\$['"]/.test(text)) return true; // $'..' builds words at run time
  if (/(?:\$\(|[<>]\(|`)[^)`]*codex[^)`]*review/i.test(text)) return true; // command substitution holds the words
  // every quoted string: kept (metacharacters flattened) as text, or masked when it holds the words alone
  const open = text.replace(QUOTED, (one) => (has(one) ? "Q" : one.slice(1, -1).replace(/["']/g, "").replace(/[&;|<>(){}!\r\n]/g, "_")));
  if (/["']/.test(open)) return true; // unbalanced quotes with the words present
  for (const raw of open.split(/[&;|\r\n]/)) {
    const word = firstWord(raw);
    if (word === "echo") continue; // echo's own words are text; a pipe into a runner is the next part
    if (has(raw) || (/^[$%]/.test(word) && /\breview\b/i.test(raw))) return true;
  }
  // a runner or exec form anywhere in the command (all quoted text blanked) could run quoted words
  for (const part of text.replace(QUOTED, '""').replace(/[`\\]/g, "").split(/[&;|(){}\r\n]/)) {
    const word = firstWord(part);
    if (RUNNER.test(word) || (word === "node" && (/\s(?:-e|-p|-r|--eval|--print|--require)\b/.test(part) || !/\s\S/.test(part.trim().replace(/^\S+/, "")))) || (word === "git" && GIT_EXEC.test(part))
      || (word === "gh" && GH_EXEC.test(part)) || (/^(?:rg|ripgrep)$/.test(word) && /--pre(?:=|\s|$)|--hostname-bin/.test(part)) || (word === "find" && /\s-(?:exec|execdir|ok|okdir)\b/.test(part))) return true;
  }
  return false;
}
const FACT = /\bstory\s+(fact|set)\b([^\n]*)/i;

/** The shell text of a call: `command`, else (a Monitor call: its field is not documented) every string field */
const commandOf = (toolInput) => (typeof toolInput?.command === "string" ? toolInput.command : Object.values(toolInput || {}).filter((one) => typeof one === "string").join("\n"));

/** The refusal for a command a subagent typed, or null */
function refusal(command, { cwd = process.cwd(), at = cwd, tool } = {}) {
  if (/hook-calls/i.test(String(command || ""))) return "the call log is the hook's: a subagent never writes it; ask the owner";
  // the dashboard's key opens its owner-only routes (Undo last move, Look OK): a subagent never reads or sends it, never asks for a link
  // or a new key (#376, #900); the main conversation may run `--link --print` when the owner asks
  // the key file by its own name only (not a spec, a test, a branch or a source that holds the words), after line continuations are joined
  const keyText = String(command || "").replace(/\\\r?\n|`\r?\n/g, "");
  if (/dashboard\.json|x-trickster-token|(?<![\w.-])dashboard-key(?![\w.-])|\bdashboard\b[^\n;&|]*--(?:link|new-key)\b/i.test(keyText)) return "the dashboard's start token is the owner's: a subagent never reads or sends it; ask the owner";
  // raw and with quotes, escapes and empty $() / ${…} dropped (`traps "flush"`, `fl''ush`, `"trickster.away""EndedAt"`); a
  // variable as the traps command (`traps $T`) is refused; the mode keys would dissolve the marker (switch part D, item 6)
  const text = String(command || "");
  if ([text, text.replace(/["']/g, "").replace(/\$\(\)|\$\{[^}]*\}/g, "").replace(/\\|`/g, "")].some((one) => /awayEndedAt|traps\s+(?:flush|\$)|\.git[\\/]config|\bconfig\b.*\btrickster\.(?:mode|awayUntil|awayStarted|work|builderCheckOn)\b|--(?:remove|rename)-section\s+trickster\b/i.test(one))) return "Away's end marker, its mode keys, the traps flush and the git config are the owner's: a subagent never touches them (switch part D); ask the owner";
  // a line continuation (\ or PowerShell's backtick, then a newline) joins the lines; CR separates statements in PowerShell
  const joined = String(command || "").replace(/\\\r?\n|`\r?\n/g, " ");
  // #420 Part 1: the runs log and the saved greens are the checks' own: a redirect or tee into one, or a writing command naming one
  const NAMED = /runs\.jsonl|checks\.json/i;
  const WRITER = /(?<![-\w])(?:cp|mv|copy|move|ren|rename|rm|del|truncate|dd|install|ln|set-content|add-content|out-file|copy-item|move-item|rename-item|remove-item|clear-content|new-item|sc|ac|ni|mi|cpi|xcopy|robocopy)\b/i;
  if (/(?:>>?|\btee\b(?:\s+-\w+)*)\s*(?:"[^"]*|'[^']*|[^\s|;&]*)(?:runs\.jsonl|checks\.json)/i.test(joined) || joined.split(/[;|\r\n]|&&/).some((one) => NAMED.test(one) && (WRITER.test(one) || /\bsed\b.*\s(?:-[a-z]*i|--in-place)/i.test(one)))) return "the runs log and the saved checks are the check's own: a subagent never writes runs.jsonl or checks.json; run `trickster check` to record a result";
  // #749, #750: the owner's proof files and the trust folder: a call naming one needs a reader first (scripts/hooks/trust-guard.js)
  const trust = require("./trust-guard").refusal(joined);
  if (trust) return trust;
  // #957: the repository variable says which systems CI runs: writing it straight with gh is writing `trickster profile --ci`
  const bare = joined.replace(/["']/g, "").replace(/\$\(\)|\$\{[^}]*\}/g, "").replace(/\\|`/g, "");
  const write = /(?:^|\s)(?:-[a-zA-Z]*[fF]|--field|--raw-field|--input)|(?:-X|--method)[=\s]*(?:POST|PATCH|PUT|DELETE)/i;
  if (bare.split(/[;|\r\n]|&&/).some((one) => /\bgh(?:\.exe)?\b.*\bvariable\s+(?:set|delete|remove)\b/i.test(one)
    || (/\bgh(?:\.exe)?\b.*\bapi\b/i.test(one) && /variables/i.test(one) && write.test(one)))) return "only the owner changes a repository variable: CI's systems are set with trickster profile --ci; ask the owner";
  if (codexReview(command)) return "codex review runs only in the main conversation or a terminal: a subagent never chooses the Codex on PATH";
  for (const raw of joined.split(/[&;|\r\n]/)) {
    const part = raw.replace(/["']/g, "").replace(/\$\(\)|\$\{[^}]*\}/g, "").replace(/\\|`/g, "");
    const found = FACT.exec(part);
    if (/^\s*echo\b/.test(raw) && !/[`(]/.test(raw)) continue;
    const note = /\bstory\s+log\s+(\S+)\b[^\n]*\s--kind\s+note(?:\s|$)/i.exec(part);
    if (note && require("../story/list-notes").punchTarget(note[1], cwd)) return 'punch-list notes are filed by trickster verdict with --low "<file>: <text>"; a subagent never types them with story log';
    if (/\bstory\s+batch\s+(?:set|add|remove|order|done|clear)\b/i.test(part) || /\bstory\s+card\s+brief\b[^\n]*\s--outside(?:=|\s|$)/i.test(part)) return "only the main conversation chooses batch work or an outside start: report it in your hand-off";
    const profile = /trickster(?:\.(?:exe|cmd|ps1|js))?\s+profile(?=\s|$)(.*)/i.exec(part);
    if (profile) {
      const words = profile[1].trim().split(/\s+/).filter(Boolean);
      let choice = null;
      for (let at = 0; at < words.length; at++) {
        if (words[at] === "--story") { at++; continue; }
        if (words[at] === "--clear" || !words[at].startsWith("--")) { choice = words[at]; break; }
      }
      if (words.some((one) => /^--ci(?:=|$)/.test(one))) return "only the owner chooses which systems CI runs: an agent may only print; ask the owner to run it";
      if (words.includes("--clear") || (choice && choice !== "strict")) return "only the owner chooses a profile: an agent may only print or choose strict; ask the owner to run it";
    }
    if (/trickster(?:\.(?:exe|cmd|ps1|js))?\s+(?:set|unset)(?=\s|$)/i.test(part)) return "only the owner changes clone settings: an agent may only print them; ask the owner to run it";
    const sw = /trickster(?:\.(?:exe|cmd|ps1|js))?\s+switch(?=\s|$)(.*)/i.exec(part);
    if (sw) { // printing (no value) passes; a value or --clear sets
      const words = sw[1].trim().split(/\s+/).filter(Boolean);
      if (words.length > 1 || words[0]?.startsWith("--")) return "only the owner sets a switch: an agent may only print it; ask the owner to run it";
    }
    const work = /trickster(?:\.(?:exe|cmd|ps1|js))?\s+work(?=\s|$)(.*)/i.exec(part); // #813: printing passes; a profile or --away sets
    if (work && work[1].trim()) return "only the owner chooses the work profile and away: an agent may only print it; ask the owner to run it";
    if (/\bstory\s+retro\s+close\b/i.test(part)) return "a subagent never closes the retro's problems: only the main conversation does (#395); name the problem in your hand-off";
    if (/\bstory\s+(undo|restore|reopen)\b/i.test(part)) return "a subagent never undoes a move, restores the story list or reopens a story: only the main conversation does (#376); say in your hand-off what to undo, restore or reopen";
    if (/\bstory\s+refact\b/i.test(part)) return "a subagent never runs story refact: only the main conversation records a refused fact line again; say in your hand-off that the line is true";
    if (/\bstory\s+hold\b[^\n]*\s--still-true(?:=|\s|$)/i.test(part)) return "Still true is the owner's answer to a wait, recorded by the main conversation: name the wait in your hand-off";
    if (/\bstory\s+notes\b[^\n]*\s--take(?:=|\s|$)/i.test(part)) return "Taking a punch-list note is the main conversation's: the owner picks it; name the note in your hand-off";
    if (/\bstory\s+triage\b[^\n]*\s--track(?:=|\s|$)/i.test(part)) return "Tracks and plan notes are the owner's: report it in your hand-off";
    if (/\bstory\s+(?:track\s+(?:add|set|order|move|remove|retire|decline|keep)|status\s+(?:need|step)|triage\s+(?:pack|check|apply|undo)|set\b[^\n]*\s--parent\b)\b/i.test(part)) return "Tracks and plan notes are the owner's: report it in your hand-off";
    // the owner answers a question (the round-cap one decides a story's fate, #84 Part 0): a subagent never does
    if (/\bstory\s+spec-ready\b[^\n]*--(?:agreed|unattended|still-right)\b/i.test(part)) return "the owner's yes to a spec is the main conversation's to write down (trickster story spec-ready --agreed): say in your hand-off that the Q&A round is done";
    if (/\btrickster(?:\.(?:exe|cmd|ps1|js))?\s+lanes\b/i.test(part)) return "only the main conversation shows the lanes to the owner (trickster lanes --unapproved): report the unapproved list in your hand-off"; // #972
    if (/\bstory\s+look-shown\b/i.test(part)) return "a subagent never says the pictures were shown: only the main conversation runs story look-shown, when it puts them before the owner";
    if (/\bstory\s+answer\b/i.test(part)) return "a subagent never answers a question: the owner does (trickster story answer); put the question in your hand-off";
    if (!found) continue;
    if (/(^|\s)--force\b/.test(part)) return "a subagent never forces: only the main conversation repairs a record, with story fact|set … --force; report the wrong fact in your hand-off";
    if (found[1].toLowerCase() === "fact" && found[2].split(/[\s&<>|;()]+/).includes("look-ok")) return "look-ok is the owner's fact: a subagent never records it; leave it to the owner";
  }
  return commandRefusal(command, { root: cwd, cwd: at, tool });
}

/** Does a Write|Edit path name the clone's .git/config or config.lock? Resolved against the real git common dir (#448 review); the literal text still counts when git or the path cannot be read */
function isGitConfig(file, cwd) {
  const text = String(file || "");
  if (/\.git[\\/]+config(\.lock)?$/i.test(text.trim())) return true;
  try {
    const same = (one) => (process.platform === "win32" ? one.toLowerCase() : one);
    const full = resolved(text, cwd);
    return /^config(\.lock)?$/.test(same(path.basename(full))) && same(path.dirname(full)) === same(fs.realpathSync.native(gitCommonDir(cwd).trim()));
  } catch { return false; }
}

/** The trust file a Write|Edit path names: profile.json or approvals.json in the trust folder (spec check-profiles, Owner proof); null otherwise */
function trustFile(file, cwd, real = fs.realpathSync.native) {
  try {
    // one canonical name, lower case on every platform (APFS, NTFS): an NTFS stream (`name::$DATA`, `name:x`) and trailing dots or spaces cut
    const clean = (one) => one.toLowerCase().replace(/:.*$/s, "").replace(/[. ]+$/, "");
    const full = path.resolve(cwd, String(file || ""));
    // the trust folder is found from the path alone: <git dir>/trickster, never the caller's cwd
    const dir = resolved(path.dirname(full), cwd);
    const git = path.dirname(dir);
    if (clean(path.basename(dir)) !== "trickster" || !fs.existsSync(path.join(git, "HEAD")) || !fs.existsSync(path.join(git, "objects"))) return null;
    // the typed name, and the file's real name when it exists (an 8.3 short name, a case alias); a stream path throws: the typed name stays
    const names = [clean(path.basename(full))];
    try { names.push(clean(path.basename(real(full)))); } catch { /* not an existing file */ }
    return names.find((name) => /^(profile|approvals|switches|lanes-shown|settings)\.json$/.test(name)) || null;
  } catch { return null; }
}

/** The call appended to the project's log (never in a project without trickster.config.json); never throws */
function record(input) {
  try {
    const root = process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();
    const config = loadConfig(root);
    if (!config) return;
    const dir = stateDir(root, { config });
    // R4 (#1123): a resumed agent's call has an id and no type: its role is its agents-active entry's
    const roleOfId = () => { try { return JSON.parse(fs.readFileSync(path.join(dir, "agents-active.json"), "utf8")).find((one) => one.agentId === input.agent_id)?.role || ""; } catch { return ""; } };
    const agent = input.agent_id ? (String(input.agent_type || roleOfId()).replace(/^[\w.-]+:/, "") || String(input.agent_id)) : null;
    if (dir) logCall(dir, { agent, agentId: input.agent_id ? String(input.agent_id) : null, cwd: input.cwd || root, cmd: storyText(commandOf(input.tool_input), (ref) => require("../story/list-notes").punchTarget(ref, root)), verdict: verdictText(commandOf(input.tool_input)), run: input.agent_id ? require("../story/agent-pulse").runText(commandOf(input.tool_input)) : null }); // #983: what the agent waits on
  } catch { /* a bad config or no git checkout: nothing to log */ }
}

function main() {
  let input;
  try { input = JSON.parse(fs.readFileSync(0, "utf8") || "{}"); } catch { return 0; }
  if (!input || typeof input !== "object") return 0;
  // Write|Edit: only the path counts (#448); never logged, the call log is the shell's
  if (["Write", "Edit"].includes(input.tool_name)) {
    if (input.agent_id && isGitConfig(input.tool_input?.file_path, input.cwd || process.env.CLAUDE_PROJECT_DIR || process.cwd())) {
      process.stderr.write("Blocked: the git config holds Away's mode keys and end marker, the owner's: a subagent never writes .git/config.\n");
      return 2;
    }
    const trust = trustFile(input.tool_input?.file_path, input.cwd || process.env.CLAUDE_PROJECT_DIR || process.cwd());
    if (trust) { // every caller: the owner's Allow prompt proves consent, a file tool skips it
      process.stderr.write(`Blocked: ${trust} skips git hooks or writes a trust file. Use the normal git hooks and Claude Code's Allow prompt.\n`);
      return 2;
    }
    const story = input.agent_id && fileRefusal(input.tool_input?.file_path, { root: process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd(), cwd: input.cwd });
    if (story) {
      process.stderr.write(`Blocked: ${story}.\n`);
      return 2;
    }
    return 0;
  }
  // the pure text check first: a slow git or config step must never let a refused command through
  const command = commandOf(input.tool_input);
  // #972: the lane approval hook reads the owner's own message; a shell call naming it could feed it one, main conversation included
  const feed = /lane-ok-chat/i.test(command) ? "lane-ok-chat is run by Claude Code on the owner's own message: a shell call never runs it; the owner approves in chat (trickster lanes --unapproved, then \"approve lanes\")"
    : /switch-chat/i.test(command) ? "switch-chat is run by Claude Code on the owner's own message: a shell call never runs it; type \"auto merge on\" in chat" : null;
  // #756: the shell fills a variable in before the CLI runs, so the CLI cannot see an owner verb's value: refused for every caller
  const literal = /\btrickster(?:\.(?:exe|cmd|ps1|js))?\s+(?:switch|profile|work|story\s+(?:set|sweep\s+apply|fact\b[^\n;&|]*--force)|traps\s+flush)\b[^\n;&|]*\$/i.test(command.replace(/'[^']*'/g, "''"))
    ? "an owner command holds a variable the shell fills in later: run it with the literal value" : null;
  const why = feed || literal || (input.agent_id ? refusal(command, { cwd: process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd(), at: input.cwd, tool: input.tool_name }) : null);
  if (why) {
    process.stderr.write(`Blocked: ${why}.\n`);
    try { require("../lib/causes").hookCause(input, "fact-guard", why); } catch { process.stderr.write("cause: could not save the cause record\n"); }
    return 2;
  }
  record(input);
  return 0;
}

if (require.main === module) process.exitCode = main();
module.exports = { refusal, trustFile };
