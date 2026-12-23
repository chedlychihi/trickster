// Workflow gaps run 23-12 (#1189), Spec value 3: `story track first <track>` puts one track before the others.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { simplify, story } = require("../helpers/simplify");

const track = (id, stories, retiredAt = null) => ({ id, name: id, direction: `Why ${id}`, stories, retiredAt });

function project(t) {
  const p = simplify(t);
  p.seed([1, 2, 3].map((id) => story(id)));
  p.file = path.join(p.state, "plan.json");
  fs.writeFileSync(p.file, JSON.stringify({ version: 1, needs: [], tracks: [track("alpha", [1]), track("beta", [2]), track("gamma", [3]), track("old-r1", [], "2026-10-01T00:00:00.000Z")] }));
  p.ids = () => JSON.parse(fs.readFileSync(p.file, "utf8")).tracks.map((one) => one.id);
  p.path = () => [...p.ok("plan", "--path").matchAll(/^\s*\d+\. .*?\(#(\d+)\)/gm)].map((one) => Number(one[1]));
  return p;
}

test("track first: one name puts that track before the others, whose order stays, and the plan follows", { timeout: 120000 }, (t) => {
  const p = project(t);
  assert.deepEqual(p.path(), [1, 2, 3]);
  p.ok("track", "first", "gamma");
  assert.deepEqual(p.ids(), ["gamma", "alpha", "beta", "old-r1"]);
  assert.deepEqual(p.path(), [3, 1, 2]);
});

test("track first: an unknown name is refused by name and writes nothing", { timeout: 120000 }, (t) => {
  const p = project(t);
  const before = fs.readFileSync(p.file, "utf8");
  const done = p.run("track", "first", "nope");
  assert.equal(done.status, 1);
  assert.match(done.stderr, /No active track "nope"/);
  assert.equal(fs.readFileSync(p.file, "utf8"), before);
});
