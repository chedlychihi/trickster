// #981 (docs/specs/plan-computed.md): the next steps are computed from the list and the active tracks, the owner's typed
// steps on top; batch stories in no track are filed into one. A temp project (spaces, non-ASCII letters) through the CLI.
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

test("with no batch the active tracks fill the steps in track then story order, a main story once", { timeout: 180000 }, (t) => {
  const items = [story(1), story(2), main(3), story(4, { parent: 3 }), story(5, { parent: 3 }), story(6, { hold: { reason: "later", at: ago(1) } }), story(7, { inbox: true }), merged(8, 2), story(9)];
  const p = project(t, items, [track("beta", [3, 6, 2]), track("alpha", [7, 8, 1])]);
  const goal = p.goal();
  assert.deepEqual(goal.steps.map((step) => [step.story, step.n, step.done]), [[3, null, false], [2, null, false], [1, null, false]]);
  assert.equal(goal.left, 3);
  const text = p.text();
  assert.match(text, /^## Next steps: 3 steps left$/m);
  assert.deepEqual(rows(text), [3, 2, 1]);
});

test("a story filed into a track joins at its end with no command, and computed steps are not stored", { timeout: 180000 }, (t) => {
  const p = project(t, [story(1), story(2), story(3)], [track("alpha", [1]), track("beta", [2])]);
  assert.deepEqual(p.ids(), [1, 2]);
  p.ok("track", "move", "3", "alpha");
  assert.deepEqual(p.ids(), [1, 3, 2]);
  assert.equal(p.plan().goal?.steps?.length || 0, 0);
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

test("blockers come first, then the typed steps in their order, then the tracks, none twice, each blocker named above the table", { timeout: 180000 }, (t) => {
  const p = project(t, [story(1), story(2), story(3), blocker(4), blocker(5)], [track("alpha", [1, 2]), track("beta", [3, 4])]);
  p.ok("status", "step", "add", "Pin three", "--story", "3");
  p.ok("status", "step", "add", "Call the host");
  p.ok("status", "step", "add", "Pin two", "--story", "2", "--before", "1");
  const steps = p.goal().steps;
  assert.deepEqual(steps.slice(0, 2).map((step) => step.story).sort(), [4, 5]); // 5 is in no track
  assert.deepEqual(steps.slice(2, 5).map((step) => step.text), ["Pin two", "Pin three", "Call the host"]);
  assert.deepEqual(steps.slice(5).map((step) => step.story), [1]);
  const text = p.text();
  const above = text.slice(0, text.indexOf("## Next steps"));
  for (const id of [4, 5]) assert.match(above, new RegExp(`^Story ${id} é \\(#${id}\\) blocks shipping: first$`, "m"));
});

test("typed steps need no batch and survive a batch change and batch done", { timeout: 180000 }, (t) => {
  const p = project(t, [story(1), story(2)], [track("alpha", [1, 2])]);
  p.ok("status", "step", "add", "Pinned é");
  p.ok("batch", "set", "night", "1");
  p.ok("batch", "add", "2", "--why", "owner");
  p.ok("batch", "remove", "1", "--why", "owner");
  p.patch(2, merged(2, 0));
  p.ok("batch", "done");
  p.ok("status", "need", "add", "A note"); // any plan write keeps them
  assert.equal(p.goal().steps[0].text, "Pinned é");
  assert.deepEqual(p.plan().goal.steps.map((step) => step.text), ["Pinned é"]);
});

test("batch set files a story in no track at the end of the track General, created once", { timeout: 180000 }, (t) => {
  const p = project(t, [story(1), story(2), story(3)], [track("alpha", [1])]);
  p.ok("batch", "set", "night", "1", "2");
  assert.deepEqual(p.active(), [["alpha", [1]], ["General", [2]]]);
  for (const id of [1, 2]) p.patch(id, { needs: "owner é" }); // an open plan refuses set (#1093): close it first
  p.ok("batch", "done");
  p.ok("batch", "set", "next", "3", "2");
  assert.deepEqual(p.active(), [["alpha", [1]], ["General", [2, 3]]]);
  assert.deepEqual(p.ids(), [1, 2, 3]);
});

test("with no room for General, batch set names the story in one line and it is listed last", { timeout: 180000 }, (t) => {
  const tracks = range(9).map((n) => track(`t${n}`, n === 1 ? [1] : n === 8 ? [3] : []));
  const p = project(t, [story(1), story(2), story(3)], tracks);
  const done = p.run("batch", "set", "night", "2", "1");
  assert.equal(done.status, 0, done.stderr);
  const named = `${done.stdout}${done.stderr}`.split(/\r?\n/).filter((line) => /#2\b/.test(line) && !line.startsWith("Batch "));
  assert.equal(named.length, 1, done.stdout);
  assert.deepEqual(p.ids(), [1, 3, 2]);
  assert.equal(p.plan().tracks.length, 9);
});

test("a first not-started step that is not the planner's gives one suggestion line and moves nothing", { timeout: 180000 }, (t) => {
  const p = project(t, [story(1), story(2)], [track("alpha", [1]), track("beta", [2])]);
  assert.deepEqual(p.ids(), [1, 2]);
  assert.doesNotMatch(p.text(), /Suggested first/);
  p.ok("status", "step", "add", "Two first", "--story", "2");
  const before = [fs.readFileSync(p.planFile, "utf8"), fs.readFileSync(p.listFile, "utf8")];
  const text = p.text();
  assert.deepEqual(text.match(/^Suggested first:.*$/gm), ["Suggested first: Story 1 é (#1). Order kept."]);
  assert.equal(p.goal().steps[0].story, 2);
  assert.deepEqual([fs.readFileSync(p.planFile, "utf8"), fs.readFileSync(p.listFile, "utf8")], before);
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

test("a plan.json that does not parse is said, and the batch's stories show as today", { timeout: 180000 }, (t) => {
  const p = project(t, [story(1), story(2)]);
  p.ok("batch", "set", "night", "2");
  fs.writeFileSync(p.planFile, "{ broken");
  const model = JSON.parse(p.ok("status", "--json", "--no-file"));
  assert.deepEqual(model.goal.steps.map((step) => step.story), [2]);
  assert.match(model.unverified.join("; "), /plan\.json/);
});

// the plan's departures (docs/specs/plan-three-features.md, value 4, #1095)
const { world, shownPlan } = require("../helpers/plan-world");

test("a dropped planned feature with no parts is listed as taken out with date and why, and counted", { timeout: 180000 }, (t) => {
  const p = world(t);
  p.ok("batch", "set", "Night", "1", "2");
  p.ok("drop", "2", "--reason", "gone é");
  const plan = shownPlan(p);
  assert.deepEqual(plan.row(2).slice(2), ["0 of 0", "0", "1"], plan.text);
  assert.match(plan.text, /Taken out: [^\n]*#2\b.*\d{4}-\d{2}-\d{2}: gone é/);
});

test("a part moved out of a planned feature needs a why and stays listed as taken out", { timeout: 180000 }, (t) => {
  const p = world(t);
  p.ok("batch", "set", "Night", "1", "2");
  p.refused(["set", "5", "--parent", "none"], /say why/);
  p.ok("set", "5", "--parent", "none", "--why", "not this one é");
  p.ok("set", "6", "--parent", "3", "--why", "belongs there é");
  const plan = shownPlan(p);
  assert.deepEqual(plan.row(1).slice(2), ["0 of 1", "0", "2"], plan.text);
  for (const [id, why] of [[5, "not this one é"], [6, "belongs there é"]]) assert.match(plan.text, new RegExp(`Taken out: [^\\n]*#${id}\\b.*\\d{4}-\\d{2}-\\d{2}: ${why}`));
});

const taken = (id, why) => new RegExp(`Taken out: [^\\n]*#${id}\\b.*\\d{4}-\\d{2}-\\d{2}: ${why}`);

test("deleting a planned part needs a why and stays listed as taken out", { timeout: 180000 }, (t) => {
  const p = world(t);
  p.ok("batch", "set", "Night", "1", "2");
  p.refused(["delete", "5"], /say why/);
  p.ok("delete", "5", "--why", "twice é");
  const plan = shownPlan(p);
  assert.deepEqual(plan.row(1).slice(2), ["0 of 2", "0", "1"], plan.text);
  assert.match(plan.text, taken(5, "twice é"));
});

test("a planned feature with parts is deleted with a why and stays listed with its parts", { timeout: 180000 }, (t) => {
  const p = world(t);
  p.ok("batch", "set", "Night", "1");
  p.refused(["delete", "1"], /say why/);
  p.ok("delete", "1", "--why", "gone é");
  const shown = p.ok("status", "--no-file");
  for (const id of [1, 5, 6, 7]) assert.match(shown, taken(id, "gone é"));
  assert.deepEqual(p.ids(), []);
});

test("a dropped part taken off its feature needs a why and stays listed as taken out", { timeout: 180000 }, (t) => {
  const p = world(t);
  p.ok("batch", "set", "Night", "1", "2");
  p.ok("drop", "6", "--reason", "x é");
  p.refused(["set", "6", "--parent", "none"], /say why/);
  p.ok("set", "6", "--parent", "none", "--why", "detached é");
  const plan = shownPlan(p);
  assert.deepEqual(plan.row(1).slice(2), ["0 of 2", "0", "1"], plan.text);
  assert.match(plan.text, taken(6, "detached é"));
});

test("an agent cannot move a part out of a planned feature", { timeout: 180000 }, (t) => {
  const p = world(t);
  p.ok("batch", "set", "Night", "1");
  const done = require("node:child_process").spawnSync(process.execPath, [require("../helpers/story-mgmt").CLI, "story", "set", "5", "--parent", "none", "--why", "sneak"],
    { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 120000, env: { ...process.env, ...p.env, TRICKSTER_AGENT: "builder" } });
  assert.equal(done.status, 1, done.stdout + done.stderr);
  assert.match(done.stderr, /main conversation/); // the home gate of `set --parent` answers before the plan's own
  assert.equal(p.item(5).parent, 1);
});

test("an agent cannot merge a planned part out of the plan", { timeout: 180000 }, (t) => {
  const p = world(t);
  p.ok("batch", "set", "Night", "1");
  const done = require("node:child_process").spawnSync(process.execPath, [require("../helpers/story-mgmt").CLI, "story", "merge", "5", "8", "--why", "sneak"],
    { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 120000, env: { ...process.env, ...p.env, TRICKSTER_AGENT: "builder" } });
  assert.equal(done.status, 1, done.stdout + done.stderr);
  assert.match(done.stderr, /main conversation/);
  assert.equal(p.item(5).parent, 1);
});

test("merging a planned part away needs a why and stays listed as taken out", { timeout: 180000 }, (t) => {
  const p = world(t);
  p.ok("batch", "set", "Night", "1");
  p.refused(["merge", "5", "8"], /say why/);
  p.ok("merge", "5", "8", "--why", "same work é");
  const plan = shownPlan(p);
  assert.deepEqual(plan.row(1).slice(2), ["0 of 2", "0", "1"], plan.text);
  assert.match(plan.text, taken(5, "same work é"));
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
