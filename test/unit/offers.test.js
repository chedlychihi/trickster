// #1328 (docs/specs/auto-look.md, value 13): each tip once, to the main conversation only, and only while its switch is off and
// was never set. The tips are read from what `story look-shown` and `merge` print and from the `offered` fact.
const test = require("node:test");
const assert = require("node:assert/strict");
const { templateSet, gitIn } = require("../helpers/project");
const { lookProject } = require("../helpers/look-ok-chat");
const { cli } = require("../helpers/switch");
const { addStory } = require("../../scripts/story/stories");

const tpls = templateSet();
test.after(() => { try { tpls.check(); } finally { tpls.dispose(); } });

const LOOK_TIP = 'Tip: type "auto look on" and screen work that was checked against the drawing you agreed is added without waiting for your Look OK; you get the pictures afterwards. Screens without a drawing still ask.';
const MERGE_TIP = 'Tip: type "auto merge on" and checked, reviewed work is added to the main version without asking you. Risky work still waits for you.';

/** stories #1 (open PR), #2 and #3 */
function shop(t, ui) {
  const p = lookProject(t, ui, undefined, { template: tpls, config: { prGate: { profiles: { standard: { review: "none" } } } } });
  for (const title of ["Second", "Third"]) p.store.change((list) => addStory(list, { title, kind: "other", branch: `feature/${title}` }));
  p.fact = (story, kind, by, data) => { const done = p.store.record({ story: String(story), kind, by, data }); assert.ok(!done.error, done.error); };
  p.agreed = (story) => p.fact(story, "spec-agreed", "claude", { branch: "feature/x", commit: gitIn(p.wt, "rev-parse", "HEAD").trim(), spec: "docs/specs/a.md", values: "0" });
  p.askedFor = (story) => p.fact(story, "look-asked", "claude", { pr: 1, shownAt: new Date().toISOString(), pictures: [], head: p.head() });
  p.look = () => { const run = p.shown(1); assert.equal(run.status, 0, run.stderr); return run.stdout; };
  p.tips = () => p.facts("offered").map((one) => [one.story, one.data.switch]);
  return p;
}

test("the auto look tip follows look-shown once two agreed stories were asked for a look, then never again", { timeout: 120000 }, (t) => {
  const p = shop(t, { uxReviewer: true });
  p.agreed(1); p.agreed(2); p.askedFor(2);
  const first = p.look();
  assert.ok(first.includes(LOOK_TIP), first);
  assert.ok(first.indexOf("Pictures shown") < first.indexOf("Tip:"), "after its output");
  assert.deepEqual(p.tips(), [[null, "autoLook"]]);
  assert.doesNotMatch(p.look(), /Tip:/);
  assert.equal(p.tips().length, 1);
});

test("no auto look tip for one agreed story, nor once the switch is on or was ever set", { timeout: 120000 }, (t) => {
  const p = shop(t, { uxReviewer: true });
  const set = (value) => { const run = cli(["switch", "autoLook", value], p.wt, { ...p.env, TRICKSTER_AGENT: "" }); assert.equal(run.status, 0, run.stderr); };
  p.agreed(1); p.askedFor(2);
  assert.doesNotMatch(p.look(), /Tip:/, "story #2 has no agreed spec: one story counts");
  p.agreed(2);
  set("on");
  assert.doesNotMatch(p.look(), /Tip:/, "on");
  set("off");
  assert.doesNotMatch(p.look(), /Tip:/, "set before");
  assert.deepEqual(p.tips(), []);
});

test("the auto merge tip follows the owner's merge, not an agent's, and only once", { timeout: 120000 }, (t) => {
  const ui = { lookStep: false };
  const merged = (p) => { for (const story of [2, 3]) p.fact(story, "merged", "tool", { pr: story + 10, sha: p.head(), base: "main" }); };
  const merge = (p, env = {}) => { const run = p.run("merge", ["1"], { env: { ...p.env, ...env } }); assert.equal(run.status, 0, run.stdout + run.stderr); return run.stdout; };
  const agents = shop(t, ui);
  merged(agents);
  assert.doesNotMatch(merge(agents, { TRICKSTER_AGENT: "pr-shipper" }), /Tip:/);
  assert.deepEqual(agents.tips(), []);
  const p = shop(t, ui);
  merged(p);
  assert.ok(merge(p).includes(MERGE_TIP));
  assert.deepEqual(p.tips(), [[null, "autoMerge"]]);
});
