// docs/specs/story-three-things.md value 7 (#1192 part G): main stories, the triage pass and the sweep are gone; each old
// command typed by hand prints the new one, changes nothing and exits 1. planSize (story-pipeline R4) is still accepted.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { storyProject } = require("../helpers/story-mgmt");
const { FORMAT, validateConfig, withDefaults } = require("../../scripts/lib/config");

const OLD = [
  [["done", "1"], /story end/], [["drop", "1"], /story end/], [["delete", "1"], /story end/], [["resolve", "1"], /story end/],
  [["resolve", "1.1"], /story step move/], [["merge", "1", "2"], /story put/], [["milestones"], /story list/],
  [["step-done", "1", "1"], /story tick/], [["step-undo", "1", "1"], /story tick/],
  [["triage", "pack"], /story accept/], [["triage", "1", "accept"], /story accept/], [["sweep"], /story accept/], [["sweep", "apply", "x.json"], /story accept/],
  [["main", "add", "Theme é"], /story track/], [["upkeep", "--yes"], /story end/], [["idea", "A find é", "--main", "1"], /--track/],
  [["set", "1", "--parent", "2"], /story put/], [["set", "1", "--tag", "x"], /--track/], [["set", "1", "--milestone", "x"], /--track/],
  [["set", "1", "--size", "S"], /story move/], [["set", "1", "--aim", "ship"], /story move/], [["set", "1", "--gain", "large", "--title", "New"], /story move/],
];

test("the ship-blocker mark is still set and cleared by hand; every other tag is gone", { timeout: 120000 }, (t) => {
  const p = storyProject(t);
  p.ok("add", "Cart é", "--kind", "docs");
  const tag = () => p.item(1).tag ?? null;
  p.ok("set", "1", "--tag", "ship-blocker");
  assert.equal(tag(), "ship-blocker");
  p.ok("set", "1", "--tag", "none");
  assert.equal(tag(), null);
  for (const args of [["set", "1", "--tag", "research"], ["set", "1", "--tag"], ["add", "Tax é", "--tag", "ux"]]) {
    const run = p.run(...args);
    assert.equal(run.status, 1, args.join(" "));
    assert.match(run.stderr, /--tag is gone: .*--track/, args.join(" "));
  }
  assert.equal(p.list().items.length, 1);
});

test("an old command typed by hand prints the new one, changes nothing and exits 1", { timeout: 300000 }, (t) => {
  const p = storyProject(t);
  p.ok("add", "Cart é", "--kind", "docs");
  p.ok("add", "Tax é", "--kind", "docs");
  const file = path.join(p.state, "stories.json"), before = fs.readFileSync(file, "utf8");
  for (const [args, next] of OLD) {
    const run = p.run(...args);
    assert.equal(run.status, 1, `story ${args.join(" ")}: ${run.stdout}${run.stderr}`);
    assert.match(run.stderr, /is gone: /, args.join(" "));
    assert.match(run.stderr, next, args.join(" "));
    assert.equal(fs.readFileSync(file, "utf8"), before, `story ${args.join(" ")} writes nothing`);
  }
});

test("planSize is 3 to 5 in every work profile, default 3", { timeout: 180000 }, () => {
  const errors = (planSize) => validateConfig({ version: FORMAT, trickster: "0.1.4", work: { profiles: { light: { planSize } } } });
  for (const good of [3, 4, 5]) assert.deepEqual(errors(good), [], `planSize ${good}`);
  for (const bad of [2, 6, "3"]) assert.ok(errors(bad).length > 0, `planSize ${JSON.stringify(bad)} is refused`);
  assert.deepEqual(Object.values(withDefaults({}).work.profiles).map((one) => one.planSize), [3, 3, 3, 3]);
});
