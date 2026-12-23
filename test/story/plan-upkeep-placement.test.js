// #1005 part A, as the one list keeps it (docs/specs/story-list-line.md value 5, #1191): `story idea` and `story add` put the
// story in the track named with `--track <id|name>`, else the one the config map names (`tracks.<id>.paths` globs of files
// the text names, `.words` whole words of the title), else in none; never its main story's. The real CLI in a temp project
// (spaces, non-ASCII letters). Checks the effects (stories.json), never the wording beyond the names the spec gives.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { simplify, story, main } = require("../helpers/simplify");

const T = { timeout: 240000 };
const track = (id, stories = [], extra = {}) => ({ id, name: id, direction: `Why ${id}`, stories, retiredAt: null, ...extra });
const MAP = { alpha: { paths: ["scripts/hooks/**"], words: ["hook"] }, beta: { paths: ["docs/**/*.md"], words: ["dashboard"] } };

/** A project with story #1 (the seed), the given extra items, the tracks on the list and the map in the config */
function project(t, { tracks = [track("alpha"), track("beta")], map = MAP, items = [] } = {}) {
  const p = simplify(t, map ? { tracks: map } : {});
  p.seed([p.list().items[0], ...items], { version: 4, tracks: tracks.map(({ stories, ...one }) => one) });
  /** the id of the track of the story, or null */
  p.homeOf = (id) => p.list().items.find((one) => one.id === Number(id))?.track ?? null;
  p.said = (done) => `${done.stdout}${done.stderr}`;
  p.byTitleNow = (title) => p.list().items.find((one) => one.title === title);
  return p;
}

test("main conversation: a file path in the idea's text that a track's paths match places it in that track", T, (t) => {
  const p = project(t);
  p.ok("idea", "Fix the crash in scripts/hooks/x.js é", "--why", "Why and what");
  const filed = p.byTitleNow("Fix the crash in scripts/hooks/x.js é");
  assert.ok(filed, "the idea is filed");
  assert.equal(p.homeOf(filed.id), "alpha");
});

test("main conversation: `story add` places by a whole word of the title; a longer word does not match", T, (t) => {
  const p = project(t);
  p.ok("add", "Polish the dashboard ü");
  assert.equal(p.homeOf(p.byTitleNow("Polish the dashboard ü").id), "beta");
  p.ok("add", "Rewrite the dashboarding ü"); // not a whole word: no match
  assert.equal(p.homeOf(p.byTitleNow("Rewrite the dashboarding ü").id), null);
});

test("a call with no match and no --track files the story in no track and makes no track General, agent or not", T, (t) => {
  const p = project(t);
  p.ok("idea", "Something unrelated é", "--why", "Why and what");
  const done = p.as("test-writer", "idea", "A finding nobody placed é", "--why", "Why and what", "--from", "1");
  assert.equal(done.status, 0, p.said(done));
  for (const title of ["Something unrelated é", "A finding nobody placed é"]) assert.equal(p.homeOf(p.byTitleNow(title).id), null, title);
  assert.deepEqual(p.list().tracks.map((one) => one.id), ["alpha", "beta"]);
});

test("two matching tracks: the first in track order wins", T, (t) => {
  for (const order of [["alpha", "beta"], ["beta", "alpha"]]) {
    const p = project(t, { tracks: order.map((id) => track(id)) });
    p.ok("idea", "The dashboard hook é", "--why", "Why and what");
    assert.equal(p.homeOf(p.byTitleNow("The dashboard hook é").id), order[0], "the track order decides, not the names");
  }
});

test("--track by id or by name wins over the map; an unknown track is refused", T, (t) => {
  const p = project(t, { tracks: [track("alpha"), { ...track("beta"), name: "Beta Work" }], map: MAP });
  p.ok("idea", "A hook é", "--why", "Why and what", "--track", "beta");
  assert.equal(p.homeOf(p.byTitleNow("A hook é").id), "beta", "by id");
  p.ok("add", "Another hook ü", "--track", "Beta Work");
  assert.equal(p.homeOf(p.byTitleNow("Another hook ü").id), "beta", "by name");
  p.refuses(["idea", "Lost é", "--why", "Why and what", "--track", "nowhere"], /nowhere/);
  assert.equal(p.byTitleNow("Lost é"), undefined);
});

test("a part takes the track it is filed in, never its main story's", T, (t) => {
  const p = project(t, { items: [main(2, { track: "alpha" })] });
  p.ok("idea", "A part é", "--why", "Why and what", "--main", "2");
  assert.equal(p.homeOf(p.byTitleNow("A part é").id), null, "idea --main");
  p.ok("add", "Another part ü", "--parent", "2", "--track", "beta");
  assert.equal(p.homeOf(p.byTitleNow("Another part ü").id), "beta", "add --parent with --track");
});

test("an agent's call that matches the map goes to that track; an agent cannot choose a track with --track", T, (t) => {
  const p = project(t);
  p.as("test-writer", "idea", "Edge in scripts/hooks/y.js é", "--why", "Why and what", "--from", "1");
  assert.equal(p.homeOf(p.byTitleNow("Edge in scripts/hooks/y.js é").id), "alpha");
  p.as("test-writer", "idea", "Chosen by an agent ü", "--why", "Why and what", "--from", "1", "--track", "beta");
  const filed = p.byTitleNow("Chosen by an agent ü");
  assert.equal(filed, undefined, "refused: nothing is filed");
});

test("a map entry for a retired track is ignored: no match, and `doctor` names it once", T, (t) => {
  const p = project(t, { tracks: [track("alpha"), track("gone", [], { retiredAt: "2026-12-01T00:00:00.000Z" })], map: { ...MAP, gone: { words: ["zebra"] } } });
  p.ok("idea", "A zebra é", "--why", "Why and what");
  assert.equal(p.homeOf(p.byTitleNow("A zebra é").id), null);
  p.as("test-writer", "idea", "A zebra ü", "--why", "Why and what", "--from", "1");
  assert.equal(p.homeOf(p.byTitleNow("A zebra ü").id), null, "never placed in the retired track");
  const doctor = spawnSync(process.execPath, [require("../helpers/simplify").CLI, "doctor"], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 120000, env: { ...process.env, ...p.env } });
  const named = `${doctor.stdout}${doctor.stderr}`.split("\n").filter((line) => /tracks\.gone/.test(line));
  assert.equal(named.length, 1, `doctor names the stale map entry once: ${doctor.stdout}${doctor.stderr}`);
});

test("a full track refuses a filing into it and nothing is written", T, (t) => {
  const filler = Array.from({ length: 60 }, (_, i) => story(i + 2, { track: "alpha" }));
  const p = project(t, { items: filler, map: null });
  p.refuses(["idea", "One more é", "--why", "Why and what", "--track", "alpha"], /60/);
  assert.equal(p.byTitleNow("One more é"), undefined);
});

test("an unreadable plan.json beside an older list refuses the filing whole", T, (t) => {
  const p = simplify(t), planFile = path.join(p.state, "plan.json");
  p.seed([story(1)]);
  fs.writeFileSync(planFile, "{ not json");
  p.refuses(["idea", "Half placed é", "--why", "Why and what"], /plan\.json/);
  assert.equal(p.as("test-writer", "idea", "Half placed ü", "--why", "Why and what", "--from", "1").status, 1);
  assert.equal(p.list().items.length, 1, "no story was filed");
  assert.equal(fs.readFileSync(planFile, "utf8"), "{ not json", "the broken file is never rewritten");
});
