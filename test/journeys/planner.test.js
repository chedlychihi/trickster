// The planner's journey (docs/specs/planner.md, Test plan "Journey", story #87): a throwaway project (spaces and
// non-ASCII letters in its path, helpers/project.js) and `trickster story plan --path` run as the user would. 8 stories,
// not 6: the path holds at most 6 besides the in-progress #4 (spec-aware-planner.md, #326), so #8 is parked.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { storyProject } = require("../helpers/story-mgmt");

const T = { timeout: 120000 };
// The text of one part: from its heading to the next one (or the end)
const partOf = (output, name, next) => { const at = output.indexOf(name); assert.ok(at >= 0, `"${name}" in:\n${output}`); const end = next ? output.indexOf(next, at) : -1; return output.slice(at, end < 0 ? undefined : end); };
const pathIds = (output) => [...partOf(output, "Path", "Parallel now").matchAll(/^\s+\d+\. .*?\(#(\d+)\)/gm)].map((found) => Number(found[1]));

function eight(p) {
  p.ok("add", "Base é work", "--kind", "feature");
  p.ok("add", "Wait one", "--after", "1");
  p.ok("add", "Wait two", "--after", "1");
  p.ok("add", "Spec talk");
  for (const title of ["Five", "Six", "Seven", "Eight"]) p.ok("add", title);
  // #4 is in progress: Spec is no stage since #438 Fix 7, a branch ahead with its tests written is
  require("../helpers/stage-moves").legacyMove(require("../../scripts/story/store").openStore(p.main), 4, "tests", {});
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
  assert.match(output, /Base é work \(#1\) · \d+ min · unblocks Wait one \(#2\), Wait two \(#3\)/);
  const ids = pathIds(output);
  assert.equal(ids.length, 7, `6 stories and the in-progress #4:\n${output}`);
  assert.deepEqual(ids.slice(0, 2), [4, 1], "in progress first, then unblocks most");
  assert.match(partOf(output, "Parallel now", "Parked"), /#4\b/, "the spec Q&A is the user's lane");
  const parked = partOf(output, "Parked");
  assert.match(parked, /Eight \(#8\)/);
  for (const id of ids) assert.doesNotMatch(parked, new RegExp(`^ {2}.*\\(#${id}\\)`, "m"));
  assert.equal(p.list().batch, undefined, "the command never writes");
  const picked = ids.slice(0, 3); // a plan holds at most 3 features (#1093)
  p.ok("batch", "set", "Plan", ...picked.map(String), "--goal", "Base é first");
  assert.match(p.ok("batch", "show"), new RegExp(`Batch Plan: Base é first \\(${picked.map((id) => `[^\\n]*\\(#${id}\\)`).join(", ")}\\)`));
  assert.match(p.ok("batch", "line"), /Base é first · next: .*\(#4\)/);
});

test("plan --path: a leverage Todo story prints below a feature that others wait on", T, (t) => {
  const p = storyProject(t);
  eight(p);
  p.ok("set", "6", "--tag", "leverage");
  const ids = pathIds(p.ok("plan", "--path"));
  assert.ok(ids.includes(6) && ids.indexOf(1) < ids.indexOf(6), `#1 before #6: ${ids}`);
});

test("plan --path: two hand-offs naming an unstarted story give its postponed line", T, (t) => {
  const p = storyProject(t);
  eight(p);
  p.ok("handoff", "session", "Next: #7 (Seven), then the rest");
  p.ok("handoff", "session", "Still next: #7 (Seven)");
  assert.match(p.ok("plan", "--path"), /\(#7\): postponed 2 times/);
});

// The spec-aware planner (docs/specs/spec-aware-planner.md, Test plan "Journeys", story #326): helpers/planner-specs.js
// builds the temp git repo, its branches, specs, cards and stories.
const { specProject } = require("../helpers/planner-specs");
// The indented lines under a heading at column 0, up to the next heading
const lines = (output, name) => {
  const all = output.split("\n");
  const at = all.indexOf(name);
  assert.ok(at >= 0, `"${name}" in:\n${output}`);
  const rest = all.slice(at + 1);
  const end = rest.findIndex((line) => !line.startsWith(" "));
  return end < 0 ? rest : rest.slice(0, end);
};

test("plan --path (#326): Depends on and the branch found by name order #313 before #300; Clashes name the FORMAT and the files; no shared file", T, (t) => {
  const p = specProject(t);
  const output = p.ok("plan", "--path");
  const ids = pathIds(output);
  assert.ok(ids.includes(313) && ids.includes(300) && ids.indexOf(313) < ids.indexOf(300), `#313 before #300 (#300's branch docs/a-300-work-router found by its name):\n${output}`);
  const clashes = lines(output, "Clashes").join("\n");
  assert.match(clashes, /^ {2}Work router: the next job \(#300\) and Self-maintaining stories: the parts \(#313\) both claim config FORMAT 4$/m);
  assert.match(clashes, /^ {2}Rules sweep: wording \(#227\) and Self-maintaining stories: the parts \(#313\) both change rules\/stories\.md$/m);
  assert.match(clashes, /^ {2}Rules sweep: wording \(#227\) and Ghost branch: a missing one \(#250\) both change scripts\/story\/cards\.js$/m, "#227 and #250 specs read from main (#250's link.branch does not exist)");
  assert.doesNotMatch(clashes, /README\.md/, "planner.sharedFiles default");
});

test("plan --path (#326): a merged story is under Merged, not moved, never on the path or Parked; a Building story behind 6 others stays on the path", T, (t) => {
  const p = specProject(t);
  const output = p.ok("plan", "--path");
  // #438 Fix 7: the merged fact writes the resolution itself, so no story is "merged, not moved" any more
  assert.doesNotMatch(output, /Merged, not moved/);
  assert.doesNotMatch(output, /story set \d+ --stage done/);
  const ids = pathIds(output);
  assert.ok(ids.includes(260) && ids.includes(313), `the in-progress #260 and #313 on the path: ${ids}`);
  assert.ok(!ids.includes(223));
  assert.doesNotMatch(lines(output, "Parked").join("\n"), /#223\b/);
});

test("plan --path (#326): it never writes: the list, facts, git status, refs and worktrees are unchanged", T, (t) => {
  const p = specProject(t);
  const before = p.snapshot();
  p.ok("plan", "--path");
  assert.equal(p.snapshot(), before);
});

test("plan --path (#326): a base branch git does not know leaves the cards only and says so", T, (t) => {
  const p = specProject(t);
  const config = path.join(p.wt, "trickster.config.json");
  fs.writeFileSync(config, JSON.stringify({ ...JSON.parse(fs.readFileSync(config, "utf8")), branches: { base: "nowhere" } }));
  const output = p.ok("plan", "--path");
  assert.match(output, /Specs not read: base branch nowhere not found/);
  assert.match(output, /^Path \(by track\)$/m, "the plan still prints");
});
