// docs/specs/story-list-line.md (#1191; before it plan-three-features.md part A, #1093), journey plan-features: with main stories above
// the line, status shows their parts done and added with date and why; a part under a story above the line comes in with a why, by the
// main conversation only; a sweep's old batch entry is dropped. The story CLI and the real agents-status hook in a throwaway project.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { spawnSync } = require("node:child_process");
const { world, dated, shownPlan, merge } = require("../helpers/plan-world");
const { CLI } = require("../helpers/story-mgmt");
const { openStore } = require("../../scripts/story/store");


test("a main story's own PR is recorded while a part is open, and it is not Done", { timeout: 180000 }, (t) => {
  const p = world(t);
  p.ok("set", "4", "--parent", "3");
  p.ok("set", "3", "--branch", "feature/own");
  p.ok("line", "after", "4");
  openStore(p.main).record({ story: "3", kind: "merged", by: "watcher", via: "tool", data: { pr: 10, branch: "feature/own" } });
  assert.equal(p.item(3).resolution?.kind, "done", "the feature's own PR is recorded while a part is open");
  assert.notEqual(p.item(3).stage, "done");
});

test("an agent cannot add work to the plan through the Inbox, and an Inbox find under a feature cannot start", { timeout: 180000 }, (t) => {
  const p = world(t);
  p.ok("line", "after", "7"); // #1 and its parts
  p.ok("idea", "Loose find é", "--why", "Why and what", "--from", "5");
  p.ok("idea", "Child find é", "--why", "Why and what", "--main", "1");
  const id = (title) => openStore(p.main).read().items.find((one) => one.title === title).id;
  const env = { ...process.env, ...p.env, TRICKSTER_AGENT: "builder" };
  for (const find of [id("Loose find é"), id("Child find é")]) {
    const done = spawnSync(process.execPath, [CLI, "story", "triage", String(find), "accept", "--main", "1", "--why", "sneak"], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 120000, env });
    assert.equal(done.status, 1, done.stdout + done.stderr);
    assert.match(done.stderr, /only the main conversation/);
    assert.equal(p.item(find).inbox, true);
    assert.equal(p.start(find).status, 2);
  }
  assert.deepEqual(p.list().items.filter((one) => one.joined), [], "nothing came above the line");
});

test("status shows each feature's parts done and added in place of the steps", { timeout: 180000 }, (t) => {
  const p = world(t);
  p.ok("set", "4", "--parent", "3");
  p.ok("set", "3", "--branch", "feature/own");
  p.ok("line", "after", "4"); // under the last part: #1-#3 with theirs
  openStore(p.main).record({ story: "5", kind: "merged", by: "watcher", via: "tool", data: { pr: 11 } });
  merge(p, 7, 9); // another clone's merge
  p.ok("set", "8", "--parent", "1", "--why", "review found it é");
  openStore(p.main).record({ story: "2", kind: "merged", by: "watcher", via: "tool", data: { pr: 12 } });
  openStore(p.main).record({ story: "3", kind: "merged", by: "watcher", via: "tool", data: { pr: 10, branch: "feature/own" } });
  const plan = shownPlan(p);
  assert.deepEqual([1, 2, 3].map((id) => [plan.row(id)[0], ...plan.row(id).slice(2, 4)]),
    [["1", "2 of 4", "1"], ["2", "1 of 1", "0"], ["3", "1 of 2", "0"]], plan.text);
  assert.match(plan.row(1)[1], /Feature 1 é/);
});

test("status lists what joined with date and why, a blocker above the table, and no Inbox find", { timeout: 180000 }, (t) => {
  const p = world(t);
  p.ok("add", "Red main é", "--kind", "docs");
  p.ok("set", "9", "--tag", "ship-blocker");
  p.ok("line", "after", "7"); // #1 and its parts
  p.ok("set", "8", "--parent", "1", "--why", "review found it é");
  p.ok("idea", "A low find é", "--why", "Why and what", "--from", "5");
  const plan = shownPlan(p);
  const line = plan.lines.find((one) => /#8\b/.test(one) && one.includes("review found it é"));
  assert.match(line || "", /\d{4}-\d{2}-\d{2}/, `#8 with its date and why:\n${plan.text}`);
  assert.equal(plan.row(1)[2], "0 of 4", "#5 #6 #7 #8; not the find");
  assert.equal(plan.row(9).length, 0, "a blocker is no feature row");
  const above = plan.lines.findIndex((one) => /#9\b.*blocks shipping/.test(one));
  assert.ok(above >= 0 && above < plan.head, plan.text);
});

test("a part moved under a story above the line needs a why and is kept with it; a find is no join", { timeout: 180000 }, (t) => {
  const p = world(t);
  p.ok("line", "after", "7"); // #1 and its parts
  p.refused(["set", "8", "--parent", "1"], /--why/);
  p.ok("set", "8", "--parent", "1", "--why", "review found it é");
  p.ok("idea", "A low find é", "--why", "Why and what", "--from", "5");
  const find = openStore(p.main).read().items.find((one) => one.title === "A low find é").id;
  const joined = () => p.list().items.filter((one) => one.joined).map((one) => [one.id, one.joined.why]);
  assert.deepEqual(joined(), [[8, "review found it é"]]);
  p.ok("triage", String(find), "accept", "--main", "1", "--why", "it breaks the feature é");
  const join = p.item(find).joined;
  assert.equal(join?.why, "it breaks the feature é");
  dated(join);
});

test("a sweep apply batch entry is dropped with the line's command and moves nothing", { timeout: 180000 }, (t) => {
  const p = world(t);
  p.ok("line", "after", "2");
  const before = [p.ordered(), p.list().line];
  const file = require("node:path").join(p.dir, "sweep é.json");
  fs.writeFileSync(file, JSON.stringify({ items: [{ kind: "batch", ids: [3] }] }));
  assert.match(p.ok("sweep", "apply", file), /Dropped batch: gone.*story line after/);
  assert.deepEqual([p.ordered(), p.list().line], before);
});

test("the planner offers the first feature's parts first, in the list's order", { timeout: 180000 }, (t) => {
  const p = world(t);
  p.ok("set", "8", "--parent", "2");
  const first = () => { // of the parts #5 (feature 1) and #8 (feature 2), which the path names first
    const path = p.ok("sweep").split("Path (")[1].split("Parallel now")[0];
    const at = [5, 8].map((id) => path.search(new RegExp(`#${id}\\b`)));
    assert.ok(at.every((one) => one >= 0), path);
    return at[0] < at[1] ? 5 : 8;
  };
  p.ok("move", "2", "first", "--why", "sooner é"); // a main story takes its part along
  assert.equal(first(), 8);
  p.ok("move", "1", "first", "--why", "sooner é");
  assert.equal(first(), 5);
});
