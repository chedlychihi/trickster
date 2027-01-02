// #407 (spec story-management, "Unknown flags"): `story set` refuses a flag it doesn't know and names the close
// match. The parent loops went with main stories (#1192).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { storyProject } = require("../helpers/story-mgmt");

/** A project with stories "Cart é" (#1), "Other ü" (#2), "Third ñ" (#3); p.bytes() the list and facts */
function setup(t) {
  const p = storyProject(t);
  for (const title of ["Cart é", "Other ü", "Third ñ"]) p.ok("add", title);
  p.bytes = () => ["stories.json", "facts.jsonl"].map((name) => (fs.existsSync(path.join(p.state, name)) ? fs.readFileSync(path.join(p.state, name), "utf8") : ""));
  return p;
}

test("#1492 D: set refuses an unknown flag with its close match, and hints at no gone release flag", (t) => {
  const p = setup(t);
  const before = p.bytes();
  const run = p.run("set", "1", "--unbranch");
  assert.equal(run.status, 1, run.stdout);
  assert.match(run.stderr, /unknown flag --unbranch \(did you mean --branch\?\)/);
  assert.doesNotMatch(p.run("set", "1", "--unrelease").stderr, /--release/);
  assert.deepEqual(p.bytes(), before);
});

test("set refuses an unknown flag with no close match, naming it, even beside a good field", (t) => {
  const p = setup(t);
  const before = p.bytes();
  const run = p.run("set", "1", "--about", "auth", "--zzqx", "1");
  assert.equal(run.status, 1, run.stdout);
  assert.match(run.stderr, /unknown flag --zzqx/);
  assert.deepEqual(p.bytes(), before);
  assert.equal(p.item(1).about, undefined);
});

