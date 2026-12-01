#!/usr/bin/env node
// Hooks PreToolUse (Agent), SubagentStart, PostToolUse (inside a subagent) and SubagentStop: the running agents keep
// their own list (<state>/agents-active.json, the status line's) and their facts: a start is agent-started (with the
// branch a job card's brief names), a SubagentStart or a tool use with no entry (a resume by message) agent-resumed,
// a stop agent-stopped (its entry off), then the facts of the report's own lines (#313 part 3, scripts/story/fact-lines.js:
// `fact: tests-written …`, `fact: built …`, `verdict: APPROVED sha=…`, each `via: hook`; a bad line writes a finding, no fact);
// with no such line a builder's DONE first line still gives built, a card-reviewer's APPROVED approved (and the
// hand-off's auto-ship, scripts/ship/auto-ship.js); the
// story's stage and agent follow from the facts. The one refusal (exit 2): a builder or Codex job started on a story
// whose card needs its tests-written fact (cards.js, the tests-first gate), a builder or test-writer start over an
// in-flight cap (mains.js heldBy; the capped fact is left), or naming no story while prGate.testsFirst
// is set (a builder's brief is `trickster story card brief`). A plugin's agent `trickster:builder` is role builder.
// Anything else never blocks: bad input or
// an error exits 0, a failure is a hook-failed fact. Tests: test/phase4-tests-first.test.js.
const fs = require("node:fs");
const { execFileSync } = require("node:child_process");
const path = require("node:path");
const { readJson, writeJson, withLock } = require("../lib/artifacts");
const { loadConfig } = require("../lib/config");
const { openStore } = require("../story/store");
const { gateRefusal, mainStoryRefusal } = require("../story/cards");
const { parseReport, linesOf, strayOf } = require("../story/fact-lines");

const HOOK = "agents-status";
const THROTTLE_MS = 20000;
const STALE_MS = 12 * 3600000;
const BUILDS = ["builder", "codex"];
const clip = (text, max) => String(text ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const firstLine = (text) => clip(String(text || "").split("\n").find((line) => line.trim()) || "", 200);
const roleOf = (name) => String(name).replace(/^[\w.-]+:/, "");
const jobId =(job) => Number(/^#(\d+)(?!\d)/.exec(String(job ?? ""))?.[1]) || null;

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

/** The open leaf story: an explicit card's id, else the brief's only distinct id; never guess among several */
function storyIn(prompt, items) {
  const text = String(prompt || "");
  const card = /\bcard on story #(\d+)(?!\d)/i.exec(text);
  const ids = card ? [Number(card[1])] : [...new Set([...text.matchAll(/#(\d+)(?!\d)/g)].map((one) => Number(one[1])))];
  if (ids.length !== 1) return null;
  return items.find((item) => item.id === ids[0] && item.stage !== "done" && !mainStoryRefusal(items, item)) || null;
}

const entryFor = (role, story, since, more = {}) => ({ role, job: clip(`#${story.id} ${story.title || ""}`, 40), since, ...more });

function start(input, ctx) {
  // no subagent_type: Claude Code's general-purpose agent (#386)
  const role = input.tool_input?.subagent_type || "general-purpose";
  // Away's time ran out (switch part D, value 3): nothing new builds until the owner is back; running agents finish their step
  if (["builder", "test-writer", "codex"].includes(role)) {
    const mode = require("../lib/workflow-mode");
    try { mode.currentMode(ctx.root, ctx.store.config); } catch { /* an unreadable mode never blocks */ }
    if (mode.awayEndedAt(ctx.root)) { process.stderr.write("Blocked: Away's time is up: nothing new starts until the owner is back (their next message clears this)\n"); return 2; }
  }
  const prompt = input.tool_input?.prompt || "";
  const since = new Date(ctx.now).toISOString();
  const story = storyIn(prompt, ctx.store.read().items);
  if (!story && BUILDS.includes(role) && (ctx.store.config.prGate?.testsFirst || []).length) {
    process.stderr.write(`Blocked: a ${role} start names no story: its brief is \`trickster story card brief <id>\` ("Job card on story #<id>, branch <b>"), so the tests-first gate can check it\n`);
    return 2;
  }
  if (!story) { edit(ctx, (entries) => [...entries, { role, job: clip(input.tool_input?.description || role, 60), since }]); return 0; }
  const refusal = BUILDS.includes(role) ? gateRefusal(ctx.store, story, { for: role }) : null;
  if (refusal) { process.stderr.write(`Blocked: ${refusal}\n`); return 2; }
  // a builder or test-writer start over an in-flight cap: refused, naming the cap and the stories in flight; the cap fact keeps the story in To do
  const held = ["builder", "test-writer"].includes(role) ? require("../story/mains").heldBy(ctx.store.read(), story, ctx.store.config) : null;
  if (held) {
    fact(ctx, story.id, "agent-started", { role });
    process.stderr.write(`Blocked: #${story.id} is held by ${held.cap} (${held.reason}): finish one in flight first, or raise stories.caps.${held.cap} in trickster.config.json\n`);
    return 2;
  }
  edit(ctx, (entries) => [...entries, entryFor(role, story, since)]);
  const card = /card on story #(\d+), branch ([\w./-]*[\w-])/i.exec(prompt);
  fact(ctx, story.id, "agent-started", { role, ...(card && Number(card[1]) === story.id ? { branch: card[2] } : {}) });
  return 0;
}

/** The entry of an agent: by its id, else the oldest of its role nobody claimed yet; a cloud session's entry is never a local agent's (#386) */
const entryOf = (entries, input) => entries.find((entry) => !entry.cloud && input.agent_id && entry.agentId === input.agent_id)
  || entries.find((entry) => !entry.cloud && entry.role === input.agent_type && !entry.agentId);

/** The story of an agent with no entry, from the facts: its own id's last fact, else its role's last start never stopped */
function storyOfAgent(input, ctx) {
  const { facts } = require("../story/facts").readFacts(ctx.store.factsFile);
  const own = facts.findLast((one) => one.story && input.agent_id && one.data?.agentId === input.agent_id);
  if (own) return own.story;
  const at = facts.findLastIndex((one) => one.kind === "agent-started" && one.data?.role === input.agent_type);
  if (at < 0) return null;
  const stopped = facts.slice(at + 1).some((later) => later.story === facts[at].story && later.kind === "agent-stopped");
  return stopped ? null : facts[at].story;
}

/** A resumed agent (no start event) or one whose entry expired: its entry made again, fact agent-resumed; on no story, listed under its role and id (#386) */
function resume(input, ctx) {
  const ref = storyOfAgent(input, ctx);
  const id = Number(String(ref ?? "").replace(/^[a-z]-/, "")) || null;
  const since = new Date(ctx.now).toISOString();
  if (!id) { edit(ctx, (entries) => (entries.some((one) => one.agentId === input.agent_id) ? null : [...entries, { role: input.agent_type, job: input.agent_type, since, agentId: input.agent_id }])); return; }
  const items = ctx.store.read().items;
  const story = items.find((one) => one.id === id) || { id, title: "" };
  if (mainStoryRefusal(items, story)) return;
  edit(ctx, (entries) => (entries.some((one) => one.agentId === input.agent_id) ? null : [...entries, entryFor(input.agent_type, story, since, { agentId: input.agent_id })]));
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

function tool(input, ctx) {
  if (!input.agent_id || !input.agent_type) return 0;
  let missing = false;
  const update = (entries) => {
    const mine = entryOf(entries, input);
    if (!mine) { missing = true; return null; }
    // The hand-back's message is the agent's real report: its first line waits on the entry for the stop
    if (input.tool_name === "SubagentHandback") {
      const report = firstLine(input.tool_input?.message);
      const lines = linesOf(input.tool_input?.message).slice(0, 8).map((line) => clip(line, 300));
      const stray = strayOf(input.tool_input?.message)[0];
      return report ? Object.assign(mine, { report, agentId: input.agent_id }, lines.length ? { lines } : {}, stray ? { stray: clip(stray, 300) } : {}) && entries : null;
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

/** The builder's saved hand-off as the built fact carries it (status, branch, tests); none: nothing */
function handoffOf(id, ctx) {
  const saved = readJson(path.join(ctx.store.dir, "handoffs", `${id}.json`), null, { warn: () => {} });
  return saved ? { handoff: { status: saved.status, branch: saved.branch, tests: saved.tests } } : {};
}

/** The head commit of the branch the story's agent was started on (the card's brief names it), or null when none is known or it does not resolve */
function branchHead(ctx, id) {
  const { facts } = require("../story/facts").readFacts(ctx.store.factsFile);
  const branch = facts.findLast((one) => one.kind === "agent-started" && Number(String(one.story).replace(/^[a-z]-/, "")) === id && one.data?.branch)?.data.branch;
  if (!branch || !/^[\w./][\w./-]*$/.test(branch)) return null;
  try { return { branch, head: execFileSync("git", ["rev-parse", "--verify", "--quiet", `${branch}^{commit}`], { cwd: ctx.root, encoding: "utf8", windowsHide: true, timeout: 20000, stdio: ["ignore", "pipe", "ignore"] }).trim() }; } catch { return null; }
}

function stop(input, ctx) {
  if (!input.agent_id && !input.agent_type) return 0;
  // The entry off first: whatever fails after it, the agent never stays on the list
  let mine = null;
  edit(ctx, (entries) => { mine = entryOf(entries, input) || null; return mine ? entries.filter((entry) => entry !== mine) : null; });
  const ref = mine ? jobId(mine.job) : storyOfAgent(input, ctx);
  const id = Number(String(ref ?? "").replace(/^[a-z]-/, "")) || null;
  // the run log (switch part D): one row per agent's end; a failure is a hook-failed fact, never a failed stop
  try { require("../lib/agent-runs").appendAgentRun({ state: ctx.store.dir, config: ctx.store.config }, { input, mine, story: id, report: mine?.report || firstLine(input.last_assistant_message), now: ctx.now }); } catch (error) { failed(ctx, error); }
  if (!id) return 0;
  const role = mine?.role || input.agent_type;
  const report = mine?.report || firstLine(input.last_assistant_message);
  const agentId = input.agent_id || mine?.agentId || null;
  fact(ctx, id, "agent-stopped", { role, agentId });
  // The report's own fact and verdict lines: the hand-back's (kept on the entry), else the last message's
  const parsed = parseReport(mine?.lines?.length ? mine.lines : input.last_assistant_message, role);
  // A report goes to the story's log, never a step (#276)
  // more(): the facts written with the entry, decided inside the store's lock
  const log = (type, text, fields, more) => ctx.store.change((list) => {
    const done = require("../story/stories").withItem(list, String(id), (item) => require("../story/management").logEntry(item, type, clip(text, 300), { by: "hook", now: ctx.now, fields, kind: type === "report" ? "report" : undefined }), { now: ctx.now });
    return done.error || !more ? done : { ...done, facts: [...(done.facts || []), ...more()] };
  });
  const note = (text) => ctx.store.change((list) => require("../story/stories").withItem(list, String(id), (item) => require("../story/management").logReport(item, clip(text, 300), { by: "hook", now: ctx.now }), { now: ctx.now }));
  const bad = [...parsed.bad];
  // a fact or verdict line before other text counts for nothing: one finding says where they belong
  const stray = mine?.stray || strayOf(input.last_assistant_message)[0];
  if (stray) bad.push({ line: stray, kind: "stray", why: "fact and verdict lines are the report's last lines, after \"Processes left\"" });
  // a verdict on another commit than the branch's head judged older work: no approval from it
  const head = parsed.verdict ? branchHead(ctx, id) : null;
  if (head && !head.head.toLowerCase().startsWith(parsed.verdict.sha.toLowerCase())) {
    bad.push({ line: `verdict: ${parsed.verdict.verdict} sha=${parsed.verdict.sha}`, kind: "verdict", why: `its sha is not the head of ${head.branch} (${head.head.slice(0, 9)})` });
    parsed.verdict = null;
  } else if (head && head.head.toLowerCase() !== parsed.verdict.sha.toLowerCase()) bad.push({ line: `verdict: ${parsed.verdict.verdict} sha=${parsed.verdict.sha}`, kind: "verdict-sha", why: `no verdict fact: the sha is not the full head of ${head.branch} (#392)` });
  const blocked = (kind) => bad.some((one) => one.kind === kind);
  for (const one of parsed.facts) {
    const refused = require("../story/facts").authorProblem({ kind: one.kind, by: role }, ctx.store.dir, id);
    if (refused) bad.push({ line: `fact: ${one.kind}`, kind: one.kind, why: refused }); else fact(ctx, id, one.kind, { agentId, ...one.data, ...(one.kind === "built" ? handoffOf(id, ctx) : {}) });
  }
  // no fact line of that kind (and no bad one): the first line still decides, as before the fact lines
  if (!parsed.facts.some((one) => one.kind === "built") && !blocked("built") && BUILDS.includes(role) && /^DONE(?!_WITH_CONCERNS)/.test(report)) fact(ctx, id, "built", { agentId, ...handoffOf(id, ctx) });
  // risky route (#392): approved once, when this report's verdict fact makes the card and security reviewers' APPROVED meet on one full sha
  const risky = ctx.store.read().items.find((one) => one.id === id)?.route?.path === "risky";
  let approved = !risky && role === "card-reviewer" && (parsed.verdict ? parsed.verdict.verdict === "APPROVED" : !blocked("verdict") && /^APPROVED/.test(report));
  if (approved) fact(ctx, id, "approved", { agentId });
  const said = parsed.verdict && head?.head.toLowerCase() === parsed.verdict.sha.toLowerCase() && { role, verdict: parsed.verdict.verdict, sha: head.head }; // only on the full resolved head
  let risen = false; const refs = [String(id), require("../story/clone").refOf(id, ctx.store.clone())];
  const both = (facts) => ["card-reviewer", "security-reviewer"].every((who) => require("../story/facts").verdictAt(facts, refs, who, said.sha) === "APPROVED");
  for (const one of bad) log("finding", `fact line not recorded: "${clip(one.line, 150)}": ${one.why}`, { sha: /commit=([0-9a-f]{7,40})/i.exec(one.line)?.[1] || "none" });
  const logged = parsed.verdict && log("report", `${role}: ${parsed.verdict.verdict} sha=${parsed.verdict.sha}${report ? ` (${report})` : ""}`, { role, ...parsed.verdict },
    () => {
      if (!said) return [];
      const before = require("../story/facts").readFacts(ctx.store.factsFile).facts, added = { story: String(id), kind: "verdict", by: "hook", data: said };
      risen = risky && !both(before) && both([...before, added]);
      return [added];
    });
  if (!parsed.verdict && report) note(`${role}: ${report}`);
  if (risen && !logged?.error) approved = true; // a refused write records nothing: no approval from it
  if (risky && approved) fact(ctx, id, "approved", { agentId, sha: said.sha });
  if (approved) note(require("../ship/auto-ship").autoShip(ctx.root, ctx.store, id)); // #228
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
    ctx = { root, store, now: Number(process.env.TRICKSTER_HOOK_NOW) || Date.now(), agentsFile: path.join(store.dir, "agents-active.json") };
  } catch { return 0; } // a bad config: doctor names it; the session is never blocked for it
  const handlers = { PreToolUse: input.tool_name === "Agent" ? start : null, PostToolUse: tool, SubagentStart: begin, SubagentStop: stop };
  try { return handlers[input.hook_event_name]?.(input, ctx) ?? 0; } catch (error) { failed(ctx, error); return 0; }
}

if (require.main === module) process.exitCode = main();
module.exports = { storyIn, entryOf };
