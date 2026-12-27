// Stale specs (docs/specs/stale-specs.md, story #894): the journey stale-warn (value 7), the rules of value 2 (what counts as a
// change in the area) and the texts around (value 5's sentence in #857's spec, the rule and plan texts). The rules run through
// the story CLI in a temp project. The journeys: test/story/stale-specs.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT, PIN } = require("../helpers/project");
const { story } = require("../helpers/inbox-work");
const { scene, land, ready, hash8, VALUES, STALE } = require("../helpers/stale-specs");
const { cardFile } = require("../helpers/spec-ready");

const read = (...parts) => fs.readFileSync(path.join(ROOT, ...parts), "utf8").replace(/\r\n?/g, "\n");
const names = (text) => [...text.matchAll(/#(\d+) \(/g)].map((one) => one[1]).sort();
const raw = (work) => ({ version: 1, trickster: PIN, work });

test("stale-warn: warn prints the stale line and the card save and brief go on", { timeout: 120000 }, (t) => {
  const p = scene(t, { config: { work: { profiles: { normal: { staleSpecs: "warn" } } } } });
  land(p, { id: 7, pr: 50, files: { "src/cart.js": "cart changed 50" } });
  const card = cardFile(p);
  const saved = p.cli(["card", "save", "1", card]);
  assert.equal(saved.status, 0, saved.stderr);
  assert.match(saved.stderr, /warning: [^\n]*\(#1\): the spec is stale/);
  assert.equal(p.cli(["card", "brief", "1"]).status, 0);
});

test("stale-warn: staleSpecs is block for every profile, light too (#1189); an unknown value is refused by the config check", { timeout: 120000 }, () => {
  const { withDefaults, validateConfig } = require("../../scripts/lib/config");
  const { profiles } = withDefaults(raw()).work;
  assert.deepEqual(["light", "normal", "turbo", "night"].map((name) => profiles[name].staleSpecs), ["block", "block", "block", "block"]);
  assert.deepEqual(validateConfig(raw({ profiles: { normal: { staleSpecs: "warn" } } })), []);
  assert.ok(validateConfig(raw({ profiles: { normal: { staleSpecs: "sometimes" } } })).some((line) => line.startsWith("work.profiles.normal.staleSpecs: ")));
});

test("rules: shared, version and docs files and other folders do not count", { timeout: 120000 }, (t) => {
  const p = scene(t, { config: { planner: { sharedFiles: ["shared/common.js"] } } });
  land(p, { id: 7, pr: 50, files: { "shared/common.js": "x" } });
  land(p, { id: 8, pr: 51, files: { "package.json": "{}", "docs/guide.md": "g" } });
  land(p, { id: 9, pr: 52, files: { "lib/elsewhere/b.js": "y" } });
  const done = ready(p);
  assert.doesNotMatch(done.text, /stale/, done.text);
  land(p, { id: 11, pr: 53, files: { "src/cart.js": "named" } });
  assert.deepEqual(names(ready(p).text), ["11"], "only the merge that counts is named");
});

test("rules: the same file, the same folder, a pattern and a merged spec count; each merge is named once, at most 5 then +n more", { timeout: 120000 }, (t) => {
  const p = scene(t);
  land(p, { id: 7, pr: 50, files: { "src/cart.js": "named" } });
  land(p, { id: 8, pr: 51, files: { "src/cart-two.js": "same folder" } });
  land(p, { id: 9, pr: 52, files: { "src/pay/deep/x.js": "pattern" } });
  land(p, { id: 10, pr: 53, files: { "docs/specs/other.md": "# Other (story #10)\n\n**Files and callers**: `src/cart.js`." } });
  const done = ready(p);
  assert.match(done.text, STALE);
  assert.equal(done.text.match(STALE)[1], "4");
  assert.deepEqual(names(done.text), ["10", "7", "8", "9"]);
  for (const id of [11, 12, 13]) land(p, { id, pr: 60 + id, files: { "src/cart.js": `again ${id}` } });
  const many = ready(p).text;
  assert.equal(names(many).length, 5, "at most 5 named");
  assert.match(many, /\+2 more/);
});

test("rules: a merge of a story of the same track counts, whatever it changed", { timeout: 120000 }, (t) => {
  // a spec that names no path (#1172 value 20)
  const p = scene(t, { stories: [story(7, { kind: "fix" })], parts: { Touches: "The cart, as a whole." } });
  fs.writeFileSync(path.join(p.state, "plan.json"), JSON.stringify({ version: 1, tracks: [{ id: "cart", name: "Cart", direction: "one cart", stories: [1, 7] }], needs: [] }));
  land(p, { id: 7, pr: 50, files: { "lib/elsewhere/z.js": "z" } });
  assert.match(ready(p).text, /\(#7\) \(/);
});

test("rules: a story with a tests-written fact is not asked", { timeout: 120000 }, (t) => {
  const p = scene(t);
  land(p, { id: 7, pr: 50, files: { "src/cart.js": "named" } });
  assert.match(ready(p).text, /stale/);
  const done = p.cli(["fact", "1", "tests-written", "--force", "test setup: no tool wrote it", "--by", "test-writer", "--data", JSON.stringify({ branch: "feature/x", commit: "abc1234", failing: 2 })]);
  assert.equal(done.status, 0, done.stderr);
  assert.doesNotMatch(ready(p).text, /stale/);
  assert.doesNotMatch(p.cli(["plan", "--path"]).stdout, /Stale:/);
});

test("rules: changed Spec values of a risky story ask for the critic again, not only the owner", { timeout: 120000 }, (t) => {
  const p = scene(t);
  const changed = require("../../scripts/story/store").openStore(p.main).change((list) => ({ status: 200, list: { ...list, items: list.items.map((one) => ({ ...one, route: { path: "risky", by: "owner", why: "test" } })) } }));
  assert.equal(changed.error, undefined);
  p.again({ values: `${VALUES}\n3. A third value.`, hash: hash8(VALUES) });
  const done = ready(p);
  assert.match(done.text, /Spec values/);
  assert.match(done.text, /critic/i);
});

test("texts: #857's value 14 loses 'No new critic is needed'; the rule and the plan text name the stale spec round", { timeout: 60000 }, () => {
  assert.doesNotMatch(read("docs", "specs", "spec-ready.md"), /No new critic is needed/);
  const rule = read("rules", "feature-spec.md");
  assert.match(rule, /stale/i);
  assert.match(rule, /--still-right/);
  assert.match(read("skills", "orchestrate", "plan.md"), /Specs the base has moved under: compare them in one go/);
});
