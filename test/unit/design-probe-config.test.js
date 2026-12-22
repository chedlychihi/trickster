// #675 design probe (docs/specs/design-probe.md), Test plan 4 and value 3: `designProbe.kinds` is a list of strings or
// false (a number is refused), a project kind that behaves `like: feature` gets the probe, a kind list without
// feature leaves a normal feature card alone, and a risky card is always checked. No migration: a missing key
// means the default (`["feature"]`), which the card tests of test/unit/design-probe-card.test.js run on.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT } = require("../helpers/project");
const { storyProject } = require("../helpers/story-mgmt");
const { specText, commitSpec, cardFile } = require("../helpers/probe-spec");

const T = { timeout: 120000 };
const errorsOf = (designProbe) => require(path.join(ROOT, "scripts", "lib", "config.js")).validateConfig({ version: 9, trickster: "1.0.0", designProbe }).join("\n");
const SPIKE = { kind: "kind", name: "spike", like: "feature" };
const RISKY = "## First real run\n- a stale-branch test: a branch behind its base\n";

test("config: designProbe.kinds takes a list of strings, an empty list or false", () => {
  for (const kinds of [["feature"], ["feature", "spike"], [], false]) assert.equal(errorsOf({ kinds }), "", JSON.stringify(kinds));
});

test("config: designProbe.kinds refuses a number, true, a bare string and a list holding a non-string, naming the key", () => {
  for (const kinds of [5, true, "feature", [1], ["feature", null]]) assert.match(errorsOf({ kinds }), /designProbe\.kinds/, JSON.stringify(kinds));
});

function setup(t, config, cardOptions) {
  const p = storyProject(t, { branches: { base: "main" }, ...config }, {});
  p.card = cardFile(p, "card", cardOptions);
  p.feature = (title, kind = "feature") => {
    p.ok("add", title, "--kind", kind);
    const id = p.id(title);
    commitSpec(p, id, { text: specText(id, { mark: "spec v4" }) });
    p.ok("fact", String(id), "tests-written", "--force", "test setup: no tool wrote it", "--by", "test-writer", "--data", JSON.stringify({ branch: `feature/${id}-probe`, commit: "abc1234", failing: 2 })); // a risky card needs it
    return id;
  };
  return p;
}

test("card save: a project kind that behaves like feature gets the probe", T, (t) => {
  const p = setup(t, { extensions: [SPIKE] });
  const id = p.feature("Spike é", "spike");
  const done = p.run("card", "save", String(id), p.card);
  assert.equal(done.status, 1, done.stdout);
  assert.match(done.stderr, new RegExp(`card refused: [^\\n]*\\(#${id}\\): spec docs/specs/probe-fixture\\.md has no "## Design probe" section`));
});

test("card save: kinds without feature leave a normal feature card alone, a risky one is still checked", T, (t) => {
  const p = setup(t, { designProbe: { kinds: ["chore"] } }, { extra: RISKY });
  const normal = p.feature("Cart é");
  assert.equal(p.run("card", "save", String(normal), p.card).status, 0, "feature is not in kinds");
  const risky = p.feature("Ship é");
  const done = p.run("card", "save", String(risky), p.card, "--route", "risky");
  assert.equal(done.status, 1, done.stdout);
  assert.match(done.stderr, /has no "## Design probe" section/);
  assert.equal(fs.existsSync(path.join(p.state, "cards", `${risky}.json`)), false);
});
