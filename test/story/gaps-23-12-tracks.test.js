// Workflow gaps run 23-12 (#1189) added `story track first <track>`; the one list replaced it (#1191, value 6): the order is
// the list's own, moved story by story. The old command names the new one and changes nothing.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { simplify, story } = require("../helpers/simplify");

test("track first is gone: it names the new commands, exits 1 and writes nothing", { timeout: 120000 }, (t) => {
  const p = simplify(t);
  p.seed([1, 2].map((id) => story(id)));
  p.ok("track", "add", "Gamma", "2", "--direction", "why gamma");
  const before = fs.readFileSync(p.listFile, "utf8");
  const done = p.run("track", "first", "gamma");
  assert.equal(done.status, 1);
  assert.match(done.stderr, /track first is gone: .*trickster story move <id> first/);
  assert.equal(fs.readFileSync(p.listFile, "utf8"), before);
});
