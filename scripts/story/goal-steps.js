// The owner's goal steps (docs/specs/status-and-tracks-parts.md values 27-28): plan.json `goal: { batch, next, steps }`, the
// verbs of `story status step` and the state of a stored step. Writes go through tracks.write, which drops another batch's
// steps. `next` stays through drop, clear and a new batch, so a number is never reused. Tests: test/status-goal.test.js.
const { DONE_IDS } = require("./status-state");
const { oneLine, refused } = require("./text");
const { lineProblem } = require("./tracks");

const MAX = { steps: 12, text: 100, state: 40 };

const stepsOf = (plan) => plan.goal?.steps || [];
/** The stored steps of the open batch; another batch's are never shown */
const openSteps = (plan, batch) => (!plan.unreadable && batch && plan.goal?.batch === batch.name ? stepsOf(plan) : []);
const withSteps = (plan, steps) => ({ ...plan, goal: { ...plan.goal, steps } });

/** One step as the view prints it, the first that holds: typed done, its story, its PR, the typed state, not started */
function stepRow(step, { states, view }) {
  const row = (id, text, done = false) => ({ n: step.n, text: oneLine(step.text, MAX.text), state: { id, text }, done, story: step.story ?? null, pr: step.pr ?? null });
  if (step.done) return row("done", "done", true);
  if (step.story) {
    const state = states.get(step.story);
    return state ? row(state.id, state.text, DONE_IDS.includes(state.id)) : row("unknown", `#${Number(step.story)} not in the list`);
  }
  if (step.pr) {
    const pr = Number(step.pr);
    const seen = view?.prs?.[pr]?.state;
    if (seen === "MERGED") return row("merged", "merged", true);
    if (seen === "CLOSED") return row("closed", "closed");
    return seen === "OPEN" ? row("shipped", `PR #${pr} open`) : row("unknown", `PR #${pr} not in the view`);
  }
  return step.state ? row("typed", oneLine(step.state, MAX.state)) : row("not-started", "not started");
}

/** The step of a typed number, changed by `to` (null: dropped) */
function onStep(plan, ref, to, said) {
  const steps = stepsOf(plan);
  const step = steps.find((one) => String(one.n) === ref);
  if (!step) return refused(404, `No step ${ref ?? ""}: trickster story status --json lists them`);
  const next = to(step);
  if (next?.error) return next;
  return { plan: withSteps(plan, steps.flatMap((one) => (one !== step ? [one] : next ? [next] : []))), said: `Step ${step.n} ${said}` };
}

/** The verbs of `story status step`: (plan, list) → a write's result. input: { words, story, pr, before } */
const STEPS = {
  add({ words: [typed = ""], story, pr, before }, plan, list) {
    if (!list.batch) return refused(409, "No goal set (trickster story batch set)");
    const text = typed.trim();
    const steps = stepsOf(plan);
    const bad = lineProblem("step", text, MAX.text);
    if (bad) return refused(400, bad);
    if (steps.length >= MAX.steps) return refused(409, `${MAX.steps} steps are stored: trickster story status step drop <n>`);
    if (story !== undefined && pr !== undefined) return refused(400, "A step follows a story or a PR, not both");
    if (story !== undefined && !list.items.some((one) => one.id === Number(story))) return refused(404, `No story #${story}`);
    if (pr !== undefined && !/^[1-9]\d{0,8}$/.test(pr)) return refused(400, "--pr needs a PR number");
    const at = before === undefined ? steps.length : steps.findIndex((one) => String(one.n) === before);
    if (at < 0) return refused(404, `No step ${before}: trickster story status --json lists them`);
    const n = Math.max(Number(plan.goal?.next) || 1, ...steps.map((one) => Number(one.n) + 1 || 1));
    const step = { n, text, story: story === undefined ? null : Number(story), pr: pr === undefined ? null : Number(pr), state: "", done: false };
    return { plan: { ...plan, goal: { ...plan.goal, batch: list.batch.name, next: n + 1, steps: steps.toSpliced(at, 0, step) } }, said: `Step ${n} added` };
  },
  state({ words: [ref, typed] }, plan) {
    const state = typed?.trim();
    const bad = state === "" ? null : lineProblem("step state", state, MAX.state); // "" clears it
    if (state === undefined || bad) return refused(400, bad || 'Usage: trickster story status step state <n> "<a few words>"');
    return onStep(plan, ref, (step) => {
      if (step.story || step.pr) return refused(409, `step ${step.n} follows ${step.story ? "" : "PR "}#${step.story || step.pr}`);
      return step.done ? refused(409, `step ${step.n} is done`) : { ...step, state };
    }, "updated");
  },
  done: ({ words: [ref] }, plan) => onStep(plan, ref, (step) => ({ ...step, done: true }), "done"),
  drop: ({ words: [ref] }, plan) => onStep(plan, ref, () => null, "dropped"),
  clear: (input, plan) => ({ plan: plan.goal ? withSteps(plan, []) : plan, said: "Steps cleared" }),
};

module.exports = { STEPS, openSteps, stepRow };
