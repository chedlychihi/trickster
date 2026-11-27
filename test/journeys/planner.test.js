// The planner's journey (docs/specs/planner.md, Test plan "Journey", story #87): a throwaway project (spaces and
// non-ASCII letters in its path, helpers/project.js) and `trickster story plan --path` run as the user would. 8 stories,
// not 6: the path holds at most 6 (Spec values), so 2 more give the Parked part something to show.
const test = require("node:test");
const assert = require("node:assert/strict");
const { storyProject } = require("../helpers/story-mgmt");

const T = { timeout: 120000 };
// The text of one part: from its heading to the next one (or the end)
const partOf = (output, name, next) => { const at = output.indexOf(name); assert.ok(at >= 0, `"${name}" in:\n${output}`); const end = next ? output.indexOf(next, at) : -1; return output.slice(at, end < 0 ? undefined : end); };
const pathIds = (output) => [...partOf(output, "Path", "Parallel now").matchAll(/#(\d+) \(/g)].map((found) => Number(found[1]));

function eight(p) {
  p.ok("add", "Base é work", "--kind", "feature");
  p.ok("add", "Wait one", "--after", "1");
  p.ok("add", "Wait two", "--after", "1");
  p.ok("add", "Spec talk", "--stage", "spec");
  for (const title of ["Five", "Six", "Seven", "Eight"]) p.ok("add", title);
}

test("plan --path: nothing open says so", T, (t) => {
  const p = storyProject(t);
  assert.match(p.ok("plan", "--path"), /Nothing open: add a story or pick from the Inbox/);
});

test("plan --path: path with estimates and unblocks, parallel, parked in that order; batch set keeps the goal and the path", T, (t) => {
  const p = storyProject(t);
  eight(p);
  const output = p.ok("plan", "--path");
  const at = ["Path", "Parallel now", "Parked"].map((name) => output.indexOf(name));
  assert.ok(at.every((index) => index >= 0) && at[0] < at[1] && at[1] < at[2], `the parts in order:\n${output}`);
  assert.match(output, /#1 \([^)]*\) · \d+ min · unblocks #2, #3/);
  const ids = pathIds(output);
  assert.equal(ids.length, 6, output);
  assert.deepEqual(ids.slice(0, 2), [1, 4], "unblocks most first, then in progress");
  assert.match(partOf(output, "Parallel now", "Parked"), /#4\b/, "the spec Q&A is the user's lane");
  const parked = partOf(output, "Parked");
  for (const id of [7, 8]) assert.match(parked, new RegExp(`#${id} \\(`));
  for (const id of ids) assert.doesNotMatch(parked, new RegExp(`#${id} \\(`));
  assert.equal(p.list().batch, undefined, "the command never writes");
  p.ok("batch", "set", "Plan", ...ids.map(String), "--goal", "Base é first");
  assert.match(p.ok("batch", "show"), new RegExp(`Batch Plan: Base é first \\(${ids.map((id) => `#${id}`).join(", ")}\\)`));
  assert.match(p.ok("batch", "line"), /Base é first · next: #1/);
});

test("plan --path: a leverage Todo story prints above a feature that unblocks more", T, (t) => {
  const p = storyProject(t);
  eight(p);
  p.ok("set", "6", "--tag", "leverage");
  const ids = pathIds(p.ok("plan", "--path"));
  assert.ok(ids.includes(6) && ids.indexOf(6) < ids.indexOf(1), `#6 before #1: ${ids}`);
});

test("plan --path: two hand-offs naming an unstarted story give its postponed line", T, (t) => {
  const p = storyProject(t);
  eight(p);
  p.ok("handoff", "session", "Next: #7 (Seven), then the rest");
  p.ok("handoff", "session", "Still next: #7 (Seven)");
  assert.match(p.ok("plan", "--path"), /#7 \([^)]*\): postponed 2 times/);
});
