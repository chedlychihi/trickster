// #855 (docs/specs/track-criteria.md, Test plan: journeys track-accept, track-batch-done, track-unreadable, track-away):
// the story CLI in a temp project (spaces, non-ASCII letters; helpers/simplify.js), the tracks added by the tests, the
// stories' fields `aim` and `gain`. Choices of these tests (the spec leaves them open): a track is named on the CLI by its
// id or printed number, the accept's line says its name (`#3 added to track One Gate`), a declined name is stored as
// `plan.declined: [{ name, at }]`, `awayPlan` returns the line of what it left out as `left`. No process outlives its
// test: every child is a spawnSync of the CLI. Nothing here touches the dashboard.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT, PIN } = require("../helpers/project");
const { simplify, story } = require("../helpers/simplify");

const lib = (...parts) => require(path.join(ROOT, "scripts", ...parts));
const said = (done) => `${done.stdout}\n${done.stderr}`;

const project = (t, config = {}) => simplify(t, config);
/** An Inbox idea (#3) under a main story (#2) and the track "One Gate" */
function accepting(t) {
  const p = project(t);
  p.ok("main", "add", "Checkout");
  p.ok("idea", "Accept me é", "--why", "Why and what");
  p.ok("track", "add", "One Gate", "--direction", "Why é");
  return p;
}
const stories = (p) => require("../../scripts/story/tracks").readPlan(p.state).tracks.find((one) => one.id === "one-gate").stories;
const ACCEPT = ["triage", "3", "accept", "--main", "2"];

// --- track-accept --------------------------------------------------------------------------------------------------

test("track-accept: an accept with aim, gain and track saves the fields, puts the story in the track and prints one line", { timeout: 120000 }, (t) => {
  const p = accepting(t);
  const done = p.run(...ACCEPT, "--aim", "ship", "--gain", "medium", "--track", "one-gate");
  assert.equal(done.status, 0, said(done));
  assert.match(done.stdout, /[^\n]*\(#3\) added to track One Gate/);
  assert.equal(done.stdout.split("\n").filter((line) => /added to track/.test(line)).length, 1);
  assert.deepEqual([p.item(3).aim, p.item(3).gain], ["ship", "medium"]);
  assert.deepEqual(stories(p), [3]);
});

test("track-accept: an unknown aim or gain is refused naming the values, nothing saved", { timeout: 120000 }, (t) => {
  const p = accepting(t);
  p.refuses([...ACCEPT, "--aim", "fast"], /ship/, /build/, /early/, /cheap/);
  p.refuses([...ACCEPT, "--gain", "huge"], /small/, /medium/, /large/);
  assert.equal(p.item(3).stage, "inbox", "still in the Inbox");
});

test("track-accept: story set saves aim and gain, none clears them, an unknown value is refused", { timeout: 120000 }, (t) => {
  const p = project(t);
  p.ok("add", "Holder é", "--size", "S");
  p.ok("set", "2", "--aim", "cheap", "--gain", "large");
  assert.deepEqual([p.item(2).aim, p.item(2).gain], ["cheap", "large"]);
  p.ok("set", "2", "--aim", "none", "--gain", "none");
  assert.deepEqual([p.item(2).aim, p.item(2).gain], [undefined, undefined]);
  p.refuses(["set", "2", "--aim", "fast"], /ship/, /cheap/);
});

test("track-accept: a track retired meanwhile: the accept holds, the story stays in no track and the line names the track", { timeout: 120000 }, (t) => {
  const p = accepting(t);
  p.ok("track", "add", "Gone", "--direction", "Why é");
  p.ok("track", "retire", "gone");
  const done = p.run(...ACCEPT, "--aim", "build", "--gain", "small", "--track", "gone");
  assert.equal(done.status, 0, said(done));
  assert.match(done.stdout, /gone/i);
  assert.match(done.stdout, /in no track|in none/i);
  assert.notEqual(p.item(3).stage, "inbox", "the accept held");
  assert.deepEqual([p.item(3).aim, p.item(3).gain], ["build", "small"]);
  assert.equal(p.item(3).track, undefined);
});

test("track-accept: the sweep's apply file takes aim, gain and track with an accept", { timeout: 120000 }, (t) => {
  const p = accepting(t);
  const file = path.join(p.dir, "sweep apply é.json");
  fs.writeFileSync(file, JSON.stringify({ sweepAt: new Date().toISOString(), goal: "g", items: [{ kind: "triage", id: 3, exit: "accept", main: 2, aim: "early", gain: "large", track: "one-gate", updatedAt: p.item(3).updatedAt }] }));
  const done = p.run("sweep", "apply", file);
  assert.equal(done.status, 0, said(done));
  assert.match(said(done), /[^\n]*\(#3\) added to track One Gate/);
  assert.deepEqual([p.item(3).aim, p.item(3).gain], ["early", "large"]);
  assert.deepEqual(stories(p), [3]);
});

// --- track-away ----------------------------------------------------------------------------------------------------

test("track-away: in Away an accept with aim, gain and track is not made and no track is touched", { timeout: 120000 }, (t) => {
  const p = accepting(t);
  p.git("config", "--local", "trickster.mode", "away");
  p.git("config", "--local", "trickster.awayUntil", new Date(Date.now() + 3600e3).toISOString());
  const done = p.run(...ACCEPT, "--aim", "ship", "--gain", "small", "--track", "one-gate");
  assert.equal(done.status, 0, said(done));
  assert.equal(p.item(3).stage, "inbox");
  assert.equal(p.item(3).aim, undefined);
  assert.doesNotMatch(done.stdout, /added to track/);
  assert.deepEqual(stories(p), []);
});

const away = (stories, hours = 1) => lib("story", "needs-you.js").awayPlan({ stories, config: lib("lib", "config.js").withDefaults({ version: lib("lib", "config.js").FORMAT, trickster: PIN, modes: { awayLengths: [hours] } }) });
const ready = (id, fields = {}) => ({ id, title: `Story ${id}`, stage: "checks", kind: "fix", size: "S", steps: [], log: [], needs: null, ...fields });

test("track-away: a story that does not fit the length is skipped, not the end of the list", { timeout: 120000 }, () => {
  assert.deepEqual(away([ready(1, { size: "L" }), ready(2)]).ids, [2]);
});

test("track-away: a story on the risky route and one with a needs line are left out", { timeout: 120000 }, () => {
  const plan = away([ready(1, { route: { path: "risky", by: "router", why: "protected" } }), ready(2, { needs: "Which tax rule applies?" }), ready(3)], 5);
  assert.deepEqual(plan.ids, [3]);
});

test("track-away: one line names what was left out and why", { timeout: 120000 }, () => {
  const plan = away([ready(1, { route: { path: "risky", by: "router", why: "protected" } }), ready(2, { needs: "Which tax rule applies?" }),
    ready(3, { stage: "todo", kind: "feature" }), ready(4)], 5);
  assert.deepEqual(plan.ids, [4]);
  assert.equal(plan.left.split("\n").length, 1, "one line");
  for (const [id, why] of [[1, /risky/i], [2, /needs/i], [3, /spec/i]]) assert.match(plan.left, new RegExp(`#${id}\\b[^#]*${why.source}`, "i"), `#${id}`);
});

// --- Prepared ------------------------------------------------------------------------------------------------------

test("prepared: the sweep's path prints `Prepared: <n> of <m> min` and the first 3 stories that miss a spec, in path order", { timeout: 120000 }, (t) => {
  const p = project(t);
  p.seed([1, 2, 3, 4, 5].map((id) => story(id)));
  const text = p.ok("sweep");
  const lines = text.split("\n");
  const at = lines.findIndex((line) => /^Prepared: \d+ of 180 min/.test(line));
  assert.ok(at >= 0, `no Prepared line in:\n${text}`);
  const block = [lines[at], ...lines.slice(at + 1).filter((line, i, rest) => rest.slice(0, i + 1).every((one) => /^\s/.test(one)))].join("\n");
  const pathIds = [...text.matchAll(/^\s+\d+\. .*?\(#(\d+)\)/gm)].map((found) => found[1]);
  const named = [...block.matchAll(/#(\d+)/g)].map((found) => found[1]);
  assert.deepEqual(named, pathIds.slice(0, 3));
});
