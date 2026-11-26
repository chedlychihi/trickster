// To-dos share one representation and one cap across the step/task aliases.
const { clean, iso, refused, MAX_STEP } = require("./text");
const { resolution } = require("./management");

function makeStep(id, value, { now, stage, done = false, by = "claude" } = {}) {
  const text = clean(value);
  return { id, text: text.slice(0, 120), ...(text.length > 120 ? { details: String(value).trim() } : {}), done, at: iso(now), addedAt: iso(now), stage,
    ...(done ? { doneBy: by, doneAt: iso(now), resolution: resolution("done", {}, by, now) } : {}) };
}

function changeStep(item, change, { now, by = "claude" } = {}) {
  const steps = [...(item.steps || [])];
  let nextStep = item.nextStep || Math.max(1, ...steps.map((step) => step.id + 1));
  if (change.add !== undefined) {
    const text = clean(change.add);
    if (!text) return refused(400, "Write the step first");
    if (text.length > MAX_STEP) return refused(400, `Step details are ${MAX_STEP} characters at most`);
    if (!change.done && steps.filter((step) => !step.done).length >= 30) return refused(400, "A story keeps at most 30 open steps");
    steps.push(makeStep(nextStep++, change.add, { now, by, stage: item.stage, done: Boolean(change.done) }));
  } else {
    const at = steps.findIndex((step) => step.id === Number(change.step));
    if (at < 0) return refused(404, `No step ${change.step} in #${item.id}`);
    if (!change.done && steps[at].done && steps.filter((step) => !step.done).length >= 30) return refused(400, "A story keeps at most 30 open steps");
    const { doneAt, doneBy, resolution: oldResolution, ...step } = steps[at];
    steps[at] = { ...step, done: Boolean(change.done), ...(change.done ? { doneAt: iso(now), doneBy: by, resolution: resolution("done", {}, by, now) } : {}) };
  }
  return { item: { ...item, steps, nextStep } };
}

module.exports = { makeStep, changeStep };
