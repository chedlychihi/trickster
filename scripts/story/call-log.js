// The call log (#313 part 3, fix rounds 6-8, owner 29-11): the fact-guard hook (scripts/hooks/fact-guard.js) appends every
// Bash, PowerShell and Monitor call of a project, with the agent that made it (null: the main conversation), to
// <state>/hook-calls.jsonl, one JSON line { at, agent, cwd, cmd }, about the last 200 kept. `cmd` holds only the
// `story fact` / `story set` text of the call (quotes dropped, a few hundred characters), null for any other command.
// The story CLI asks who called it. First, its own call: the latest line in the WINDOW_MS before its start whose cmd holds
// its command, id, kind and flags; that line's agent decides (an agent: refused; null, the main conversation: allowed), so
// the main conversation is not blocked by an agent running in the background. Only when no line matches (a command
// hidden in a variable, a script, a command substitution) does any agent line in the window refuse. No agent line in the
// window (a terminal run, an old call, a project without the hook) = nobody.
// Known limits: with no match it errs toward refusing the main conversation, also one of another session sharing the main
// checkout, for 30 s after an agent's call (it retries); an agent whose command reaches the CLI later than the window
// passes; a main call with the same words as an agent's, logged later, clears it; the file can be written by an agent's own
// shell (the hook's text layer refuses a command naming it, no more); a CLI in another repo or with another state.dir than
// the hook's finds no log. Tests: test/journeys/story-facts-by-tool.test.js.
const fs = require("node:fs");
const path = require("node:path");

const FILE = "hook-calls.jsonl";
const KEEP = 200;
const WINDOW_MS = 30000;
const CMD_MAX = 300;

/** The `story fact` / `story set` parts of a shell text, quotes and escapes dropped, or null when it names neither */
function storyText(text) {
  const parts = [...String(text || "").replace(/["'`\\]/g, "").matchAll(/\bstory\s+(?:fact|set)\b[^\n;&|]*/gi)].map((one) => one[0].trim().slice(0, CMD_MAX));
  return parts.length ? parts.slice(0, 4).join(" ; ") : null;
}

/** One call appended; past twice KEEP lines the log is cut to its last KEEP through a temp file renamed over it; never throws */
function logCall(dir, { agent = null, cwd = null, cmd = null, now = Date.now() } = {}) {
  try {
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, FILE);
    fs.appendFileSync(file, `${JSON.stringify({ at: new Date(now).toISOString(), agent, cwd, cmd })}\n`);
    const lines = fs.readFileSync(file, "utf8").split("\n").filter(Boolean);
    if (lines.length <= 2 * KEEP) return;
    const temp = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(temp, `${lines.slice(-KEEP).join("\n")}\n`);
    try { fs.renameSync(temp, file); } finally { fs.rmSync(temp, { force: true }); }
  } catch { /* an unwritable state folder never blocks a command */ }
}

const escape = (word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Does a logged story text hold the CLI's own command, id, kind (fact) and flags, each as a word? args: [command, id, kind?, …] */
function matches(cmd, args) {
  if (typeof cmd !== "string" || !args.length) return false;
  const words = [args[0], String(args[1] ?? "").replace(/^#/, ""), ...(args[0] === "fact" ? [args[2]] : []), ...args.slice(2).filter((one) => /^--[\w-]+$/.test(String(one)) && !/^--(data|by)$/.test(String(one)))]
    .filter((word) => word !== undefined && word !== "");
  return /\bstory\s+(fact|set)\b/.test(cmd) && words.every((word) => new RegExp(`(^|[^\\w-])${escape(String(word))}(?![\\w-])`).test(cmd));
}

const agentOf = (call) => (typeof call?.agent === "string" && call.agent ? call.agent : null);

/** The agent behind this CLI call (its name), or null: the main conversation, a terminal, or no log; see the header */
function callerAgent(dir, before = Date.now(), args = [], window = WINDOW_MS) {
  try {
    const calls = [];
    for (const line of fs.readFileSync(path.join(dir, FILE), "utf8").split("\n").filter(Boolean)) {
      let call;
      try { call = JSON.parse(line); } catch { continue; }
      const at = Date.parse(call?.at);
      if (at <= before && at >= before - window) calls.push(call);
    }
    const own = calls.findLast((call) => matches(call.cmd, args));
    if (own) return agentOf(own);
    return agentOf(calls.findLast((call) => agentOf(call)));
  } catch { return null; } // no log
}

module.exports = { logCall, callerAgent, storyText, matches, FILE, KEEP, WINDOW_MS };
