// #855 (docs/specs/track-criteria.md, Test plan: journeys track-accept, track-batch-done, track-unreadable, track-away):
// the story CLI in a temp project (spaces, non-ASCII letters; helpers/simplify.js), plan.json written by the tests, the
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
const ago = (days) => new Date(Date.now() - days * 86400000).toISOString();
const track = (id, stories = [], extra = {}) => ({ id, name: extra.name || id, direction: `Why ${id}`, stories, retiredAt: null, ...extra });
const merged = (id, extra = {}) => story(id, { doneAt: ago(1), resolution: { kind: "done", merged: true, pr: 900 + id, by: "merge", at: ago(1) }, ...extra });
const ended = (id) => story(id, { doneAt: ago(1), resolution: { kind: "wont-do", by: "you", at: ago(1) } });
const BATCH = (name = "b1") => ({ batch: { name, goal: null, ids: [], at: ago(1) } });
const said = (done) => `${done.stdout}\n${done.stderr}`;

/** A project with plan.json helpers; p.write(plan) seeds it, p.plan() reads it, p.bytes() is its text (null: no file) */
function project(t, config = {}) {
  const p = simplify(t, config);
  p.planFile = path.join(p.state, "plan.json");
  p.write = (plan) => fs.writeFileSync(p.planFile, JSON.stringify({ version: 1, tracks: [], needs: [], ...plan }, null, 2));
  p.plan = () => JSON.parse(fs.readFileSync(p.planFile, "utf8"));
  p.bytes = () => (fs.existsSync(p.planFile) ? fs.readFileSync(p.planFile, "utf8") : null);
  return p;
}
/** An Inbox idea (#3) under a main story (#2), a track "One Gate" in plan.json */
function accepting(t, tracks = [track("one-gate", [], { name: "One Gate" })]) {
  const p = project(t);
  p.ok("main", "add", "Checkout");
  p.ok("idea", "Accept me é", "--why", "Why and what");
  p.write({ tracks });
  return p;
}
const ACCEPT = ["triage", "3", "accept", "--main", "2"];

// --- track-accept --------------------------------------------------------------------------------------------------

test("track-accept: an accept with aim, gain and track saves the fields, puts the story in the track and prints one line", { timeout: 120000 }, (t) => {
  const p = accepting(t);
  const done = p.run(...ACCEPT, "--aim", "ship", "--gain", "medium", "--track", "one-gate");
  assert.equal(done.status, 0, said(done));
  assert.match(done.stdout, /[^\n]*\(#3\) added to track One Gate/);
  assert.equal(done.stdout.split("\n").filter((line) => /added to track/.test(line)).length, 1);
  assert.deepEqual([p.item(3).aim, p.item(3).gain], ["ship", "medium"]);
  assert.deepEqual(p.plan().tracks[0].stories, [3]);
});

test("track-accept: the plan shows the accepted story with its because", { timeout: 120000 }, (t) => {
  const p = accepting(t);
  p.ok(...ACCEPT, "--aim", "ship", "--gain", "medium", "--track", "one-gate");
  const text = p.ok("plan", "--path");
  assert.match(text, /^Path \(by track\)$/m);
  assert.match(text, /^\s+\d+\. [^\n]*\(#3\) .*because ship, medium gain for \d+ min$/m);
});

test("track-accept: an unknown aim or gain is refused naming the values, nothing saved", { timeout: 120000 }, (t) => {
  const p = accepting(t);
  const plan = p.bytes();
  p.refuses([...ACCEPT, "--aim", "fast"], /ship/, /build/, /early/, /cheap/);
  p.refuses([...ACCEPT, "--gain", "huge"], /small/, /medium/, /large/);
  assert.equal(p.item(3).stage, "inbox", "still in the Inbox");
  assert.equal(p.bytes(), plan);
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
  const p = accepting(t, [track("gone", [], { name: "Gone Track", retiredAt: ago(1) })]);
  const plan = p.bytes();
  const done = p.run(...ACCEPT, "--aim", "build", "--gain", "small", "--track", "gone");
  assert.equal(done.status, 0, said(done));
  assert.match(done.stdout, /Gone Track|gone/);
  assert.match(done.stdout, /in no track|in none/i);
  assert.notEqual(p.item(3).stage, "inbox", "the accept held");
  assert.deepEqual([p.item(3).aim, p.item(3).gain], ["build", "small"]);
  assert.equal(p.bytes(), plan, "plan.json untouched");
});

test("track-accept: the sweep's apply file takes aim, gain and track with an accept", { timeout: 120000 }, (t) => {
  const p = accepting(t);
  const file = path.join(p.dir, "sweep apply é.json");
  fs.writeFileSync(file, JSON.stringify({ sweepAt: new Date().toISOString(), goal: "g", items: [{ kind: "triage", id: 3, exit: "accept", main: 2, aim: "early", gain: "large", track: "one-gate", updatedAt: p.item(3).updatedAt }] }));
  const done = p.run("sweep", "apply", file);
  assert.equal(done.status, 0, said(done));
  assert.match(said(done), /[^\n]*\(#3\) added to track One Gate/);
  assert.deepEqual([p.item(3).aim, p.item(3).gain], ["early", "large"]);
  assert.deepEqual(p.plan().tracks[0].stories, [3]);
});

// --- track-batch-done ----------------------------------------------------------------------------------------------

const batchProject = (t, items, tracks, extra = {}) => {
  const p = project(t);
  p.seed(items, { ...BATCH(), ...extra });
  p.write({ tracks });
  return p;
};

test("track-batch-done: a batch that ends prints the done track's line and writes no track", { timeout: 120000 }, (t) => {
  const p = batchProject(t, [merged(1), merged(2), story(3, { aim: "ship", gain: "large" })], [track("one-gate", [1, 2], { name: "One Gate" })]);
  const plan = p.bytes();
  const done = p.run("batch", "done");
  assert.equal(done.status, 0, said(done));
  assert.match(done.stdout, /Track One Gate: all 2 stories merged: close it\?/);
  assert.equal(p.bytes(), plan, "plan.json not written");
});

test("track-batch-done: only a track with a merged story and no open one is offered: an ended story leaves, an empty track never", { timeout: 120000 }, (t) => {
  const p = batchProject(t, [merged(1), story(2), merged(3), merged(4), ended(5)], [
    track("open-one", [1, 2], { name: "Open One" }), track("empty", [], { name: "Empty One" }), track("done-one", [3, 4, 5], { name: "Done One" })]);
  const done = p.ok("batch", "done");
  assert.match(done, /Track Done One: all 2 stories merged: close it\?/);
  assert.doesNotMatch(done, /Track Open One/);
  assert.doesNotMatch(done, /Track Empty One/);
});

test("track-batch-done: `track loose` lists the open accepted stories in no track with aim, gain and size, never a tracked, merged or Inbox one", { timeout: 120000 }, (t) => {
  const p = batchProject(t, [story(3, { aim: "ship", gain: "large", size: "S" }), story(4, { aim: "build", gain: "small", size: "L" }), story(5), merged(6), story(7), story(8, { stage: "inbox" })],
    [track("one-gate", [7], { name: "One Gate" })]);
  const before = p.bytes();
  const text = p.ok("track", "loose");
  const line = (id) => text.split("\n").find((one) => new RegExp(`^\\s*.*\\(#${id}\\)`).test(one)) || "";
  assert.match(line(3), /ship/);
  assert.match(line(3), /large/);
  assert.match(line(3), /\bS\b/);
  assert.match(line(4), /build.*small|small.*build/);
  assert.match(line(4), /\bL\b/);
  assert.match(line(5), /\S/, "a story without aim or gain is listed too");
  for (const id of [6, 7, 8]) assert.equal(line(id), "", `#${id} is not loose`);
  assert.equal(p.bytes(), before, "a read");
});

test("track-batch-done: a declined name is kept with its date, printed by `track loose` and still takeable by `track add`", { timeout: 120000 }, (t) => {
  const p = batchProject(t, [story(3)], []);
  p.ok("track", "decline", "Angle X é");
  const [one] = p.plan().declined;
  assert.equal(one.name, "Angle X é");
  assert.match(String(one.at), /^\d{4}-\d{2}-\d{2}/);
  assert.match(p.ok("track", "loose"), /Angle X é/);
  p.ok("track", "add", "Angle X é", "--direction", "the owner asked", "3");
  assert.deepEqual(p.plan().tracks.map((one) => one.id).length, 1);
});

test("track-batch-done: the last 20 declined names are kept", { timeout: 120000 }, (t) => {
  const p = batchProject(t, [story(3)], []);
  p.write({ declined: Array.from({ length: 20 }, (_, i) => ({ name: `old ${i}`, at: ago(30 - i).slice(0, 10) })) });
  p.ok("track", "decline", "newest one");
  const names = p.plan().declined.map((one) => one.name);
  assert.equal(names.length, 20);
  assert.ok(names.includes("newest one"));
  assert.ok(!names.includes("old 0"), "the oldest went");
});

test("track-batch-done: a track kept open is offered again only after another story of it merged", { timeout: 120000 }, (t) => {
  const p = batchProject(t, [merged(1), merged(2)], [track("one-gate", [1, 2], { name: "One Gate" })]);
  assert.match(p.ok("batch", "done"), /Track One Gate: all 2 stories merged/);
  p.ok("track", "keep", "one-gate");
  assert.equal(p.plan().tracks[0].keptAt, 2);
  p.seed([merged(1), merged(2)], BATCH("b2"));
  assert.doesNotMatch(p.ok("batch", "done"), /Track One Gate/, "same count: not offered");
  p.seed([merged(1), merged(2), merged(3)], BATCH("b3"));
  const plan = p.plan();
  p.write({ ...plan, tracks: [{ ...plan.tracks[0], stories: [1, 2, 3] }] });
  assert.match(p.ok("batch", "done"), /Track One Gate: all 3 stories merged: close it\?/);
});

// --- track-unreadable ----------------------------------------------------------------------------------------------

test("track-unreadable: a plan.json that does not parse: the plan prints in score order, says why and leaves the file", { timeout: 120000 }, (t) => {
  const p = project(t);
  p.seed([story(1, { gain: "small" }), story(2, { gain: "large" })]);
  fs.writeFileSync(p.planFile, "{ not json é");
  const text = p.ok("plan", "--path");
  const order = [...text.matchAll(/^\s+\d+\. .*?\(#(\d+)\)/gm)].map((found) => Number(found[1]));
  assert.deepEqual(order.slice(0, 2), [2, 1], "score order");
  assert.match(text, /plan\.json[^\n]*track order|track order[^\n]*plan\.json/i);
  assert.equal(p.bytes(), "{ not json é");
});

// --- track-away ----------------------------------------------------------------------------------------------------

test("track-away: in Away an accept with aim, gain and track is not made and no track is touched", { timeout: 120000 }, (t) => {
  const p = accepting(t);
  p.git("config", "--local", "trickster.mode", "away");
  p.git("config", "--local", "trickster.awayUntil", new Date(Date.now() + 3600e3).toISOString());
  const plan = p.bytes();
  const done = p.run(...ACCEPT, "--aim", "ship", "--gain", "small", "--track", "one-gate");
  assert.equal(done.status, 0, said(done));
  assert.equal(p.item(3).stage, "inbox");
  assert.equal(p.item(3).aim, undefined);
  assert.doesNotMatch(done.stdout, /added to track/);
  assert.equal(p.bytes(), plan);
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

// --- Prepared and the profile's order ------------------------------------------------------------------------------

test("prepared: plan --path prints `Prepared: <n> of <m> min` and the first 3 stories that miss a spec, in path order", { timeout: 120000 }, (t) => {
  const p = project(t);
  p.seed([1, 2, 3, 4, 5].map((id) => story(id)));
  const text = p.ok("plan", "--path");
  const lines = text.split("\n");
  const at = lines.findIndex((line) => /^Prepared: \d+ of 180 min/.test(line));
  assert.ok(at >= 0, `no Prepared line in:\n${text}`);
  const block = [lines[at], ...lines.slice(at + 1).filter((line, i, rest) => rest.slice(0, i + 1).every((one) => /^\s/.test(one)))].join("\n");
  const pathIds = [...text.matchAll(/^\s+\d+\. .*?\(#(\d+)\)/gm)].map((found) => found[1]);
  const named = [...block.matchAll(/#(\d+)/g)].map((found) => found[1]);
  assert.deepEqual(named, pathIds.slice(0, 3));
});

test("plan order: the profile's planOrder gain shows in the path's head", { timeout: 120000 }, (t) => {
  const p = project(t, { work: { profiles: { normal: { planOrder: "gain" } } } });
  p.seed([story(1, { gain: "small" })]);
  assert.match(p.ok("plan", "--path"), /^Path \(by gain\)$/m);
});
