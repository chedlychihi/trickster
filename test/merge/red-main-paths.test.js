// #1513 (docs/specs/red-main-repair.md, journeys nightly-red and watch-once). A file of its own: red-main.test.js is near
// the line limit. Helper: test/helpers/red-main.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const H = require("../helpers/red-main");
const { gitIn } = require("../helpers/next-step");

const { redWorld, runs, sha7, addRepair, approve } = H;
test.after(() => { try { H.tpls.check(); } finally { H.tpls.dispose(); } });
const T = { timeout: 120000 };
const RED = "Check every lane serially";
const TITLE = "Main is green again";
const FIX = "a red nightly or by-hand run holds no merge, so fix it as an ordinary fix: ";
const storiesOf = (p) => require("../../scripts/story/store").openStore(p.main).read().items;

/** main's push run is green: `--repair` is refused → what it said; nothing added */
function refusedOnGreen(p, title = TITLE) {
  runs(p, {});
  const refused = addRepair(p, title);
  assert.notEqual(refused.status, 0, p.say(refused));
  assert.equal(storiesOf(p).length, 1, "nothing added");
  return p.say(refused);
}

test("nightly-red: with no line set the refusal prints the ordinary fix command, and that command runs", T, (t) => {
  const p = redWorld(t);
  const said = refusedOnGreen(p);
  assert.ok(said.includes(`--repair: main is not red: ${FIX}trickster story add "${TITLE}" --kind fix`), said);
  const done = p.cli("add", TITLE, "--kind", "fix");
  assert.equal(done.status, 0, p.say(done));
});

test("nightly-red: with a line set the refusal prints story idea, and that command runs", T, (t) => {
  const p = redWorld(t);
  p.story("line", "after", "1");
  const said = refusedOnGreen(p);
  assert.ok(said.includes(`--repair: main is not red: ${FIX}trickster story idea "${TITLE}"`), said);
  assert.doesNotMatch(said, /story add/);
  const done = p.cli("idea", TITLE);
  assert.equal(done.status, 0, p.say(done));
});

test("nightly-red: the printed command holds nothing a shell reads from the title", T, (t) => {
  const line = refusedOnGreen(redWorld(t), "Green a$(x)`y`").split("\n").find((one) => one.includes(FIX)) || "";
  assert.ok(line, "the ordinary-fix command is printed");
  const command = line.slice(line.indexOf(FIX) + FIX.length);
  assert.match(command, /^trickster story add "Green a/);
  assert.doesNotMatch(command, /[$`]/);
});

/** the red main held since `minutes` ago, in the saved verdict (a later read of the same run keeps it) */
const redFor = (p, minutes) => require("../../scripts/ship/merge-lock").change(p.state, (state) => { state.main.redSince = new Date(Date.now() - minutes * 60000).toISOString(); });
/** story #1 approved and held by a main red for `minutes`; `extra`: a failed lane job, named in the hold line */
function heldFor(t, minutes, extra) {
  const p = redWorld(t);
  approve(p, 1, p.sha);
  runs(p, { red: RED, extra });
  const stopped = p.merge(1); // not held(): a lane job replaces the required check's name in the line
  assert.equal(stopped.status, 1, p.say(stopped));
  assert.match(p.say(stopped), /only its repair merges/);
  p.doctor(); // the shipped facts reach the list: #1 gets its call line
  redFor(p, minutes);
  return p;
}
/** another story of s1 whose ship stopped (news that ends the watch), then one watch → all it said, and its lines holding #1 */
async function watchWithNews(p, title) {
  const branch = `feature/${title.toLowerCase()}`;
  p.add(title, "--branch", branch);
  const { id } = storiesOf(p).find((one) => one.title === title);
  p.idle({ id });
  p.fact(id, "built", { branch, commit: p.head() });
  p.row({ kind: "ship", story: String(id), branch, sha: p.head(), status: "red", reason: "Light check red" });
  const { code, output } = await p.watching().done;
  assert.equal(code, 0, output);
  assert.ok(output.includes(`(#${id})`), `the watch told the news of #${id}: ${output}`);
  return { output, own: output.split("\n").filter((line) => line.includes("(#1)") && line.includes("main is red")) };
}

test("watch-once: a hold told with its minutes is not told again when the minutes advance", T, async (t) => {
  const p = heldFor(t, 61);
  const first = await watchWithNews(p, "Second");
  assert.equal(first.own.length, 1, first.output);
  assert.match(first.own[0], /\(red for 61 minutes\)/);
  redFor(p, 75);
  const next = await watchWithNews(p, "Third");
  assert.deepEqual(next.own, [], next.output);
});

test("watch-once: a hold line cut inside the minutes is not told again when they advance", T, async (t) => {
  // without its suffix the hold line is 183 characters: the cut at 200 falls after the number, inside " minutes)"
  const length = (lane) => `main is red at ${"0".repeat(7)} (${lane}): only its repair merges; run it again when main is green`.length;
  const lane = (pad) => `lane ${"a".repeat(pad)} (ubuntu-latest)`;
  const p = heldFor(t, 61, lane(183 - length(lane(0))));
  const first = await watchWithNews(p, "Second");
  assert.equal(first.own.length, 1, first.output);
  assert.match(first.own[0], /\(red for 61 [a-z]*…/, "the fixture: cut inside the suffix");
  redFor(p, 75);
  const next = await watchWithNews(p, "Third");
  assert.deepEqual(next.own, [], next.output);
});

test("watch-once: a hold told before the hour is not told again when the minutes appear", T, async (t) => {
  const p = heldFor(t, 59);
  const first = await watchWithNews(p, "Second");
  assert.equal(first.own.length, 1, first.output);
  assert.doesNotMatch(first.own[0], /minutes/);
  redFor(p, 61);
  const next = await watchWithNews(p, "Third");
  assert.deepEqual(next.own, [], next.output);
});

test("watch-once: a second red at another commit is told, once (guard)", T, async (t) => {
  const p = heldFor(t, 5);
  const first = await watchWithNews(p, "Second");
  assert.equal(first.own.length, 1, first.output);
  runs(p, { id: 11 }, { red: RED });
  const green = await watchWithNews(p, "Third");
  assert.deepEqual(green.own, [], green.output);
  const before = sha7(p);
  gitIn(p.main, "commit", "--allow-empty", "-qm", "another commit on main");
  assert.notEqual(sha7(p), before);
  runs(p, { id: 12, red: RED });
  const again = await watchWithNews(p, "Fourth");
  assert.equal(again.own.length, 1, again.output);
  assert.ok(again.own[0].includes(`main is red at ${sha7(p)}`), again.own[0]);
  const last = await watchWithNews(p, "Fifth");
  assert.deepEqual(last.own, [], last.output);
});
