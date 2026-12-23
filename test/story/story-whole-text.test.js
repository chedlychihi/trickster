// #313 part 4, whole step text (docs/specs/self-maintaining-stories.md Flow 7, Test plan "Part 4, journey whole text";
// docs/specs/self-maintaining-stories-parts.md build part 4): a step text is stored whole up to 2000 Unicode code
// points (not UTF-16 units: emoji count once); 2001 is refused with its length, never cut; readers shorten on display
// with "…" (`story show`, the panel's step row), the store never does; `story check` invariant 5 (a text stored cut at
// 120 with its whole in `details`) is clean on a whole step. The story CLI runs in a temp project (spaces, non-ASCII).
const test = require("node:test");
const { commitFor } = require("../helpers/tick");
const assert = require("node:assert/strict");
const { storyProject } = require("../helpers/story-mgmt");
const { sample, patch, serve, openPage, words } = require("../helpers/new-board-sample");

const points = (text) => [...text].length;
const WHOLE = [..."Ünïcode é 😀" + "😀é".repeat(1000)].slice(0, 2000).join(""); // 2000 code points, 3000+ UTF-16 units
const OVER = `${WHOLE}😀`; // 2001 code points
const LONE = /[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/;

function setup(t) {
  const p = storyProject(t);
  p.ok("add", "Cart é", "--done-when", "the cart works");
  return p;
}

test("a 2000-code-point step with emoji and accents reads back whole: text complete, no cut copy in details", (t) => {
  assert.equal(points(WHOLE), 2000);
  assert.ok(WHOLE.length > 2000, "UTF-16 units exceed the limit: a unit count would refuse it");
  const p = setup(t);
  p.ok("step", "add", "1", "task", WHOLE, "--serves", "1");
  const stored = p.item(1).steps[0];
  assert.equal(stored.text, WHOLE);
  assert.equal(stored.details, undefined, "the store keeps the whole text in text, never a cut text beside details");
});

test("a whole step survives tick and untick unchanged, and `story check` reports no invariant 5 break", (t) => {
  const p = setup(t);
  p.ok("step", "add", "1", "task", WHOLE, "--serves", "1");
  p.ok("tick", "1.1", commitFor(p.wt, 1));
  p.ok("untick", "1", "1");
  assert.equal(p.item(1).steps[0].text, WHOLE);
  const run = p.run("check", "--json");
  const data = JSON.parse(run.stdout);
  assert.deepEqual(data.breaks.filter((one) => Number(one.invariant) === 5), []);
});

test("a step of 2001 code points is refused with its length; nothing is stored, cut or split into details", (t) => {
  assert.equal(points(OVER), 2001);
  const p = setup(t);
  const before = JSON.stringify(p.item(1).steps);
  const done = p.run("step", "add", "1", "task", OVER, "--serves", "1");
  assert.equal(done.status, 1, done.stdout + done.stderr);
  assert.match(done.stderr, /2001/);
  assert.deepEqual(JSON.stringify(p.item(1).steps), before);
});

test("`story show` shortens a whole step to one line ending \"…\", `show --full` prints it whole", (t) => {
  const p = setup(t);
  p.ok("step", "add", "1", "task", WHOLE, "--serves", "1");
  const line = p.ok("show", "1").split("\n").find((one) => one.includes("1. "));
  assert.ok(line.endsWith("…"), `the step line ends with "…": ${line.slice(-20)}`);
  assert.ok(points(line) < 400, "one short line, not the whole text");
  assert.ok(p.ok("show", "1", "--full").includes(WHOLE), "--full prints the stored text whole");
});

test("the shortening of a long step never splits an emoji into a lone surrogate", (t) => {
  const p = setup(t);
  p.ok("step", "add", "1", "task", `${"a".repeat(198)}${"😀".repeat(100)}`, "--serves", "1"); // the 200-unit cut would fall inside the first emoji
  const out = p.ok("show", "1");
  assert.ok(!LONE.test(out), "no half emoji in the printed line");
});

test("the story window shows a long step whole (#681)", { timeout: 120000 }, async (t) => {
  const { where } = sample(t);
  patch(where, 1, { steps: [{ id: 1, type: "todo", text: WHOLE, done: false }] });
  const page = await openPage(t, await serve(t, where.main), "/story/1");
  await page.until(() => page.$('[data-story-window="1"]'), 6000, "the story");
  assert.ok(words(page.$('[data-story-window="1"]')).includes(WHOLE));
});
