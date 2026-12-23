// #981 (docs/specs/plan-computed.md): the next steps are computed from the list and the active tracks, in the one order
// (#1191, docs/specs/story-list-line.md value 1); typed steps and the batch are gone. A temp project (spaces, non-ASCII letters) through the CLI.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { simplify, story, main } = require("../helpers/simplify");

const ago = (days) => new Date(Date.now() - days * 86400000).toISOString();
const range = (n, from = 1) => Array.from({ length: n }, (_, i) => from + i);
const track = (id, stories = []) => ({ id, name: id, direction: `Why ${id}`, stories, retiredAt: null });
const merged = (id, days) => story(id, { doneAt: ago(days), resolution: { kind: "done", merged: true, pr: 900 + id, by: "merge", at: ago(days) } });
const blocker = (id) => story(id, { tag: "ship-blocker" });

function project(t, items, tracks = []) {
  const p = simplify(t);
  p.seed(items);
  p.view({});
  p.planFile = path.join(p.state, "plan.json");
  fs.writeFileSync(p.planFile, JSON.stringify({ version: 1, tracks, needs: [] }, null, 2));
  p.plan = () => JSON.parse(fs.readFileSync(p.planFile, "utf8"));
  p.goal = () => JSON.parse(p.ok("status", "--json", "--no-file")).goal;
  p.ids = () => p.goal().steps.map((step) => step.story);
  p.text = () => p.ok("status", "--no-file").replace(/\r/g, "");
  p.active = () => p.plan().tracks.filter((one) => !one.retiredAt).map((one) => [one.name, one.stories]);
  return p;
}
/** the part under "## Next steps" and the story numbers of its table */
const tableOf = (text) => text.split(/^(?=## )/m).find((part) => part.startsWith("## Next steps")) || "";
const rows = (text) => tableOf(text).split("\n").filter((line) => /\(#\d+\).*\|/.test(line)).map((line) => Number(/#(\d+)/.exec(line)[1]));

test("the active tracks fill the steps in the one order (an older list: track then story), a main story once", { timeout: 180000 }, (t) => {
  const items = [story(1), story(2), main(3), story(4, { parent: 3 }), story(5, { parent: 3 }), story(6, { hold: { reason: "later", at: ago(1) } }), story(7, { inbox: true }), merged(8, 2), story(9)];
  const p = project(t, items, [track("beta", [3, 6, 2]), track("alpha", [7, 8, 1])]);
  const goal = p.goal();
  assert.deepEqual(goal.steps.map((step) => [step.story, step.n, step.done]), [[3, null, false], [2, null, false], [1, null, false]]);
  assert.equal(goal.left, 3);
  const text = p.text();
  assert.match(text, /^## Next steps: 3 steps left$/m);
  assert.deepEqual(rows(text), [3, 2, 1]);
});

test("a story filed into a track is a step at its place in the list, with no command, and computed steps are not stored", { timeout: 180000 }, (t) => {
  const p = project(t, [story(1), story(2), story(3)], [track("alpha", [1]), track("beta", [2])]);
  assert.deepEqual(p.ids(), [1, 2]);
  p.ok("set", "3", "--track", "alpha");
  assert.deepEqual(p.ids(), [1, 2, 3]);
  assert.equal(p.list().goal, undefined);
});

test("a story waiting on an open one comes after it", { timeout: 180000 }, (t) => {
  const p = project(t, [story(1, { after: [{ id: 3 }] }), story(2), story(3)], [track("alpha", [1, 2, 3])]);
  const ids = p.ids();
  assert.deepEqual([...ids].sort(), [1, 2, 3]);
  assert.ok(ids.indexOf(3) < ids.indexOf(1), `steps: ${ids}`);
});

test("a merged story of a track shows ticked for the status window and counts as done", { timeout: 180000 }, (t) => {
  const p = project(t, [merged(1, 0), story(2)], [track("alpha", [1, 2])]);
  const goal = p.goal();
  assert.deepEqual(goal.steps.map((step) => [step.story, step.done]), [[1, true], [2, false]]);
  assert.equal(goal.left, 1);
});

test("blockers come first, then the tracks' stories, none twice, each blocker named above the table", { timeout: 180000 }, (t) => {
  const p = project(t, [story(1), story(2), story(3), blocker(4), blocker(5)], [track("alpha", [1, 2]), track("beta", [3, 4])]);
  assert.deepEqual(p.ids(), [4, 5, 1, 2, 3]); // 5 is in no track
  const text = p.text();
  const above = text.slice(0, text.indexOf("## Next steps"));
  for (const id of [4, 5]) assert.match(above, new RegExp(`^Story ${id} é \\(#${id}\\) blocks shipping: first$`, "m"));
});

test("the status text shows 12 open steps then +N more; --json and done/all keep every step", { timeout: 180000 }, (t) => {
  const p = project(t, range(15).map((id) => (id === 1 ? merged(1, 0) : story(id))), [track("alpha", range(15))]);
  const table = tableOf(p.text());
  assert.match(table, /^## Next steps: 14 steps left$/m);
  assert.deepEqual(rows(p.text()), range(12, 2));
  assert.match(table, /^\+2 more\b/m);
  const goal = p.goal();
  assert.deepEqual([goal.steps.length, goal.left], [15, 14]);
});

test("a plan.json of an older list that does not parse is said, and the status still prints", { timeout: 180000 }, (t) => {
  const p = project(t, [story(1), story(2)]);
  fs.writeFileSync(p.planFile, "{ broken");
  const model = JSON.parse(p.ok("status", "--json", "--no-file"));
  assert.match(model.unverified.join("; "), /plan\.json/);
  assert.match(p.text(), /## Needs you/);
});

// an agent still cannot take a part off its main story
const { world } = require("../helpers/plan-world");

test("an agent cannot move a part out from under a story above the line", { timeout: 180000 }, (t) => {
  const p = world(t);
  p.ok("line", "after", "7");
  const done = require("node:child_process").spawnSync(process.execPath, [require("../helpers/story-mgmt").CLI, "story", "set", "5", "--parent", "none", "--why", "sneak"],
    { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 120000, env: { ...process.env, ...p.env, TRICKSTER_AGENT: "builder" } });
  assert.equal(done.status, 1, done.stdout + done.stderr);
  assert.match(done.stderr, /main conversation/);
  assert.equal(p.item(5).parent, 1);
});

// finds and dropped stories under a feature are not its parts (docs/specs/plan-panel.md, value 4, #1096)
const { followOf } = require("../../scripts/story/plan-computed");
const sub = (id, o) => ({ id, parent: 1, title: `Part ${id}`, stage: "todo", ...o });
const find = (id) => sub(id, { inbox: true, stage: "inbox" });
const follow = (...subs) => {
  const feature = { id: 1, level: "main", title: "Feature", stage: "building" };
  return followOf({ items: [feature, ...subs] }, feature, () => undefined);
};

test("a building feature with an Inbox find under it reads Building", () => {
  assert.equal(follow(find(2)).stage, "building");
});

test("a feature with every part held stays on hold with an Inbox find under it", () => {
  assert.equal(follow(sub(2, { stage: "hold", hold: { reason: "later" } }), find(3)).hold, true);
});

test("a feature with a merged part and an idea follows its open real part", () => {
  assert.equal(follow(sub(2, { stage: "done" }), find(3), sub(4, { stage: "tests" })).stage, "tests");
});

test("parts n/m merged counts no Inbox find and no dropped story", () => {
  const items = [{ id: 1, level: "main", title: "Feature", stage: "building" }, find(2), sub(3, { stage: "done", resolution: { kind: "wont-do" } }),
    sub(4, { stage: "done", closedBy: { by: "merge", pr: 4 } }), sub(5, { stage: "tests" })];
  const model = require("../../scripts/story/status").statusModel({ list: { items, next: 9 }, plan: { tracks: [{ id: "a", name: "a", direction: "", stories: [1], retiredAt: null }] }, withStates: true });
  assert.equal(model.parts[1], "parts 1/2 merged");
});

test("a story above the line without a track is a step too; one below the line is not", { timeout: 180000 }, (t) => {
  const p = project(t, [story(1), story(2), story(3)], [track("alpha", [1])]);
  p.ok("line", "after", "2", "--goal", "Ship it");
  assert.deepEqual(p.ids(), [1, 2]);
});
