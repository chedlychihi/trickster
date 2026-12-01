// Where the retro intake's problems are recorded from (#395, docs/specs/retro-intake.md): a tool run (check, ship, merge) or
// a hook opens the clone's store itself and writes through retro-log.js's one writer. Never throws, never changes the
// caller's exit code or output: a failure is one stderr line. Tests: test/journeys/retro-intake-*.test.js.
const { execFileSync } = require("node:child_process");
const { recordProblems, giveUp, storyOf, HOOK_LOCK_MS } = require("./retro-log");
const { openStore } = require("./store");
const { loadConfig } = require("../lib/config");

/** Problems of a tool run (check, ship, merge: ctx has root, config, branch) recorded; the story named, else the one linked to the branch */
function recordFor(ctx, problems, { story, ...options } = {}) {
  try {
    const store = openStore(ctx.root, { config: ctx.config });
    const found = storyOf(store, { story, branch: ctx.branch });
    return recordProblems(store, problems.map((one) => ({ story: found, ...one })), options);
  } catch (error) { return giveUp({}, error.message); }
}

/** The branch a folder is on, null when none is known */
function branchOf(root) {
  try { return execFileSync("git", ["rev-parse", "--abbrev-ref", "HEAD"], { cwd: root, encoding: "utf8", windowsHide: true, timeout: 10000, stdio: ["ignore", "pipe", "ignore"] }).trim(); } catch { return null; }
}

/** A hook's recorder: record(problems, { story }) with one lock deadline for the whole hook run (HOOK_LOCK_MS), none outside a trickster project */
function hookRecorder(root) {
  const run = {};
  return (problems, { story } = {}) => {
    try {
      if (run.failed || !loadConfig(root)) return { ok: true };
      const store = openStore(root);
      const found = storyOf(store, { story, branch: story === undefined ? branchOf(root) : null });
      return recordProblems(store, problems.map((one) => ({ story: found, ...one })), { lockMs: HOOK_LOCK_MS, run });
    } catch (error) { return giveUp(run, error.message); }
  };
}

/** `trickster hook <name>` exited 2: an agent's blocked call (its input has agent_id) is a problem; the main conversation's is not; unreadable input records nothing */
function blocked(name, input, stderr) {
  let data = null;
  try { data = JSON.parse(Buffer.from(input).toString("utf8")); } catch { data = null; }
  if (!data?.agent_id) return;
  const role = String(data.agent_type || data.agent_id).replace(/^[\w.-]+:/, "");
  hookRecorder(process.env.CLAUDE_PROJECT_DIR || data.cwd || process.cwd())([{ signal: "blocked-tool", subject: name, cause: `${name} blocked a ${data.tool_name || "tool"} call of ${role}`,
    evidence: `${role}: ${String(stderr).split(/\r?\n/).find((line) => line.trim()) || "no message"}`, by: "hook" }]);
}

module.exports = { recordFor, hookRecorder, blocked };
