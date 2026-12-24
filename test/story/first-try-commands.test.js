// #1273 values 6, 9 and 10 (docs/specs/first-try.md): no command drops the words typed and says it worked, a track is its
// id, number or name everywhere, and a brief's first line settles which story it is for.
const test = require("node:test");
const assert = require("node:assert/strict");
const { inbox, story } = require("../helpers/inbox-work");
const { storyIn } = require("../../scripts/hooks/agent-gates");

const T = { timeout: 180000 };
const world = (t) => inbox(t, [story(1, { kind: "chore" })]);
const texts = (p) => (p.item(1).log || []).map((entry) => entry.text);

test("story log with a text saves a note; a flag it does not know is refused with the right call", T, (t) => {
  const p = world(t);
  const noted = p.cli(["log", "1", "the totals are off é"]);
  assert.equal(noted.status, 0, noted.stderr);
  assert.ok(texts(p).includes("the totals are off é"), JSON.stringify(texts(p)));
  for (const flag of ["--idea", "--foo"]) {
    const run = p.cli(["log", "1", flag, "words"]);
    assert.equal(run.status, 1, `${flag}: ${run.stdout}`);
    assert.match(run.stderr, /story (idea|log)/, flag);
  }
});

test("story fact with a flag it does not know is refused, naming --data, and records nothing", T, (t) => {
  const p = world(t);
  const before = p.facts();
  const run = p.cli(["fact", "1", "look-ok", "--branch", "x"]);
  assert.equal(run.status, 1, run.stdout);
  assert.ok(run.stderr.includes(`--data '{"branch":"x"}'`), run.stderr);
  assert.equal(p.facts(), before);
});

test("story idea with one bare word is refused and points to story list; a sentence is still an idea", T, (t) => {
  const p = world(t);
  const run = p.cli(["idea", "list"]);
  assert.equal(run.status, 1, run.stdout);
  assert.match(run.stderr, /trickster story list/);
  assert.equal(p.saved().items.length, 1);
  assert.equal(p.cli(["idea", "Round the totals once"]).status, 0);
});

test("a track is named by its id, its number or its name in any case", T, (t) => {
  const p = world(t);
  const made = p.cli(["track", "add", "Shop Floor", "--direction", "go"]);
  assert.equal(made.status, 0, made.stderr);
  for (const [at, ref] of ["shop-floor", "1", "shop floor"].entries()) {
    const run = p.cli(["add", `Story ${at} é`, "--track", ref]);
    assert.equal(run.status, 0, `${ref}: ${run.stderr}`);
  }
  const moved = p.cli(["set", "1", "--track", "SHOP FLOOR"]);
  assert.equal(moved.status, 0, moved.stderr);
  assert.deepEqual(p.saved().items.map((item) => item.track), ["shop-floor", "shop-floor", "shop-floor", "shop-floor"]);
});

test("a brief's first line that names one story settles it; a PR number never names one", () => {
  const items = [2, 3, 5].map((id) => ({ id, stage: "building" }));
  const found = (prompt) => storyIn(prompt, items).story?.id ?? null;
  assert.equal(found("Review story #2\nIt follows #3."), 2);
  assert.equal(found("Review PR #5 of #2"), 2);
  assert.equal(found("Review pull request #5, issue #3, for #2"), 2);
  assert.equal(found("Review PR #5"), null);
  assert.equal(found("Compare #2 with #3"), null);
  assert.equal(found("card on story #2\ncard on story #3"), null);
});
