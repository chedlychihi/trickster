// A subagent's PostToolUse for agents-status.js: what it does now, on its entry of the running list; an entry that is
// gone comes back. Tests: test/story/agent-pulse.test.js, gaps-run-22-12-loops.test.js.
const { edit, jobId } = require("./agents-status-lib");
const own = () => require("./agents-entry");
const recover = () => require("./agents-status-recover");

function tool(input, ctx) {
  // #1172: a hand-back's PostToolUse comes after the agent's stop: it touches no entry
  if (!input.agent_id || !input.agent_type || input.tool_name === "SubagentHandback") return 0;
  const background = require("../story/agent-pulse").note(ctx.store.dir, input, ctx.now); // #983: a background command's start or stop
  let missing = false;
  let retried = false;
  const update = (entries) => {
    const { mine, wait } = own().find(entries, input, ctx);
    if (wait) return null;
    // no entry, or one with no story whose brief is not read yet (#984)
    if (!mine || (input.transcript_path && !jobId(mine.job) && !mine.briefed && !retried)) { missing = true; return null; }
    own().drop(mine); // #1172: a tool use after a hand-back: the hand-back did not end the run
    // never throttled (#983): a later tool event is what clears "waits on"
    const args = input.tool_input || {};
    const what = background ? "started in background" : args.command || args.file_path || args.path || args.pattern || args.description || "";
    delete mine.askedAt; delete mine.stoppedAt;
    Object.assign(mine, { agentId: input.agent_id, doing: require("../story/agent-pulse").runText(what ? `${input.tool_name}: ${what}` : input.tool_name), doingAt: new Date(ctx.now).toISOString() });
    return entries;
  };
  // One lock in the usual case; an agent with no entry (a resume by message) gets it back, then the update
  edit(ctx, update);
  if (missing) { recover().resume(input, ctx); retried = true; edit(ctx, update); }
  return 0;
}

module.exports = { tool };
