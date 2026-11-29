// The call log (#313 part 3, fix rounds 6-7, owner 29-11): the fact-guard hook (scripts/hooks/fact-guard.js) appends every
// Bash, PowerShell and Monitor call of a project, with the agent that made it (null: the main conversation), to
// <state>/hook-calls.jsonl, one JSON line { at, agent, cwd }, about the last 200 kept. The story CLI asks who called it:
// any agent line in the WINDOW_MS before its own start (a line of the main conversation logged in between does not clear
// it). No agent line in the window (a terminal run, an old call, a project without the hook) = nobody.
// Known limits: it errs toward refusing the main conversation, also one of another session sharing the main checkout, for
// 30 s after an agent's call (it retries); an agent whose command reaches the CLI later than the window passes; the file
// can be written by an agent's own shell (the hook's text layer refuses a command naming it, no more); a CLI in another
// repo or with another state.dir than the hook's finds no log. Tests: test/journeys/story-facts-by-tool.test.js.
const fs = require("node:fs");
const path = require("node:path");

const FILE = "hook-calls.jsonl";
const KEEP = 200;
const WINDOW_MS = 30000;

/** One call appended; past twice KEEP lines the log is cut to its last KEEP through a temp file renamed over it; never throws */
function logCall(dir, { agent = null, cwd = null, now = Date.now() } = {}) {
  try {
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, FILE);
    fs.appendFileSync(file, `${JSON.stringify({ at: new Date(now).toISOString(), agent, cwd })}\n`);
    const lines = fs.readFileSync(file, "utf8").split("\n").filter(Boolean);
    if (lines.length <= 2 * KEEP) return;
    const temp = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(temp, `${lines.slice(-KEEP).join("\n")}\n`);
    try { fs.renameSync(temp, file); } finally { fs.rmSync(temp, { force: true }); }
  } catch { /* an unwritable state folder never blocks a command */ }
}

/** The agent of the latest call by an agent in the WINDOW_MS up to `before` (ms), else null (no agent called, or no log) */
function callerAgent(dir, before = Date.now(), window = WINDOW_MS) {
  try {
    const lines = fs.readFileSync(path.join(dir, FILE), "utf8").split("\n").filter(Boolean);
    for (const line of lines.reverse()) {
      let call;
      try { call = JSON.parse(line); } catch { continue; }
      const at = Date.parse(call?.at);
      if (at <= before && at >= before - window && typeof call.agent === "string" && call.agent) return call.agent;
    }
  } catch { /* no log */ }
  return null;
}

module.exports = { logCall, callerAgent, FILE, KEEP, WINDOW_MS };
