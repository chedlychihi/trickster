// The planner on the dashboard (docs/specs/planner.md, "Shows in", Test plan "Dashboard", story #87): the head's
// `<details data-plan>` (board-head.js filters) and the card of lists.js todayPage read the batch: "Plan", the goal, the
// next 3 path stories, the parallel lanes and the parked count, every text escaped; no batch: "No plan yet: say
// replan"; "Next 2 hours" gone. Pure renders of a hand-made state (data.js's shape), no server.
const test = require("node:test");
const assert = require("node:assert/strict");
const { filterRow: filters } = require("../scripts/dashboard/board-head");
const { todayPage } = require("../scripts/dashboard/lists");

const NOW = Date.parse("2026-11-27T10:00:00Z");
const T = { timeout: 10000 };
const story = (id, fields = {}) => ({ id, title: `Story ${id}`, kind: "fix", stage: "todo", size: "M", steps: [], ...fields });
function stateOf(batch) {
  const items = [story(1, { title: "<script>alert(1)</script>" }), story(2, { stage: "spec" }), story(3), story(4), story(5)];
  return { list: { items, ...(batch ? { batch } : {}) }, facts: [], session: null, store: { clone: () => null }, now: NOW, agents: [], checks: [], kinds: new Map() };
}
const BATCH = { name: "Plan", goal: "Ship <b>&</b> rest", ids: [3, 1, 2, 4], at: "2026-11-27T09:00:00Z" };
const planOf = (html) => { const found = /<details\b[^>]*data-plan[^>]*>[\s\S]*?<\/details>/.exec(html); assert.ok(found, "a data-plan block"); return found[0]; };
const cardOf = (html) => { const found = /<section\b[^>]*>\s*<h2>Plan\b[\s\S]*?<\/section>/.exec(html); assert.ok(found, `a Plan card in:\n${html}`); return found[0]; };

function checkPlan(block) {
  assert.match(block, /Plan/);
  assert.match(block, /Ship &lt;b&gt;&amp;&lt;\/b&gt; rest/, "the goal, escaped");
  assert.doesNotMatch(block, /<script>|<b>&/, "nothing unescaped");
  for (const id of [3, 1, 2]) assert.match(block, new RegExp(`#${id}\\b`));
  assert.doesNotMatch(block, /#4\b/, "the next 3 path stories only");
  assert.match(block, /&lt;script&gt;/, "a path story's title, escaped");
  assert.match(block, /parallel/i);
  assert.match(block, /\b1 parked\b|parked\D{0,20}\b1\b/i, "#5 is off the path, blocking none");
  assert.doesNotMatch(block, /Next 2 hours|next 2 hours/);
}

test("head: with a batch the Plan shows the goal, 3 path stories, parallel and the parked count, escaped", T, () => {
  checkPlan(planOf(filters(stateOf(BATCH), {})));
});

test("head: a path story's estimate from few runs says 'few runs', as today", T, () => {
  assert.match(planOf(filters(stateOf(BATCH), {})), /#3 [^<]*· \d+ min · few runs/);
});

test("head: without a batch the Plan says 'No plan yet: say replan'", T, () => {
  const html = filters(stateOf(null), {});
  assert.match(planOf(html), /No plan yet: say replan/);
  assert.doesNotMatch(html, /Next 2 hours/);
});

test("Today's card: with a batch the Plan, without one 'No plan yet: say replan'; no 'The next 2 hours'", T, () => {
  checkPlan(cardOf(todayPage(stateOf(BATCH))));
  const plain = todayPage(stateOf(null));
  assert.match(cardOf(plain), /No plan yet: say replan/);
  assert.doesNotMatch(plain, /next 2 hours/i);
});
