#!/usr/bin/env node
// Hooks PreToolUse (Agent), SubagentStart, PostToolUse (inside a subagent) and SubagentStop: the running agents keep
// their own list (<state>/agents-active.json, the status line's) and their facts: a start is agent-started (with the
// branch a job card's brief names), a SubagentStart or a tool use with no entry (a resume by message) agent-resumed,
// a stop agent-stopped (its entry off), then the facts of the report's own lines (#313 part 3, scripts/story/fact-lines.js:
// `fact: tests-written …`, `fact: built …`, `verdict: APPROVED sha=…`, each `via: hook`; a bad line writes a finding, no fact);
// with no such line a builder's DONE first line still gives built; a reviewer's stop is judged in agent-gates.js (#84 Part 0:
// no valid verdict line = a CHANGES verdict fact, never an approval; the rounds and the round-cap question; the card-reviewer's
// APPROVED approves, with the hand-off's auto-ship, scripts/ship/auto-ship.js); the
// story's stage and agent follow from the facts. The one refusal (exit 2): a builder or Codex job started on a story
// whose card needs its tests-written fact (cards.js, the tests-first gate), a builder or test-writer start over an
// in-flight cap (mains.js heldBy; the capped fact is left), a gated role (agent-gates.js gatedRoles) whose brief ties to no
// one story once the list holds a story (#707), or a builder or Codex naming none while prGate.testsFirst is set (a builder's
// brief is `trickster story card brief`); and a builder's hand-back saying built without
// its green end check (built-gate.js, #904). A plugin's agent `trickster:builder` is role builder.
// Anything else never blocks: bad input or an error exits 0, a failure is a hook-failed fact. Tests: test/phase4-tests-first.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { readJson, writeJson, withLock } = require("../lib/artifacts");
const lib = require("./agents-status-lib");
const { handoffOf, jobId, storyOfAgent, storyId } = lib;
const { proofOf, refusal, saysDone, noPictureOf, asked } = require("./built-gate");
const { loadConfig } = require("../lib/config");
const { openStore } = require("../story/store");
const { gateRefusal, mainStoryRefusal } = require("../story/cards");
const { parseReport, linesOf, strayOf, findingsOf } = require("../story/fact-lines");

const HOOK = "agents-status";
const THROTTLE_MS = 20000;
const STALE_MS = 12 * 3600000;
const BUILDS = ["builder", "codex"];
const clip = (text, max) => String(text ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const firstLine = (text) => clip(String(text || "").split("\n").find((line) => line.trim()) || "", 200);
const roleOf = (name) => String(name).replace(/^[\w.-]+:/, "");

/** The agents' list changed under its lock; change(entries) → the new list, or null to leave it; entries over 12 h dropped */
function edit(ctx, change) {
  return withLock(ctx.agentsFile, () => {
    const read = readJson(ctx.agentsFile, [], { warn: () => {} });
    const entries = Array.isArray(read) ? read : [];
    const next = change(entries);
    if (next) writeJson(ctx.agentsFile, next.filter((entry) => ctx.now - Date.parse(entry.since || 0) < STALE_MS));
    return entries;
  });
}

const failed = (ctx, error) => { try { ctx.store.record({ kind: "hook-failed", by: "hook", data: { hook: HOOK, error: String(error?.message || error).slice(0, 300) } }, { reconcile: false }); } catch { /* the facts log itself is unwritable: nothing left to tell */ } };

function fact(ctx, id, kind, data) {
  const done = ctx.store.record({ story: String(id), kind, by: "hook", data });
  if (done.error) failed(ctx, `${kind} for #${id}: ${done.error}`);
}

const entryFor = (role, story, since, more = {}) => ({ role, job: clip(`#${story.id} ${story.title || ""}`, 40), since, ...more });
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
  const gated = gates.gatedRoles(ctx.store.config).includes(role);
  const unread = (why) => { // fail open (#707): the agent is listed by its description and the main conversation is told
    edit(ctx, (entries) => [...entries, { role, job: clip(input.tool_input?.description || role, 60), since, ...ctx.session }]);
    process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", additionalContext: `trickster: the story list could not be read (${why}): this agent's facts will not be recorded; run trickster doctor` } }));
    return 0;
  };
  let list;
  try { list = ctx.store.read(); } catch (error) { if (!gated) throw error; failed(ctx, error); return unread(clip(error.message, 120)); }
  const found = list.items.length ? gates.storyIn(prompt, list.items, { done: gates.reviewersOf(ctx.store.config).includes(role) }) : {};
  const story = found.story || null;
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
  if (!story) { edit(ctx, (entries) => [...entries, { role, job: clip(input.tool_input?.description || role, 60), since, ...ctx.session }]); return 0; }
  const refusal = [...BUILDS, "test-writer"].includes(role) ? gateRefusal(ctx.store, story, { for: role }) : null;
  if (refusal) { process.stderr.write(`Blocked: ${refusal}\n`); lib.problem(ctx, story.id, "brief-refused", role, refusal); refusalCause(ctx, refusal, story.id); return 2; }
  // a builder or test-writer start over an in-flight cap: refused, naming the cap and the stories in flight; the cap fact keeps the story in To do
  const held = ["builder", "test-writer"].includes(role) ? require("../story/mains").heldBy(ctx.store.read(), story, ctx.store.config, ctx.root) : null;
  if (held) {
    fact(ctx, story.id, "agent-started", { role });
    const why = `#${story.id} is held by ${held.cap} (${held.reason}): finish one in flight first, or raise ${held.knob || `stories.caps.${held.cap}`} in trickster.config.json`;
    process.stderr.write(`Blocked: ${why}\n`);
    lib.problem(ctx, story.id, "brief-refused", role, why);
    refusalCause(ctx, why, story.id);
    return 2;
  }
  // #715: a reviewer starts on a built story at once, beside the check (review-gate.js reads no check state); only its brief's branch is refused
  const gate = require("./review-gate").atStart(ctx, { role, story, prompt });
  if (gate?.refused) { process.stderr.write(`Blocked: ${gate.refused}\n`); lib.problem(ctx, story.id, "brief-refused", role, gate.refused); refusalCause(ctx, gate.refused, story.id); return 2; }
  // the brief's `Lens: <name>` line (a risky route's lens review): its verdict's lens= must equal it (agent-gates.js)
  const lens = /^Lens:[ \t]*([a-z][a-z0-9-]{0,39})[ \t]*$/m.exec(prompt)?.[1];
  edit(ctx, (entries) => [...entries, entryFor(role, story, since, { ...ctx.session, ...(lens ? { lens } : {}) })]);
  const card = /card on story #(\d+), branch ([\w./-]*[\w-])/i.exec(prompt);
  fact(ctx, story.id, "agent-started", { role, ...(card && Number(card[1]) === story.id ? { branch: card[2] } : {}), ...(lens ? { lens } : {}), ...(gate?.head ? { head: gate.head } : {}) });
  const seen = gates.reviewersOf(ctx.store.config).includes(role) ? [...gates.earlierClasses(ctx, story.id).values()] : [];
  if (seen.length) process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: "PreToolUse", additionalContext: `Classes of #${story.id}'s earlier review rounds: ${seen.join("; ")}. Name each finding's class with trickster verdict --classes '<a>;<b>', reusing these spellings; a repeated class needs --design-fix <file or function>.` } }));
  return 0;
}

/** The entry of an agent: by its id, else the oldest of its role nobody claimed yet; a cloud session's entry is never a local agent's (#386) */
const entryOf = (entries, input) => entries.find((entry) => !entry.cloud && input.agent_id && entry.agentId === input.agent_id)
  || entries.find((entry) => !entry.cloud && entry.role === input.agent_type && !entry.agentId);

/** A resumed agent (no start event) or one whose entry expired: its entry made again, fact agent-resumed; on no story, listed under its role and id (#386) */
function resume(input, ctx) {
  const ref = storyOfAgent(input, ctx);
  const id = Number(String(ref ?? "").replace(/^[a-z]-/, "")) || null;
  const since = new Date(ctx.now).toISOString();
  if (!id) { edit(ctx, (entries) => (entries.some((one) => one.agentId === input.agent_id) ? null : [...entries, { role: input.agent_type, job: input.agent_type, since, agentId: input.agent_id, ...ctx.session }])); return; }
  const items = ctx.store.read().items;
  const story = items.find((one) => one.id === id) || { id, title: "" };
  if (mainStoryRefusal(items, story)) return;
  edit(ctx, (entries) => (entries.some((one) => one.agentId === input.agent_id) ? null : [...entries, entryFor(input.agent_type, story, since, { agentId: input.agent_id, ...ctx.session })]));
  fact(ctx, id, "agent-resumed", { role: input.agent_type, agentId: input.agent_id });
}

function begin(input, ctx) {
  if (!input.agent_id || !input.agent_type) return 0;
  let claimed = false;
  edit(ctx, (entries) => {
    if (entries.some((entry) => entry.agentId === input.agent_id)) { claimed = true; return null; }
    const mine = entryOf(entries, { agent_type: input.agent_type });
    if (!mine) return null;
    claimed = true;
    mine.agentId = input.agent_id;
    return entries;
  });
  if (!claimed) resume(input, ctx);
  return 0;
}

/** A builder's hand-back (PreToolUse): refused while it can still run its end check (#904) */
function handBack(input, ctx) {
  const mine = entryOf(edit(ctx, () => null), input);
  const id = storyId(mine, input, ctx);
  const why = refusal(ctx, { id, role: mine?.role || input.agent_type, message: input.tool_input?.message });
  if (!why) return 0;
  process.stderr.write(`${why}\n`);
  refusalCause(ctx, why, id);
  return 2;
}

function tool(input, ctx) {
  if (!input.agent_id || !input.agent_type) return 0;
  let missing = false;
  const update = (entries) => {
    const mine = entryOf(entries, input);
    if (!mine) { missing = true; return null; }
    // The hand-back's message is the agent's real report: its first line waits on the entry for the stop
    if (input.tool_name === "SubagentHandback") {
      const report = firstLine(input.tool_input?.message);
      const lines = linesOf(input.tool_input?.message).slice(-8).map((line) => clip(line, 300));
      const stray = strayOf(input.tool_input?.message)[0];
      return report ? Object.assign(mine, { report, agentId: input.agent_id, handed: true, findings: findingsOf(input.tool_input?.message) }, lines.length ? { lines } : {}, stray ? { stray: clip(stray, 300) } : {}) && entries : null;
    }
    if (mine.doingAt && ctx.now - Date.parse(mine.doingAt) < THROTTLE_MS) return null;
    const args = input.tool_input || {};
    const what = args.command || args.file_path || args.path || args.pattern || args.description || "";
    Object.assign(mine, { agentId: input.agent_id, doing: clip(what ? `${input.tool_name}: ${what}` : input.tool_name, 80), doingAt: new Date(ctx.now).toISOString() });
    return entries;
  };
  // One lock in the usual case; an agent with no entry (a resume by message) gets it back, then the update
  edit(ctx, update);
  if (missing) { resume(input, ctx); edit(ctx, update); }
  return 0;
}

/** One anchor per stop (#858): every review read of it ends 38 s after this line (review-reads.js `budget`) */
function stop(input, ctx) {
  require("./review-reads").anchorAt(Date.now());
  try { return stopped(input, ctx); } finally { require("./review-reads").anchorAt(null); }
}

function stopped(input, ctx) {
  if (!input.agent_id && !input.agent_type) return 0;
  // The entry off first: whatever fails after it, the agent never stays on the list
  let mine = null;
  edit(ctx, (entries) => { mine = entryOf(entries, input) || null; return mine ? entries.filter((entry) => entry !== mine) : null; });
  const id = storyId(mine, input, ctx);
  const role = mine?.role || input.agent_type;
  const report = mine?.report || firstLine(input.last_assistant_message);
  // The report's own fact and verdict lines: the hand-back's (kept on the entry), else the last message's
  const parsed = parseReport(mine?.lines?.length ? mine.lines : input.last_assistant_message, role);
  const claimed = parsed.facts.find((one) => one.kind === "built");
  // read before this stop's own row: that write drops a cut-off line
  const message = [...(mine?.lines || []), input.last_assistant_message].join("\n"), proof = claimed || saysDone(report) ? proofOf(ctx, { id, role, commit: claimed?.data.commit, message }) : {};
  // the run log (switch part D): one row per agent's end; a failure is a hook-failed fact, never a failed stop
  try { require("../lib/agent-runs").appendAgentRun({ state: ctx.store.dir, config: ctx.store.config }, { input, mine, story: id, report, now: ctx.now }); } catch (error) { failed(ctx, error); }
  if (!id) return 0;
  const agentId = input.agent_id || mine?.agentId || null;
  fact(ctx, id, "agent-stopped", { role, agentId });
  const bad = [...parsed.bad];
  // a fact or verdict line before other text counts for nothing: one finding says where they belong
  const stray = mine?.stray || (mine?.handed || mine?.lines?.length ? null : strayOf(input.last_assistant_message)[0]);
  if (stray) bad.push({ line: stray, kind: "stray", why: "fact and verdict lines are the report's last lines, after \"Processes left\"" });
  const blocked = (kind) => bad.some((one) => one.kind === kind);
  for (const one of parsed.facts) {
    const refused = require("../story/facts").authorProblem({ kind: one.kind, by: role }, ctx.store.dir, id);
    const invalid = refused || (one.kind === "tests-written" && role === "builder" ? lib.testsProblem(ctx, one.data, id) : one.kind === "built" ? proof.why : one.kind === "critiqued" ? require("../story/spec-ready").critiqueProblem(ctx.root, one.data) : null);
    if (invalid) bad.push({ line: `fact: ${one.kind}`, kind: one.kind, why: invalid }); else fact(ctx, id, one.kind, { agentId, ...one.data, ...(one.kind === "built" ? { ...handoffOf(id, ctx), ...proof.data } : {}) });
  }
  // no fact line of that kind (and no bad one): the first line still decides, as before the fact lines
  if (!claimed && !blocked("built") && BUILDS.includes(role) && saysDone(report)) {
    if (proof.why) bad.push({ line: "DONE", kind: "built", why: proof.why }); else fact(ctx, id, "built", { agentId, ...handoffOf(id, ctx), ...proof.data });
  }
  // the reviewers' verdicts, the rounds, the round-cap question and the approval: agent-gates.js (#84 Part 0)
  const note = (text) => ctx.store.change((list) => require("../story/stories").withItem(list, String(id), (item) => require("../story/management").logReport(item, clip(text, 300), { by: "hook", now: ctx.now }), { now: ctx.now }));
  if (BUILDS.includes(role) && noPictureOf(message) && asked(ctx, id)) note(noPictureOf(message)); // #892 value 11: the reason stays in the story's log
  require("./agent-gates").judge(ctx, { fact: (...args) => fact(ctx, ...args), note, failed: (error) => failed(ctx, error) }, { id, role, agentId, report, mine, input, parsed, bad });
  // the retro intake's signals (#395): the findings and the CHANGES rounds
  for (const one of bad) lib.problem(ctx, id, "fact-line", one.kind, `${one.line}: ${one.why}`);
  // the agent's own verdict command (#884) is what its stop reports as the verdict
  const verdict = agentId ? require("../story/facts").readFacts(ctx.store.factsFile).facts.findLast((one) => one.kind === "verdict" && one.data?.agentId === agentId)?.data.verdict : null;
  if (bad.length || (verdict && verdict !== "APPROVED")) ctx.cause = { command: "agents-status stop", story: id,
    reason: bad.length ? bad.map((one) => `${one.kind}: ${one.why}`).join("; ") : `agent stopped: ${verdict}`,
    output: input.last_assistant_message || mine?.report || "agent stopped" };
  return 0;
}

function main() {
  let input;
  try { input = JSON.parse(fs.readFileSync(0, "utf8") || "{}"); } catch { return 0; }
  if (!input || typeof input !== "object") return 0;
  // The main conversation's own tool uses (no agent_id): nothing to do, before any config or state is read
  if (input.hook_event_name === "PostToolUse" && !input.agent_id) return 0;
  // A plugin's agent is named <plugin>:<agent> (the core builder is trickster:builder): its role is the agent's name
  if (input.agent_type) input.agent_type = roleOf(input.agent_type);
  if (input.tool_input?.subagent_type) input.tool_input.subagent_type = roleOf(input.tool_input.subagent_type);
  const root = process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();
  let ctx;
  try {
    if (!loadConfig(root)) return 0; // not a trickster project
    const store = openStore(root);
    ctx = { root, store, now: Number(process.env.TRICKSTER_HOOK_NOW) || Date.now(), agentsFile: path.join(store.dir, "agents-active.json"), session: input.session_id ? { session_id: String(input.session_id) } : {} };
  } catch { return 0; } // a bad config: doctor names it; the session is never blocked for it
  const handlers = { PreToolUse: { Agent: start, SubagentHandback: handBack }[input.tool_name], PostToolUse: tool, SubagentStart: begin, SubagentStop: stop };
  try { return handlers[input.hook_event_name]?.(input, ctx) ?? 0; } catch (error) { failed(ctx, error); return 0; } finally {
    lib.flush(ctx);
    try { if (ctx.cause) require("../lib/causes").hookCause(input, ctx.cause.command, ctx.cause.reason, ctx.cause); } catch { process.stderr.write("cause: could not save the cause record\n"); }
  }
}

if (require.main === module) process.exitCode = main();
module.exports = { entryOf, storyOfAgent, jobId };
