// An agent's fact lines are never lost (#984): when its start was not recorded (the hook was
// killed), its story comes from its own brief, the first user entry of its transcript, under the start's gates; a fact line that
// is not recorded is queued for the main conversation. Also the start's step times when it runs slow.
// Tests: test/story/facts-kept.test.js, test/story/facts-kept-rules.test.js.
const fs = require("node:fs");
const path = require("node:path");
const lib = require("./agents-status-lib");
const { gateRefusal, batchRefusal } = require("../story/cards");
const { parseReport } = require("../story/fact-lines");

const SLOW_MS = 20000;

/** mark(step): once the hook runs over `limit`, its step times so far are saved after each step, so a later kill keeps them */
function stepTimer(file, { limit = SLOW_MS, now = Date.now, from = now() } = {}) {
  const steps = [];
  let last = from;
  // shortcut: a step that never returns is not named, only the ones before it; a watcher process would be needed
  return (step) => {
    const at = now();
    steps.push([step, at - last]);
    last = at;
    if (at - from > limit) try { fs.appendFileSync(file, `${JSON.stringify({ at: new Date(at).toISOString(), ms: at - from, steps })}\n`); } catch (error) { process.stderr.write(`trickster: step times not saved: ${error.message}\n`); }
  };
}

/** The agent's brief: undefined (the event names no transcript), null (not trusted or not written yet), else the text */
function briefOf(input, ctx) {
  if (ctx.brief !== undefined) return ctx.brief;
  const main = input.transcript_path;
  const file = input.agent_transcript_path
    || (typeof main === "string" && main.endsWith(".jsonl") && /^[\w-]+$/.test(input.agent_id || "") ? path.join(main.slice(0, -6), "subagents", `agent-${input.agent_id}.jsonl`) : null);
  if (!file) return main ? null : undefined;
  ctx.brief = null;
  if (!require("../lib/agent-runs").trusted(file)) return null;
  try {
    for (const line of require("../lib/transcript").lines(file)) {
      let entry;
      try { entry = JSON.parse(line); } catch { continue; }
      if (entry?.type !== "user") continue;
      const content = entry.message?.content;
      const texts = typeof content === "string" ? [content] : (Array.isArray(content) ? content : []).map((block) => (block?.type === "text" ? String(block.text) : ""));
      ctx.brief = texts.filter((text) => !text.trimStart().startsWith("<system-reminder>")).join("\n");
      break;
    }
  } catch (error) { process.stderr.write(`trickster: brief not read: ${error.message}\n`); }
  return ctx.brief;
}


/** The branch and lens a brief names for story `id` */
function briefFields(prompt, id) {
  const card = /card on story #(\d+), branch ([\w./-]*[\w-])/i.exec(prompt);
  const lens = /^Lens:[ \t]*([a-z][a-z0-9-]{0,39})[ \t]*$/m.exec(prompt)?.[1];
  return { ...(card && Number(card[1]) === id ? { branch: card[2] } : {}), ...(lens ? { lens } : {}) };
}

/** The start's gates: { why } (refused; `held`: by an in-flight cap), else { head } */
function startGates(ctx, role, story, prompt, mark = () => {}, { recovering = false } = {}) {
  const refusal = ["builder", "codex", "test-writer"].includes(role) ? (!recovering && require("../story/round-cap").startRefusal(story)) || (!recovering && batchRefusal(ctx.store, story)) || gateRefusal(ctx.store, story, { for: role }) : null;
  mark("card gate");
  if (refusal) return { why: refusal };
  // a builder or test-writer start over an in-flight cap: refused, naming the cap and the stories in flight
  const held = ["builder", "test-writer"].includes(role) ? require("../story/one-list").heldBy(ctx.store.read(), story, ctx.store.config, ctx.root) : null;
  mark("in-flight caps");
  if (held) return { held: true, why: `#${story.id} is held by ${held.cap} (${held.reason}): finish one in flight first, or raise ${held.knob || `stories.caps.${held.cap}`} in trickster.config.json` };
  // #715: a reviewer starts on a built story at once, beside the check (review-gate.js reads no check state); only its brief's branch is refused
  const gate = require("./review-gate").atStart(ctx, { role, story, prompt });
  mark("review gate");
  return gate?.refused ? { why: gate.refused } : { head: gate?.head };
}

/** The story of a lost start, from the brief: { story, data } or { why } */
function recover(ctx, role, brief) {
  if (typeof brief !== "string") return { why: "its brief could not be read" };
  const gates = require("./agent-gates");
  const found = gates.storyIn(brief, ctx.store.read().items, { done: gates.reviewersOf(require("../lib/own-agents").configFor(ctx.root, ctx.store.config, role)).includes(role) });
  if (!found.story) return { why: `its brief ${found.why || found.main}` };
  const gate = startGates(ctx, role, found.story, brief, undefined, { recovering: true });
  return gate.why ? { story: null, refused: found.story.id, why: gate.why } : { story: found.story, data: briefFields(brief, found.story.id) };
}

/** #1172: the lens of this agent's run, from a record made for it alone: its brief, else its own latest fact that holds one
 *  → { lens } (null: plain), or null: not knowable */
function lensOf(input, ctx, id) {
  const brief = briefOf(input, ctx);
  if (typeof brief === "string") return { lens: briefFields(brief, id).lens || null };
  const { facts } = require("../story/facts").readFacts(ctx.store.factsFile);
  const own = facts.findLast((one) => input.agent_id && one.data?.agentId === input.agent_id && "lens" in one.data);
  return own ? { lens: own.data.lens || null } : null;
}

/** The story of a stopping agent: its entry, its own facts, else its brief; the role guess only when the event names no transcript */
function identify(mine, input, ctx, role) {
  const num = (ref) => Number(String(ref ?? "").replace(/^[a-z]-/, "")) || null;
  const known = lib.jobId(mine?.job) || num(lib.ownStory(input, ctx));
  if (known) return { id: known, lens: mine ? undefined : lensOf(input, ctx, known)?.lens };
  const brief = briefOf(input, ctx);
  if (brief === undefined) return { id: lib.storyId(mine, input, ctx) };
  const found = recover(ctx, role, brief);
  return found.story ? { id: found.story.id, lens: found.data.lens } : { id: null, refused: found.refused, why: found.why };
}

/** A resumed agent (no start event) or one whose entry has no story: its entry made again, fact agent-resumed; on no story, listed under its role and id (#386) */
function resume(input, ctx) {
  const role = input.agent_type;
  let id = Number(String(lib.ownStory(input, ctx) ?? "").replace(/^[a-z]-/, "")) || null;
  let data = {};
  let story = null;
  let briefed = false;
  if (!id) {
    const brief = briefOf(input, ctx);
    if (brief === undefined) id = Number(String(lib.storyOfAgent(input, ctx) ?? "").replace(/^[a-z]-/, "")) || null;
    else if (brief !== null) {
      const found = recover(ctx, role, brief);
      briefed = true;
      if (found.story) { story = found.story; id = story.id; data = found.data; }
    }
  }
  const since = new Date(ctx.now).toISOString();
  const others = (entries) => entries.filter((one) => one.agentId !== input.agent_id);
  if (!id) {
    lib.edit(ctx, (entries) => [...others(entries), { role, job: role, since, ...entries.find((one) => one.agentId === input.agent_id), agentId: input.agent_id, ...ctx.session, ...(briefed ? { briefed } : {}) }]);
    return;
  }
  const items = ctx.store.read().items;
  story ||= items.find((one) => one.id === id) || { id, title: "" };
  const reviewer = require("./agent-gates").reviewersOf(require("../lib/own-agents").configFor(ctx.root, ctx.store.config, role)).includes(role);
  const known = reviewer ? lensOf(input, ctx, id) : null;
  const lens = known?.lens || data.lens;
  lib.edit(ctx, (entries) => [...others(entries), lib.entryFor(role, story, since, { agentId: input.agent_id, ...ctx.session, ...(lens ? { lens } : {}), ...(reviewer && !known ? { lensUnknown: true } : {}) })]);
  lib.fact(ctx, id, "agent-resumed", { role, agentId: input.agent_id, ...data, ...(known ? { lens: known.lens } : {}) });
}

// A SubagentStop's added context goes to the subagent, so the lines wait in a file for the session's main conversation

/** Rule 3: queues the report's fact lines that are not recorded. Only a line that parses gets a record command (its values
 *  then hold no quote); the command is a repair (--force) the main conversation decides on */
function tell(ctx, source, role, { why, refused }) {
  const { facts, bad } = parseReport(source, role);
  const rows = [
    ...facts.map(({ kind, data }) => `fact: ${kind} ${Object.entries(data).map((pair) => pair.join("=")).join(" ")}\n  repair, only if you accept it: trickster story fact ${refused || "<id>"} ${kind} --force "<reason>" --data '${JSON.stringify(data)}'`),
    ...bad.map((one) => `${one.line.slice(0, 300)}\n  not a valid fact line, no command (${one.why.slice(0, 200)})`),
  ];
  if (!rows.length) return;
  const cause = `${refused ? "the start's gate refused it: " : ""}${String(why).replace(/\s+/g, " ").slice(0, 300)}`;
  fs.appendFileSync(lib.queueOf(ctx.store.dir, ctx.session.session_id), `${JSON.stringify(`trickster: the ${role} agent's fact lines were NOT recorded (${cause}):\n${rows.join("\n")}`)}\n`);
}

/** The main conversation's next tool use gets the queued lines, once: the rename lets only one hook take them */
function deliver(file) {
  const taken = `${file}.${process.pid}`;
  try { fs.renameSync(file, taken); } catch { return; } // another hook took it
  const texts = fs.readFileSync(taken, "utf8").split("\n").flatMap((line) => { try { return [JSON.parse(line)]; } catch { return []; } });
  fs.rmSync(taken, { force: true });
  if (texts.length) process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: "PostToolUse", additionalContext: [...new Set(texts)].join("\n") } }));
}

module.exports = { stepTimer, briefOf, briefFields, startGates, lensOf, identify, resume, tell, deliver };
