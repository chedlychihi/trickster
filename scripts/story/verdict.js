// `trickster verdict <APPROVED|CHANGES> --sha <40-char head> [--classes <a>;<b>] [--design-fix <file|function>]` (#884, docs/specs/verdict-command.md): a reviewer agent
// records its own verdict. The caller is the call log's line holding this command's word and sha, else TRICKSTER_AGENT (the fact-guard
// hook logs it with the agent's id, call-log.js `verdictCaller`); the main conversation, a terminal and an agent's other command match
// no agent line and are refused, never given "any agent line". The role must be a reviewer; the story is the one of the agent's job
// card (its agents-active entry, else the facts). The sha, the lens, the round-cap question, the fact and the approval are the stop
// hook's old ones: agent-gates.js `judge` with `command: true`, one writer. A repeat class (one of an earlier round) needs --design-fix naming a file or function, else refused with no fact. Known limit (sloppy-agent model): a forged TRICKSTER_AGENT with its call hidden from the log.
// Tests: test/journeys/verdict-command.test.js.
const path = require("node:path");
const { classesOf, designFix } = require("./fact-lines");

const FLAGS = ["--sha", "--classes", "--design-fix"];

function main(args, { cwd = process.cwd(), env = process.env, out = console.log, err = console.error } = {}) {
  const started = Date.now();
  const fail = (message) => { err(`trickster verdict: ${message}`); return 1; };
  const [value, ...rest] = args;
  if (!["APPROVED", "CHANGES"].includes(value)) return fail("the first word is APPROVED or CHANGES: trickster verdict <APPROVED|CHANGES> --sha <40-character head sha> [--classes <a>;<b>] [--design-fix <file|function>]");
  const given = {};
  for (let at = 0; at < rest.length; at += 2) {
    if (!FLAGS.includes(rest[at]) || rest[at + 1] === undefined) return fail(`unknown or empty flag ${rest[at]} (flags: ${FLAGS.join(", ")})`);
    given[rest[at].slice(2)] = rest[at + 1];
  }
  if (!/^[0-9a-f]{7,40}$/i.test(given.sha || "")) return fail("--sha <the full 40-character head sha of the story's branch> is needed");
  let store;
  try { store = require("./store").openStore(cwd); } catch (error) { return fail(error.message); }
  const logged = require("./call-log").verdictCaller(store.dir, started, value, given.sha);
  const agent = logged ? logged.agent : env.TRICKSTER_AGENT; // a call-log line naming the caller wins: the env only grants when no line matches (a forged env never lifts an agent's own role)
  if (!agent) return fail("only a reviewer agent records a verdict (this call is the main conversation's or a terminal's); a reviewer runs it from its own Bash tool");
  const gates = require("../hooks/agent-gates");
  const role = String(agent).replace(/^[\w.-]+:/, "");
  if (!gates.reviewersOf(store.config).includes(role)) return fail(`a ${role} is not a reviewer: only ${gates.reviewersOf(store.config).join(", ")} record a verdict`);
  const agentId = logged?.agentId || null;
  const status = require("../hooks/agents-status");
  const ctx = { root: store.root, store, now: Number(env.TRICKSTER_HOOK_NOW) || Date.now(), agentsFile: path.join(store.dir, "agents-active.json") };
  const entries = require("../lib/artifacts").readJson(ctx.agentsFile, [], { warn: () => {} });
  const mine = (Array.isArray(entries) ? entries : []).find((one) => status.entryOf([one], { agent_id: agentId, agent_type: role })) || null;
  const ref = mine ? status.jobId(mine.job) : status.storyOfAgent({ agent_id: agentId, agent_type: role }, ctx);
  const id = Number(String(ref ?? "").replace(/^[a-z]-/, "")) || null;
  if (!id) return fail(`no job card found for ${role}${agentId ? ` (${agentId})` : ""}: the verdict belongs to the story of its card`);
  const lib = require("../hooks/agents-status-lib");
  const classes = classesOf(given.classes);
  const said = { verdict: value, sha: given.sha, ...(gates.briefLens(ctx, id, role, mine) ? { lens: gates.briefLens(ctx, id, role, mine) } : {}), ...(classes.length ? { classes } : {}) };
  const before = value === "CHANGES" ? lib.changesBefore(ctx, id, role) : 0;
  let failed = null;
  require("../hooks/review-reads").anchorAt(Date.now()); // the stop's budget for the live head read (#858), now the command's
  const done = gates.judge(ctx, { fact: () => {}, note: (text) => { // an auto-ship line (or its skip) goes on the story's log, as the stop hook's note did
      if (!text) return;
      out(text);
      store.change((list) => require("./stories").withItem(list, String(id), (item) => require("./management").logReport(item, String(text).replace(/\s+/g, " ").trim().slice(0, 300), { by: "hook", now: ctx.now }), { now: ctx.now }));
    }, failed: (error) => { failed = error; } },
    { id, role, agentId, report: "", mine, input: {}, parsed: { facts: [], verdict: said }, bad: [], command: true, fixed: designFix(`Design fix: ${given["design-fix"] || ""}`) });
  if (done?.refused) return fail(`refused, no verdict recorded: ${done.refused}`);
  if (failed) return fail(`not recorded: ${failed}`);
  if (value === "CHANGES") lib.rounds(ctx, id, role, said.sha, before);
  lib.flush(ctx);
  out(`verdict recorded: ${role}${said.lens ? `/${said.lens}` : ""} ${value} on #${id} at ${said.sha.slice(0, 9)}`);
  return 0;
}

module.exports = { main };
