// The call log (#313 part 3, fix round 6, owner 29-11): the fact-guard hook (scripts/hooks/fact-guard.js) appends every
// Bash and PowerShell call of a project, with the agent that made it (null: the main conversation), to
// <state>/hook-calls.jsonl, one JSON line { at, agent, cwd }, the last 200 kept. The story CLI asks who called it:
// the latest line at or before its own start. No log (a terminal run, a project without the hook) = nobody.
// Known limit: two calls at once, the later line wins, so the race errs toward refusing the main conversation (it retries).
// Tests: test/journeys/story-facts-by-tool.test.js.
const fs = require("node:fs");
const path = require("node:path");

const FILE = "hook-calls.jsonl";
const KEEP = 200;

/** One call appended, the log trimmed to its last KEEP lines; never throws */
function logCall(dir, { agent = null, cwd = null, now = Date.now() } = {}) {
  try {
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, FILE);
    fs.appendFileSync(file, `${JSON.stringify({ at: new Date(now).toISOString(), agent, cwd })}\n`);
    const lines = fs.readFileSync(file, "utf8").split("\n").filter(Boolean);
    if (lines.length > KEEP) fs.writeFileSync(file, `${lines.slice(-KEEP).join("\n")}\n`);
  } catch { /* an unwritable state folder never blocks a command */ }
}

/** The agent of the latest logged call at or before `before` (ms): its name, or null (the main conversation, or no log) */
function callerAgent(dir, before = Date.now()) {
  try {
    const lines = fs.readFileSync(path.join(dir, FILE), "utf8").split("\n").filter(Boolean);
    for (const line of lines.reverse()) {
      let call;
      try { call = JSON.parse(line); } catch { continue; }
      if (Date.parse(call?.at) <= before) return typeof call.agent === "string" && call.agent ? call.agent : null;
    }
  } catch { /* no log */ }
  return null;
}

module.exports = { logCall, callerAgent, FILE, KEEP };
