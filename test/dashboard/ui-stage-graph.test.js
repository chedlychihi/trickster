// #406 part 9 (docs/specs/dashboard-components.md, Test plan): stageGraph({ stages, at, times, hold, count, look, data }): the
// panel's stepper (steps before `at` and `at` itself are marked, a time under each reached one) and the bar of parts.
const test = require("node:test");
const assert = require("node:assert/strict");
const { ui, HOSTILE, tagsOf, attr, namesOf } = require("../helpers/ui-tags");

const STAGES = [{ id: "inbox", label: "Inbox" }, { id: "todo", label: "To do" }, { id: "building", label: "Building" }];
const graph = (input) => ui().stageGraph({ stages: STAGES, ...input });
const stepsOf = (out) => [...out.matchAll(/<li\b[^>]*>[\s\S]*?<\/li>/g)].map((hit) => hit[0]);
const cellsOf = (out) => [...out.matchAll(/<i\b[^>]*>/g)].map((hit) => hit[0]);
const shown = (out) => out.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();

test("LOOKS names stepper and bar, each shows in data-look and an unknown one draws the stepper", { timeout: 30000 }, () => {
  assert.deepEqual(namesOf(ui().GRAPH_LOOKS).sort(), ["bar", "stepper"]);
  for (const [look, want] of [["stepper", "stepper"], ["bar", "bar"], [HOSTILE, "stepper"]]) {
    const out = graph({ look });
    assert.equal(attr(tagsOf(out, "stage-graph")[0], "data-look"), want);
    assert.ok(!out.includes(HOSTILE));
  }
});

test("the stepper marks the reached steps and the current one, with the time under each reached step", { timeout: 30000 }, () => {
  const steps = stepsOf(graph({ at: "todo", times: { inbox: "11:59", todo: "13:30" } }));
  assert.deepEqual(steps.map((step) => [attr(step, "data-step"), attr(step, "data-state"), shown(step)]),
    [["inbox", "done", "Inbox 11:59"], ["todo", "now", "To do 13:30"], ["building", "todo", "Building"]]);
});

test("on hold the held step counts as done and no step is current", { timeout: 30000 }, () => {
  const out = graph({ at: "todo", hold: true });
  assert.match(tagsOf(out, "stage-graph")[0], /\sdata-hold\b/);
  assert.deepEqual(stepsOf(out).map((step) => attr(step, "data-state")), ["done", "done", "todo"]);
});

test("a hostile time and label are escaped; an unknown stage is not drawn", { timeout: 30000 }, () => {
  const out = graph({ stages: [{ id: "inbox", label: HOSTILE }, { id: 'x" onclick="alert(1)', label: "Odd" }], at: "inbox", times: { inbox: HOSTILE } });
  assert.ok(!out.includes("<script>"), out);
  assert.equal(stepsOf(out).length, 1);
  assert.doesNotMatch(out, /onclick|Odd/);
});

test("an extension stage is drawn in its place", { timeout: 30000 }, () => {
  const out = graph({ stages: [...STAGES, { id: "ext-sign-off", label: "Sign off", extension: true }] });
  assert.equal(attr(stepsOf(out)[3], "data-step"), "ext-sign-off");
});

test("the bar draws a cell per stage with its title and data, and n/m only when given", { timeout: 30000 }, () => {
  const out = graph({ look: "bar", count: "1/2", data: { "data-parts-track": "" }, stages: [
    { id: "done", title: "#1 One · done", tone: "muted", data: { "data-part-state": "merged" } }, { id: "building", title: "#2 Two · building" }] });
  assert.match(tagsOf(out, "stage-graph")[0], /\sdata-parts-track\b/);
  assert.deepEqual(cellsOf(out).map((cell) => [attr(cell, "data-stage"), attr(cell, "title"), attr(cell, "data-tone"), attr(cell, "data-part-state")]),
    [["done", "#1 One · done", "muted", "merged"], ["building", "#2 Two · building", null, null]]);
  assert.equal(shown(out), "1/2");
  assert.equal(shown(graph({ look: "bar" })), "");
});

test("an empty bar draws nothing; a hostile title and tone stay out of the markup", { timeout: 30000 }, () => {
  assert.equal(ui().stageGraph({ look: "bar", stages: [] }), "");
  const out = graph({ look: "bar", count: HOSTILE, stages: [{ id: "todo", title: HOSTILE, tone: HOSTILE }] });
  assert.ok(!out.includes("<script>") && !out.includes(HOSTILE), out);
});
