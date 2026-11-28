// To-dos share one representation and one cap across the step/task aliases.
const { clean, iso, refused, MAX_STEP } = require("./text");
const { resolution } = require("./management");

function makeStep(id, value, { now, stage, done = false, by = "claude" } = {}) {
  const text = clean(value);
  return { id, text: text.slice(0, 120), ...(text.length > 120 ? { details: String(value).trim() } : {}), done, at: iso(now), addedAt: iso(now), stage,
    ...(done ? { doneBy: by, doneAt: iso(now), resolution: resolution("done", {}, by, now) } : {}) };
}

// A step resolved other than done (moved, duplicate, wont-do, parked) has no tick and is not one of the open steps.
const noTick = (step) => Boolean(step.resolution) && step.resolution.kind !== "done";
const openSteps = (steps) => steps.filter((step) => !step.done && !noTick(step)).length;
/** The steps a count shows (the panel's `Steps · d/t`, a card's `☑ d/t`): those with a tick, d of them done */
function stepCount(steps = []) {
  const counted = steps.filter((step) => !noTick(step));
  return { done: counted.filter((step) => step.done).length, total: counted.length };
}

function changeStep(item, change, { now, by = "claude" } = {}) {
  const steps = [...(item.steps || [])];
  let nextStep = item.nextStep || Math.max(1, ...steps.map((step) => step.id + 1));
  if (change.add !== undefined) {
    const text = clean(change.add);
    if (!text) return refused(400, "Write the step first");
    if (require("./migrate-steps").AGENT_REPORT.test(text)) return refused(400, `A report is not a step: trickster story log ${item.id} --kind report "<text>"`);
    if (text.length > MAX_STEP) return refused(400, `Step details are ${MAX_STEP} characters at most`);
    if (!change.done && openSteps(steps) >= 30) return refused(400, "A story keeps at most 30 open steps");
    steps.push(makeStep(nextStep++, change.add, { now, by, stage: item.stage, done: Boolean(change.done) }));
  } else {
    const at = steps.findIndex((step) => step.id === Number(change.step));
    if (at < 0) return refused(404, `No step ${change.step} in #${item.id}`);
    if (noTick(steps[at])) return refused(409, `Step ${steps[at].id} is resolved ${steps[at].resolution.kind}: it has no tick`);
    if (!change.done && steps[at].done && openSteps(steps) >= 30) return refused(400, "A story keeps at most 30 open steps");
    const { doneAt, doneBy, resolution: oldResolution, ...step } = steps[at];
    steps[at] = { ...step, done: Boolean(change.done), ...(change.done ? { doneAt: iso(now), doneBy: by, resolution: resolution("done", {}, by, now) } : {}) };
  }
  return { item: { ...item, steps, nextStep } };
}

module.exports = { makeStep, changeStep, noTick, openSteps, stepCount };
