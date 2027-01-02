// Typed steps (#438): tasks serve a Done-when line, questions wait for an answer; 10 open at most.
// Parked is a resolution, never a step type.
// Tests: test/story/story-types.test.js, test/unit/story-management-rules.test.js.
const { clean, clip, iso, refused } = require("./text");
const { resolution } = require("./management");

const MAX_OPEN = 10;
const MAX_POINTS = 2000;
const points = (text) => [...text].length;
const tooMany = (id) => `#${id} has ${MAX_OPEN} open steps, the most a story keeps: split the story, or park a step as an idea (trickster story idea "<text>", then trickster story step drop ${id}.<step> --why "<text>")`;
/** A text over 2000 code points: its refusal with its length (never cut), else null */
const tooLong = (text) => (points(text) > MAX_POINTS ? `A step is ${MAX_POINTS} characters at most (Unicode code points); this one is ${points(text)}: shorten it, the rest goes in the story's details` : null);
const askLine = (id) => `Answer step ${id}:`;
/** The hook's round-cap question (#84 Part 0): only `story answer` or the dashboard's answer closes it (change.ruling) */
const isRoundCap = (step) => step?.type === "question" && /^Round cap: #\d+/.test(step.text);
const capRefusal = (id, step) => `#${id}.${step.id} is a round-cap question: answer it (trickster story answer ${id}.${step.id} "more|accept|split|drop")`;

function makeStep(id, value, { now, done = false, by = "claude", type = "task", serves } = {}) {
  const text = clean(value);
  return { id, type, text, ...(type === "question" ? { answer: null } : serves === undefined ? {} : { serves: Number(serves) }), done, at: iso(now), addedAt: iso(now),
    ...(done ? { doneBy: by, doneAt: iso(now), resolution: resolution("done", {}, by, now) } : {}) };
}

// A step resolved other than done (moved, duplicate, wont-do, parked) has no tick and is not one of the open steps.
const noTick = (step) => Boolean(step.resolution) && step.resolution.kind !== "done";
const isFolded = (step) => Number.isInteger(step?.from);
/** The one meaning of an open step (#1273 value 8): not ticked and not ended (moved, dropped, parked, duplicate) */
const isOpenStep = (step) => !step.done && !noTick(step);
const openSteps = (steps) => steps.filter((step) => !isFolded(step) && isOpenStep(step)).length;
const canFold = (item, source) => item.stage !== "done" && (!item.resolution || item.resolution.kind === "parked") && !source.resolution?.merged && source.closedBy?.by !== "merge"
  && !(source.resolution?.kind === "done" && source.resolution.pr) && !(source.stage === "done" && !source.resolution && source.link?.pr);
const foldedRefusal = (id, step) => `#${id}.${step.id} is a folded wish: only the main conversation ticks or resolves it`;

/** New folds only: the source id makes a repeated command or fact replay idempotent. */
function foldStep(item, source, { text = `from #${source.id}: ${source.title}`, ...options } = {}) {
  if (!canFold(item, source) || item.steps.some((step) => step.from === source.id)) return { item };
  return changeStep(item, { add: text, from: source.id }, options);
}
/** The steps a count shows (the panel's `Steps · d/t`, a card's `☑ d/t`): those with a tick, d of them done */
function stepCount(steps = []) {
  const counted = steps.filter((step) => !noTick(step));
  return { done: counted.filter((step) => step.done).length, total: counted.length };
}

/** A question's answer: the step done with it, its needs-you line gone; else a refusal */
function answerStep(item, steps, at, value, { now, by }) {
  const step = steps[at];
  if (step.type !== "question") return refused(409, `Step ${step.id} of #${item.id} is not a question`);
  const answer = clean(value);
  if (!answer) return refused(400, "Write the answer first");
  if (tooLong(answer)) return refused(400, tooLong(answer).replace("A step", "An answer"));
  steps[at] = { ...step, answer, done: true, doneBy: by, doneAt: iso(now), resolution: resolution("done", {}, by, now) };
  const needs = String(item.needs || "").split("\n").filter((line) => line && !line.startsWith(askLine(step.id))).join("\n") || null;
  return { item: { ...item, steps, needs } };
}

/** #1273 value 11: the one question the dashboard shows, the round cap else the oldest; null: none has a needs-you line */
function shownQuestion(item) {
  const lines = String(item.needs || "").split("\n");
  const open = (item.steps || []).filter((step) => step.type === "question" && !step.done && !noTick(step) && lines.some((line) => line.startsWith(askLine(step.id))));
  return open.find(isRoundCap) || open.sort((a, b) => a.id - b.id)[0] || null;
}

/** The item as the dashboard shows it: only the shown question's needs-you line, so a reply is to what it reads */
function shownNeeds(item) {
  const step = shownQuestion(item);
  if (!step) return item;
  return { ...item, needs: item.needs.split("\n").find((line) => line.startsWith(askLine(step.id))) };
}

/** change: { add, done, question } adds a step; { step, done } ticks or unticks it; { step, answer } answers a question */
function changeStep(item, change, { now, by = "claude", agent = false, lines = item.doneWhen || [] } = {}) {
  const steps = [...(item.steps || [])];
  let nextStep = item.nextStep || Math.max(1, ...steps.map((step) => step.id + 1));
  let { needs } = item;
  if (change.add !== undefined) {
    if (agent) return refused(403, `Agents add ideas, not steps: story idea "<text>" --from ${item.id}`);
    const type = change.type || (change.question ? "question" : "task");
    if (!["task", "question"].includes(type)) return refused(400, "Usage: story step add <id> task|question \"<text>\" [--serves <n>]");
    const text = clean(change.add);
    if (!text) return refused(400, "Write the step first");
    if (require("./migrate-steps").AGENT_REPORT.test(text)) return refused(400, `A report is not a step: trickster story log ${item.id} --kind report --role <agent> --verdict <verdict> "<text>"`);
    if (require("./migrate-steps").IDEA.test(text)) return refused(400, `An idea is not a step: story idea "<text>" --from ${item.id}`);
    if (tooLong(text)) return refused(400, tooLong(text));
    if (!isFolded(change) && !change.done && openSteps(steps) >= MAX_OPEN) return refused(400, tooMany(item.id));
    const serves = Number(change.serves);
    if (!isFolded(change) && type === "task" && (!Number.isInteger(serves) || serves < 1 || serves > lines.length)) {
      return refused(400, `A task serves a Done-when line: --serves <1-n> (#${item.id} has: ${lines.map((line, at) => `${at + 1}. ${line}`).join("; ") || "no lines"})`);
    }
    const session = type === "question" ? process.env.CLAUDE_CODE_SESSION_ID : null; // #1273 value 12: who hears the answer
    const step = { ...makeStep(nextStep++, text, { now, by, done: Boolean(change.done), type, ...(type === "task" && Number.isInteger(serves) ? { serves } : {}) }), ...(isFolded(change) ? { from: change.from } : {}), ...(session ? { session } : {}) };
    steps.push(step);
    if (type === "question") needs = [needs, `${askLine(step.id)} ${clip(text, 160)}`].filter(Boolean).join("\n");
  } else {
    const at = steps.findIndex((step) => step.id === Number(change.step));
    if (at < 0) return refused(404, `No step ${change.step} in #${item.id}`);
    if (agent && isFolded(steps[at])) return refused(403, foldedRefusal(item.id, steps[at]));
    if (noTick(steps[at])) return refused(409, `Step ${steps[at].id} is resolved ${steps[at].resolution.kind}: it has no tick`);
    if (isRoundCap(steps[at]) && !change.ruling) return refused(409, capRefusal(item.id, steps[at]));
    if (change.answer !== undefined) return answerStep({ ...item, nextStep }, steps, at, change.answer, { now, by });
    if (!isFolded(steps[at]) && !change.done && steps[at].done && openSteps(steps) >= MAX_OPEN) return refused(400, tooMany(item.id));
    // #1534: ticking a ticked step keeps when and by whom: a later part's builds still count (steps-ship.js)
    if (!(change.done && steps[at].done)) {
      const { doneAt, doneBy, resolution: oldResolution, ...step } = steps[at];
      // #1427: a reopened part counts only builds written after openedAt
      steps[at] = { ...step, done: Boolean(change.done), ...(change.done ? { doneAt: iso(now), doneBy: by, resolution: resolution("done", {}, by, now) } : { openedAt: iso(now) }) };
    }
  }
  return { item: { ...item, steps, nextStep, needs } };
}

/** #1192: a line of the checklist: an open task step (a report, a question or an ended step is none) */
const isLine = (step) => (step?.type ?? "task") === "task" && !step.done && !step.resolution;

/** The lines a merge waits for: the open tasks that are no agent's report */
const openLines = (item) => (item?.steps || []).filter((step) => isLine(step) && !require("./migrate-steps").AGENT_REPORT.test(String(step.text).trim()));

module.exports = { shownQuestion, shownNeeds, openLines, isLine, askLine, isRoundCap, capRefusal, MAX_OPEN, MAX_POINTS, makeStep, changeStep, noTick, isOpenStep, isFolded, canFold, foldStep, foldedRefusal, openSteps, stepCount, tooMany, tooLong };
