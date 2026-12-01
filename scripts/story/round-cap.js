// The round-cap question (#84 Part 0, docs/specs/orchestrator-guardrails-parts.md; work-router Part 3): the question step
// the agent-stop hook writes after `review.fixRounds` fix rounds, and the owner's four answers to it. Only
// `trickster story answer` (never under TRICKSTER_AGENT) and the dashboard's answer button close it; each answer resolves
// the step first (a story with an open step can neither merge nor be resolved), then does its effects.
// Tests: test/journeys/guardrails-answers.test.js, guardrails-rounds.test.js, guardrails-threats.test.js.
const S = require("./stories");
const Inbox = require("./inbox");
const { clean, clip, refused } = require("./text");
const { makeStep, askLine, isRoundCap } = require("./steps");

const WORDS = ["more", "accept", "split", "drop"];
const MAX_REASON = 200;
const MAX_POINTS = 2000;
const USAGE = `A round-cap question is answered with one of: more, accept, split, drop: <reason> (the reason is required, at most ${MAX_REASON} characters)`;
const openOf = (item) => (item?.steps || []).find((step) => isRoundCap(step) && !step.done) || null;

/** "more" | "accept" | "split" | "drop: <reason>" → { word, reason, text } or { error } */
function parse(value) {
  const text = clean(value);
  const found = /^(more|accept|split|drop)(?:\s*:\s*(.*))?$/i.exec(text);
  if (!found) return { error: USAGE };
  const word = found[1].toLowerCase();
  const reason = (found[2] || "").trim();
  if (word === "drop" && (!reason || reason.length > MAX_REASON)) return { error: USAGE };
  return { word, reason, text };
}

/** The question's text: the findings, cut at 2000 code points with the `more:` pointer to the hand-off */
function questionText(id, fixRounds, findings, more) {
  const head = `Round cap: #${id} still CHANGES after ${fixRounds} fix rounds. Open findings: `;
  const text = head + (findings.join("; ") || "none listed");
  if ([...text].length <= MAX_POINTS) return text;
  const tail = ` … more: ${more}`;
  return `${[...text].slice(0, MAX_POINTS - [...tail].length).join("")}${tail}`;
}

/** The item with its question step added (written by the hook, on `sha`, holding `findings`) or its open one joined by them */
function ask(item, { sha, findings, fixRounds, more, now }) {
  const open = (item.steps || []).find((step) => isRoundCap(step) && step.by === "hook" && !step.done);
  const at = new Date(now).toISOString();
  if (open) {
    if (open.sha !== sha || !findings.length) return item;
    const joined = [...new Set([...(open.findings || []), ...findings])].slice(0, 60);
    const text = questionText(item.id, fixRounds, joined, more);
    const needs = String(item.needs || "").split("\n").map((line) => (line.startsWith(askLine(open.id)) ? `${askLine(open.id)} ${clip(text, 160)}` : line)).join("\n");
    return { ...item, steps: item.steps.map((step) => (step === open ? { ...step, text: clean(text), findings: joined } : step)), needs, updatedAt: at };
  }
  const id = item.nextStep || Math.max(1, ...(item.steps || []).map((step) => step.id + 1));
  const text = questionText(item.id, fixRounds, findings, more);
  const step = { ...makeStep(id, text, { now, stage: item.stage, type: "question" }), by: "hook", sha, findings };
  const needs = [item.needs, `${askLine(id)} ${clip(text, 160)}`].filter(Boolean).join("\n");
  return { ...item, steps: [...(item.steps || []), step], nextStep: id + 1, needs, updatedAt: at };
}

/**
 * The answer to the story's question step `stepId` as one list change: the step resolved by the owner with its decision
 * entry (source `source`, `at` the step's doneAt), then the effects of accept (each open finding one Inbox idea, `approved`
 * forced), split (the findings to a new story, then as accept) or drop (the caller then runs `finish`).
 * → { list, item, facts, drop? } or a refusal
 */
function answer(list, id, stepId, value, { now, source = "owner", config, kinds }) {
  const found = S.find(list, id);
  if (found.error) return found;
  const step = found.item.steps.find((one) => one.id === Number(stepId));
  if (!step) return refused(404, `No step ${stepId} in #${found.item.id}`);
  if (step.done) return refused(409, `Step ${step.id} of #${found.item.id} is answered already`);
  const parsed = parse(value);
  if (parsed.error) return refused(400, parsed.error);
  let result = S.stepStory(list, found.item.id, { step: step.id, answer: parsed.text, ruling: true }, { by: "owner", now });
  if (result.error) return result;
  const done = result.item.steps.find((one) => one.id === step.id);
  const entry = { at: done.doneAt, by: "you", type: "decision", kind: "decision", source, text: `${clip(step.text, 150)} · You: ${parsed.text}` };
  const item = { ...result.item, log: [...(result.item.log || []), entry] };
  let next = { ...result.list, items: result.list.items.map((one) => (one.id === item.id ? item : one)) };
  const findings = step.findings || [];
  const facts = [];
  if (parsed.word === "accept") {
    for (const finding of findings) {
      const idea = Inbox.idea(next, `from #${item.id}: ${finding}`, { by: "you", now, config });
      if (idea.error) return idea;
      next = idea.list;
    }
  }
  if (parsed.word === "split") {
    const made = S.addStory(next, { title: `Findings of the round cap on #${item.id}`, details: findings.join("\n") || "none listed" }, { by: "you", now, config, kinds });
    if (made.error) return made;
    next = made.list;
  }
  if (["accept", "split"].includes(parsed.word)) facts.push({ story: String(item.id), kind: "approved", by: "owner", via: "forced", ts: done.doneAt, data: { reason: `round-cap ${parsed.word}: ${findings.length} open findings accepted` } });
  return { status: 200, id: item.id, list: next, item: next.items.find((one) => one.id === item.id), updatedAt: item.updatedAt, facts,
    ...(parsed.word === "drop" ? { drop: { pr: item.link?.pr || null, reason: parsed.reason } } : {}) };
}

/** After a drop's answer: the story's linked PR closed through gh (an argument array, the reason one argument), then the story resolved wont-do; the branch is kept */
function finish(store, id, drop, { now, env = process.env } = {}) {
  const resolve = (list) => require("./resolve").resolve(list, String(id), "wont-do", { reason: drop.reason }, { by: "you", now });
  const dry = resolve(store.read());
  if (dry.error) return dry;
  if (drop.pr) {
    try { require("../lib/gh").gh(["pr", "close", String(drop.pr), "--comment", drop.reason], { cwd: store.root, env }); } catch (error) { return refused(502, `The question is answered, but gh did not close PR #${drop.pr}: ${error.message}; close it, then trickster story resolve ${id} wont-do --reason "<reason>"`); }
  }
  return store.change((list) => resolve(list));
}

module.exports = { WORDS, USAGE, isRoundCap, openOf, parse, questionText, ask, answer, finish };
