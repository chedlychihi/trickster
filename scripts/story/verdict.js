// `trickster verdict <APPROVED|CHANGES> [--as <role>] --sha <40-char head> [--classes <a>;<b>] [--design-fix <file|function>] [--low "<file>: <text>"]... [--risk "<file>: <text>"]... [--lens "<lens>: <text>"]...` (#884): a reviewer agent
// records its own verdict. The caller is the call log's line holding this command's word and sha, else TRICKSTER_AGENT (the fact-guard
// hook logs it with the agent's id, call-log.js `verdictCaller`); the main conversation, a terminal and an agent's other command match
// no agent line and are refused, never given "any agent line". The role must be a reviewer; the story is the one of the agent's job
// card (its agents-active entry, else the facts). The sha, the lens, the round-cap question, the fact and the approval are the stop
// hook's old ones: agent-gates.js `judge` with `command: true`, one writer. A repeat class (one of an earlier round) needs --design-fix naming a file or function, else refused with no fact. Known limit (sloppy-agent model): a forged TRICKSTER_AGENT with its call hidden from the log.
// Tests: test/story/verdict-command.test.js.
const path = require("node:path");

const FLAGS = ["--sha", "--as", "--classes", "--design-fix", "--low", "--risk", "--lens"];

function main(args, { cwd = process.cwd(), env = process.env, out = console.log, err = console.error } = {}) {
  const started = Date.now();
  const fail = (message) => { err(`trickster verdict: ${message}`); return 1; };
  const [value, ...rest] = args;
  if (!["APPROVED", "CHANGES"].includes(value)) return fail("the first word is APPROVED or CHANGES: trickster verdict <APPROVED|CHANGES> --sha <40-character head sha> [--classes <a>;<b>] [--design-fix <file|function>]");
  const given = {}, rawLows = [], rawRisks = [], lensValues = [];
  for (let at = 0; at < rest.length; at += 2) {
    if (rest[at] === "--low" || rest[at] === "--risk") {
      if (!given.sha) return fail(`--sha must come before ${rest[at]} "<file>: <text>"`);
      (rest[at] === "--low" ? rawLows : rawRisks).push(rest[at + 1]);
      continue;
    }
    if (rest[at] === "--lens" && rest[at + 1] !== undefined) { lensValues.push(rest[at + 1]); continue; }
    if (!FLAGS.includes(rest[at]) || rest[at + 1] === undefined) return fail(`unknown or empty flag ${rest[at]} (flags: ${FLAGS.join(", ")})`);
    if (rest[at] === "--sha" && (rawLows.length || rawRisks.length)) return fail('--sha must come before every --low and --risk "<file>: <text>"');
    given[rest[at].slice(2)] = rest[at + 1];
  }
  if (!/^[0-9a-f]{7,40}$/i.test(given.sha || "")) return fail("--sha <the full 40-character head sha of the story's branch> is needed");
  const lowNotes = require("./verdict-lows");
  const checked = lowNotes.validate(rawLows), risked = lowNotes.validate(rawRisks);
  if (checked.error || risked.error) return fail(checked.error || risked.error);
  let store;
  try { store = require("./store").openStore(cwd); } catch (error) { return fail(error.message); }
  const logged = require("./call-log").verdictCaller(store.dir, started, value, given.sha, given.as);
  const agent = logged ? logged.agent : given.as ? null : env.TRICKSTER_AGENT; // a call-log line naming the caller wins: the env only grants when no line matches (a forged env never lifts an agent's own role), never past --as
  if (!agent) return fail(`the call log holds no line of a running reviewer agent for \`trickster verdict ${value} --as ${given.as || "<role>"} --sha ${given.sha}\` (only a reviewer agent records a verdict; the main conversation and a terminal never do): a reviewer runs exactly that \`trickster verdict\` command from its own Bash tool, and its call-log line is written when it does`);
  const gates = require("../hooks/agent-gates");
  const role = String(agent).replace(/^[\w.-]+:/, ""), from = logged ? logged.from : /^([\w.-]+):/.exec(agent)?.[1];
  const Own = require("../lib/own-gates"), spoof = Own.spoofRefusal(store.root, store.config, role, from); // #1198
  if (spoof) return fail(spoof);
  const listed = gates.reviewersOf(Own.configFor(store.root, store.config, role));
  // #1092: an isolation-reviewer still at work over the update keeps its CHANGES (record only: openChanges blocks on it)
  if (!listed.includes(role) && !(role === "isolation-reviewer" && value === "CHANGES")) return fail(`a ${role} is not a reviewer: only ${listed.join(", ")} record a verdict`);
  const agentId = logged?.agentId || null;
  const ctx = { root: store.root, store, now: Number(env.TRICKSTER_HOOK_NOW) || Date.now(), agentsFile: path.join(store.dir, "agents-active.json") };
  const entries = require("../lib/artifacts").readJson(ctx.agentsFile, [], { warn: () => {} });
  const picked = require("../hooks/agents-entry").pick(Array.isArray(entries) ? entries : [], { agent_id: agentId, agent_type: role }, ctx);
  if (!picked) return fail(`nothing says which story and \`Lens:\` line this ${role}${agentId ? ` ${agentId}` : ""} reviews: the main conversation must start a new ${role}, alone, with its \`Lens:\` line if it is a lens review`);
  const { ref, mine } = picked;
  ctx.lens = picked.lens;
  const parsed = require("./clone").parseRef(ref);
  if (parsed?.clone && parsed.clone !== store.clone()) return fail(`${ref} is another clone's story: record its verdict in that clone`);
  const id = parsed?.id || null;
  if (!id) return fail(`no job card found for ${role}${agentId ? ` (${agentId})` : ""}: the verdict belongs to the story of its card`);
  const said = { verdict: value, sha: given.sha, ...(gates.briefLens(ctx, mine) ? { lens: gates.briefLens(ctx, mine) } : {}), classes: given.classes };
  const Lens = require("./verdict-lens");
  const lenses = Lens.check(ctx, { role, id, sha: given.sha, value, values: lensValues, lensReview: Boolean(said.lens) }); // #1181: refused before anything is written
  if (lenses.error) return fail(`refused, no verdict recorded: ${lenses.error}`);
  if (lenses.untried) said.untried = lenses.untried;
  if (lenses.proposals.length) said.proposals = lenses.proposals.length;
  if (lenses.judged) said.lenses = Lens.LENSES.length;
  const code = require("./verdict-record").record(ctx, { id, role, agentId, mine, said, lows: checked.lows, risks: risked.lows, fix: given["design-fix"] || "" }, { out, err });
  if (code !== 0) return code;
  if (lenses.uncounted && value === "APPROVED") out("this APPROVED is no check of the built screen: that one says every lens with --lens");
  const asked = Lens.ask(store, id, lenses.proposals, ctx.now);
  const kept = Lens.keep(store, id, lenses, ctx.now);
  if (kept.error) return fail(`verdict recorded, but the idea or log line was not (${kept.error}): run the same command again`);
  return asked.error ? fail(`verdict recorded, but the design questions were not (${asked.error}): run the same command again`) : 0;
}

module.exports = { main };
