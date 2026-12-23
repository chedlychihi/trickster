#!/usr/bin/env node
// Hooks PreToolUse (Agent), SubagentStart, PostToolUse (inside a subagent; the main conversation's: queued fact lines) and SubagentStop: the running agents keep their own list (<state>/agents-active.json, the status line's) and their facts: a start is agent-started (with the
// branch a job card's brief names), a SubagentStart or a tool use with no entry (a resume by message) agent-resumed,
// a stop agent-stopped (its entry off), then the facts of the report's own lines (#313 part 3, scripts/story/fact-lines.js:
// `fact: tests-written …`, `fact: built …`, `verdict: APPROVED sha=…`, each `via: hook`; a bad line writes a finding, no fact);
// An agent with no recorded start gets its story from its brief, and a fact line not recorded is told (#984, agents-status-recover.js).
// with no such line a builder's DONE first line still gives built; a reviewer's stop is judged in agent-gates.js (#84 Part 0:
// no valid verdict line = a CHANGES verdict fact, never an approval; the rounds and the round-cap question; the card-reviewer's
// APPROVED approves, with the hand-off's auto-ship, scripts/ship/auto-ship.js); the
// story's stage and agent follow from the facts. The one refusal (exit 2): a builder or Codex job started on a story
// whose card needs its tests-written fact (cards.js, the tests-first gate), a builder or test-writer start over an
// in-flight cap (mains.js heldBy; the capped fact is left), a gated role (agent-gates.js gatedRoles) whose brief ties to no
// one story once the list holds a story (#707), or a builder or Codex naming none while prGate.testsFirst is set (a builder's
// brief is `trickster story card brief`); and a builder's hand-back saying built without
// its green end check (built-gate.js, #904). A plugin's agent `trickster:builder` is role builder. Anything else never blocks: bad input or an error exits 0, a failure is a hook-failed fact. Tests: test/story/phase4-tests-first.test.js.
const fs = require("node:fs");
const path = require("node:path");
const lib = require("./agents-status-lib");
const { HOOK, handoffOf, jobId, storyOfAgent, entryOf, clip, edit, failed, fact, entryFor } = lib;
const own = () => require("./agents-entry"); // which entry is the agent's, and its kept report (#1172)
// loaded only when used: the main conversation's tool uses must not pay for it (test/unit/budgets.test.js)
const recover = () => require("./agents-status-recover");
const built = () => require("./built-gate");
const { loadConfig } = require("../lib/config");
const { stateDir } = require("../lib/main-checkout");
const openStore = (root) => require("../story/store").openStore(root);
const lines = () => require("../story/fact-lines");

const BUILDS = ["builder", "codex"], roleOf = (name) => String(name).replace(/^[\w.-]+:/, "");

const refusalCause = (ctx, reason, story = null) => { ctx.cause = { command: HOOK, reason, story }; };

function start(input, ctx) {
  // no subagent_type: Claude Code's general-purpose agent (#386)
  const role = input.tool_input?.subagent_type || "general-purpose";
  // Away's time ran out (switch part D, value 3): nothing new builds until the owner is back; running agents finish their step
  if (["builder", "test-writer", "codex"].includes(role)) {
    const mode = require("../lib/workflow-mode");
    try { mode.currentMode(ctx.root, ctx.store.config); } catch (error) { failed(ctx, error); } // an unreadable mode never blocks
    if (mode.awayEndedAt(ctx.root, Date.now(), { lapse: false })) { const why = "Away's time is up: nothing new starts until the owner is back"; process.stderr.write(`Blocked: ${why} (their next message clears this)\n`); refusalCause(ctx, why); return 2; }
  }
  const prompt = input.tool_input?.prompt || "";
  const since = new Date(ctx.now).toISOString();
  const gates = require("./agent-gates");
  const config = require("../lib/own-gates").configFor(ctx.root, ctx.store.config, role); // #1198: the base's own reviewers
  const gated = gates.gatedRoles(config).includes(role);
  const notes = [];
  const say = () => { if (notes.length) process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", additionalContext: notes.join("\n") } })); return 0; };
  // #1101: the profile's model, effort and number; the entry is added with the count, under one lock
  const place = (entry, id = null) => {
    const taken = require("./agent-slots").take(ctx, input.tool_input || {}, entry);
    if (!taken.why) { notes.push(...taken.notes.map((note) => `trickster: ${note}`)); return false; }
    const why = id ? require("./start-list").listText(role, id, taken.reasons) : taken.why; // #1208
    process.stderr.write(`Blocked: ${why}\n`); refusalCause(ctx, why, id);
    return true;
  };
  const byDescription = () => ({ role, job: clip(input.tool_input?.description || role, 60), since, ...ctx.session });
  const unread = (why) => { // fail open (#707): the agent is listed by its description and the main conversation is told
    if (place(byDescription())) return 2;
    notes.push(`trickster: the story list could not be read (${why}): this agent's facts will not be recorded; run trickster doctor`);
    return say();
  };
  ctx.mark("away mode");
  let list;
  try { list = ctx.store.read(); } catch (error) { if (!gated && !require("./agent-slots").tooHigh(input.tool_input?.effort)) throw error; failed(ctx, error); return unread(clip(error.message, 120)); }
  const found = list.items.length ? gates.storyIn(prompt, list.items, { done: gates.reviewersOf(config).includes(role) }) : {};
  const story = found.story || null;
  ctx.mark("story list");
  const refuse = (why, text = why) => { process.stderr.write(`Blocked: ${text}\n`); lib.problem(ctx, null, "brief-refused", role, why); refusalCause(ctx, why); return 2; };
  // the list's first story turns the gate on; for a builder it no longer depends on prGate.testsFirst
  if (!story && gated && list.items.length) {
    if (found.main) return refuse(clip(found.main, 600));
    return refuse(found.why, `a ${role} start ${found.why}: start its brief with "Job card on story #<id>, branch <b>" (a builder's brief is \`trickster story card brief <id>\`), so its facts land on that story`);
  }
  if (!story && BUILDS.includes(role) && (ctx.store.config.prGate?.testsFirst || []).length) {
    return refuse(`a ${role} start names no story: its brief is \`trickster story card brief <id>\` ("Job card on story #<id>, branch <b>"), so the tests-first gate can check it`);
  }
  // a list that read as empty (set aside) while the facts name stories: the start passes, the main conversation is told
  if (!story && gated && list.next > 1) return unread("empty, but the facts name stories");
  if (!story) return place(byDescription()) ? 2 : say();
  const gate = recover().startGates(ctx, role, story, prompt, ctx.mark);
  // the brief's `Lens: <name>` line (a risky route's lens review): its verdict's lens= must equal it (agent-gates.js)
  const { branch, lens } = recover().briefFields(prompt, story.id);
  const entry = entryFor(role, story, since, { ...ctx.session, ...(lens ? { lens } : {}) });
  if (gate.why) {
    const { why, held } = require("./start-list").refused(ctx, role, story, input.tool_input || {}, entry, gate); // #1208: all at once
    if (held) fact(ctx, story.id, "agent-started", { role }); // the cap fact keeps the story in To do
    process.stderr.write(`Blocked: ${why}\n`); lib.problem(ctx, story.id, "brief-refused", role, why); refusalCause(ctx, why, story.id);
    return 2;
  }
  const { head, taken } = require("../story/steps-plan").startHead(ctx, role, story, { gate, branch, lens, prompt, reviewer: gates.reviewersOf(config).includes(role), resume: input.tool_input?.resume }); // #1256 value 6
  if (taken) { process.stderr.write(`Blocked: ${taken}\n`); refusalCause(ctx, taken, story.id); return 2; }
  if (place(entry, story.id)) return 2;
  fact(ctx, story.id, "agent-started", { role, ...(ctx.session.session_id ? { session: ctx.session.session_id } : {}), ...(branch ? { branch } : {}), ...(lens ? { lens } : {}), ...(head ? { head } : {}) });
  ctx.mark("start recorded");
  const seen = gates.reviewersOf(config).includes(role) ? [...gates.earlierClasses(ctx, story.id).values()] : [];
  if (seen.length) notes.push(`Classes of #${story.id}'s earlier review rounds: ${seen.join("; ")}. Name each finding's class with trickster verdict --classes '<a>;<b>', reusing these spellings; a repeated class needs --design-fix <file or function>.`);
  return say();
}

function begin(input, ctx) {
  if (!input.agent_id || !input.agent_type) return 0;
  let claimed = false;
  edit(ctx, (entries) => {
    if (entries.some((entry) => entry.agentId === input.agent_id)) { claimed = true; return null; }
    const { mine, wait } = own().find(entries, input, ctx);
    claimed = Boolean(mine || wait); // two stories wait and the brief is not on disk: no entry, no resume (#796)
    if (!mine) return null;
    mine.agentId = input.agent_id;
    return entries;
  });
  if (!claimed) recover().resume(input, ctx);
  return 0;
}

/** A hand-back (PreToolUse): refused while a builder can still run its end check (#904); else its report waits on the entry for the stop */
function handBack(input, ctx) {
  const { mine, wait } = own().find(edit(ctx, () => null), input, ctx);
  const { id } = recover().identify(mine, input, ctx, mine?.role || input.agent_type);
  const why = require("./fact-refusals").judge(ctx, { id, role: mine?.role || input.agent_type, agentId: input.agent_id, message: input.tool_input?.message }); // #1001
  if (!why) {
    if (!input.agent_id || !input.agent_type) return 0;
    if (!mine && !wait) recover().resume(input, ctx); // #1172: an entry that is gone comes back
    edit(ctx, (entries) => {
      const entry = own().find(entries, input, ctx).mine;
      if (entry) own().keep(entry, input);
      return entry ? entries : null;
    });
    return 0;
  }
  process.stderr.write(`${why}\n`);
  refusalCause(ctx, why, id);
  return 2;
}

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

/** One anchor per stop (#858): every review read of it ends 38 s after this line (review-reads.js `budget`) */
function stop(input, ctx) {
  require("./review-reads").anchorAt(Date.now());
  try { return stopped(input, ctx); } finally { require("./review-reads").anchorAt(null); }
}

function stopped(input, ctx) {
  if (!input.agent_id && !input.agent_type) return 0;
  let mine = null; // the entry off first: whatever fails after it, the agent never stays on the list, unless it looks finished
  edit(ctx, (entries) => { mine = own().find(entries, input, ctx).mine; return !mine ? null : own().stillRuns(mine, input, ctx) ? entries : entries.filter((entry) => entry !== mine); });
  if (mine?.stoppedAt) return 0; // #1256 value 6: still working until its next event
  const role = mine?.role || input.agent_type;
  const found = recover().identify(mine, input, ctx, role), id = found.id;
  if (found.lens && mine) mine.lens = found.lens;
  own().settleKept(mine, input, ctx, { id, role });
  const report = mine?.report || own().firstLine(input.last_assistant_message);
  // The report's own fact and verdict lines: the hand-back's (kept on the entry), else the last message's
  const parsed = lines().parseReport(mine?.lines?.length ? mine.lines : input.last_assistant_message, role);
  const claimed = parsed.facts.find((one) => one.kind === "built");
  // read before this stop's own row: that write drops a cut-off line
  const message = [...(mine?.lines || []), input.last_assistant_message].join("\n"), proof = claimed ? require("../story/fact-check").factProblem(ctx, id, role, claimed, message) : built().saysDone(report) ? built().proofOf(ctx, { id, role, message }) : {};
  // the run log (switch part D): one row per agent's end; a failure is a hook-failed fact, never a failed stop
  try { require("../lib/agent-runs").appendAgentRun({ state: ctx.store.dir, config: ctx.store.config }, { input, mine, story: id, report, now: ctx.now }); } catch (error) { failed(ctx, error); }
  if (!id) { recover().tell(ctx, mine?.lines?.length ? mine.lines : input.last_assistant_message, role, found); return 0; }
  const agentId = input.agent_id || mine?.agentId || null;
  // #1172: a reviewer's lens stays on its own record, for a resume that cannot read its brief
  const lens = mine ? (mine.lensUnknown ? undefined : mine.lens || null) : found.lens;
  const lensed = lens !== undefined && agentId && require("./agent-gates").reviewersOf(require("../lib/own-gates").configFor(ctx.root, ctx.store.config, role)).includes(role);
  fact(ctx, id, "agent-stopped", { role, agentId, ...(lensed ? { lens } : {}), ...(["ci-fixer", "pr-shipper"].includes(role) && /^\W*DONE/.test(report || "") ? { done: true } : {}) });
  const bad = [...parsed.bad];
  // a fact or verdict line before other text counts for nothing: one finding says where they belong
  const stray = mine?.stray || (mine?.handed || mine?.lines?.length ? null : lines().strayOf(input.last_assistant_message)[0]);
  if (stray) bad.push({ line: stray, kind: "stray", why: "fact and verdict lines are the report's last lines, after \"Processes left\"" });
  const blocked = (kind) => bad.some((one) => one.kind === kind);
  const concerns = /^\W*DONE_WITH_CONCERNS\b/.test(report || "") ? { concerns: true } : {}; // #1256 value 3: no ship until the main conversation read them
  for (const one of parsed.facts) {
    const refused = require("../story/facts").authorProblem({ kind: one.kind, by: role }, ctx.store.dir, id);
    const invalid = refused || (one.kind === "tests-written" ? require("../story/fact-check").factProblem(ctx, id, role, one, message).why : one.kind === "built" ? proof.why : one.kind === "critiqued" ? require("../story/spec-ready").critiqueProblem(ctx.root, one.data) : null);
    if (invalid) bad.push({ line: `fact: ${one.kind}`, kind: one.kind, why: invalid }); else fact(ctx, id, one.kind, { agentId, ...one.data, ...(one.kind === "built" ? { ...handoffOf(id, ctx), ...proof.data, ...concerns } : {}) });
  }
  const kept = require("./fact-refusals"), last = bad.findLast((one) => ["tests-written", "built"].includes(one.kind)); // #1001: the evidence for `story refact`, the refusal's note
  kept.keep(ctx, id, agentId, [...kept.linesOf(input.last_assistant_message).slice(-8), ...(mine?.lines || [])]);
  if (last && !mine?.handed) kept.logCause(ctx, id, agentId, last.why, false);
  // no fact line of that kind (and no bad one): the first line still decides, as before the fact lines
  if (!claimed && !blocked("built") && BUILDS.includes(role) && built().saysDone(report)) {
    if (proof.why) bad.push({ line: "DONE", kind: "built", why: proof.why }); else fact(ctx, id, "built", { agentId, ...handoffOf(id, ctx), ...proof.data, ...concerns });
  }
  // the reviewers' verdicts, the rounds, the round-cap question and the approval: agent-gates.js (#84 Part 0)
  const note = (text) => ctx.store.change((list) => require("../story/stories").withItem(list, String(id), (item) => require("../story/management").logReport(item, clip(text, 300), { by: "hook", now: ctx.now }), { now: ctx.now }));
  if (BUILDS.includes(role) && built().noPictureOf(message) && built().asked(ctx, id)) note(built().noPictureOf(message)); // #892 value 11: the reason stays in the story's log
  require("./agent-gates").judge(ctx, { fact: (...args) => fact(ctx, ...args), note, failed: (error) => failed(ctx, error) }, { id, role, agentId, report, mine, input, parsed, bad });
  try { if (!ctx.shipAsked) require("../ship/auto-ship").autoShip(ctx.root, ctx.store, id); } catch (error) { failed(ctx, error); } // #1256 value 1: at every agent end
  // the retro intake's signals (#395): the findings and the CHANGES rounds
  for (const one of bad) lib.problem(ctx, id, "fact-line", one.kind, `${one.line}: ${one.why}`);
  // the agent's own verdict command (#884) is what its stop reports as the verdict
  const verdict = agentId ? require("../story/facts").readFacts(ctx.store.factsFile).facts.findLast((one) => one.kind === "verdict" && one.data?.agentId === agentId)?.data.verdict : null;
  if (bad.length || (verdict && verdict !== "APPROVED")) ctx.cause = { command: "agents-status stop", story: id,
    reason: bad.length ? bad.map((one) => `${one.kind}: ${one.why}`).join("; ") : `agent stopped: ${verdict}`,
    output: input.last_assistant_message || mine?.report || "agent stopped" };
  return 0;
}

function main(raw) {
  let input;
  try { input = JSON.parse((raw ?? fs.readFileSync(0, "utf8")) || "{}"); } catch { return 0; }
  if (!input || typeof input !== "object") return 0;
  // A plugin's agent is named <plugin>:<agent> (the core builder is trickster:builder): its role is the agent's name
  // another plugin's agent of the same name is listed, never counted or held (#1101)
  const from = /^([\w.-]+):/.exec(input.agent_type || input.tool_input?.subagent_type || "")?.[1]; // #1198: the mark of who it is, on its entry
  if (input.agent_type) input.agent_type = roleOf(input.agent_type);
  if (input.tool_input?.subagent_type) input.tool_input.subagent_type = roleOf(input.tool_input.subagent_type);
  const root = process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();
  // The main conversation's own tool uses (no agent_id): only the queued fact lines, no state is opened
  if (input.hook_event_name === "PostToolUse" && !input.agent_id) {
    try {
      const dir = stateDir(root);
      if (/^(Bash|PowerShell|TaskStop)$/.test(input.tool_name)) require("../story/agent-pulse").note(dir, input, Number(process.env.TRICKSTER_HOOK_NOW) || Date.now()); // #983
      const queue = lib.queueOf(dir, input.session_id);
      if (fs.existsSync(queue)) recover().deliver(queue);
    } catch { /* not a git checkout or a bad config: nothing was queued */ }
    return 0;
  }
  let ctx;
  try {
    if (!loadConfig(root)) return 0; // not a trickster project
    const store = openStore(root);
    ctx = { root, store, now: Number(process.env.TRICKSTER_HOOK_NOW) || Date.now(), agentsFile: path.join(store.dir, "agents-active.json"), session: { ...(input.session_id ? { session_id: String(input.session_id) } : {}), ...(from ? { from, ...(from === "trickster" ? {} : { other: true }) } : {}) },
      asking: input.hook_event_name === "PreToolUse" && input.tool_name === "Agent" }; // a new start, not a resume or recovery
  } catch { return 0; } // a bad config: doctor names it; the session is never blocked for it
  ctx.mark = recover().stepTimer(path.join(ctx.store.dir, "hook-times.jsonl"), { from: Date.now() - Math.round(process.uptime() * 1000) });
  ctx.mark("process and config");
  const handlers = { PreToolUse: { Agent: start, SubagentHandback: handBack }[input.tool_name], PostToolUse: tool, PostToolUseFailure: tool, SubagentStart: begin, SubagentStop: stop };
  try { return handlers[input.hook_event_name]?.(input, ctx) ?? 0; } catch (error) { failed(ctx, error); return 0; } finally {
    lib.flush(ctx);
    try { if (ctx.cause) require("../lib/causes").hookCause(input, ctx.cause.command, ctx.cause.reason, ctx.cause); } catch { process.stderr.write("cause: could not save the cause record\n"); }
  }
}

if (require.main === module) process.exitCode = main();
module.exports = { main, entryOf, storyOfAgent, jobId };
