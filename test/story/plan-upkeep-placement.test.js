// #1005 part A (docs/specs/plan-upkeep.md, Spec values 1-3, Test plan): `story idea` and `story add` place the story in
// the track in the same store change that files it: the parent's, `--track <id|name>`, the config map
// (`tracks.<id>.paths` globs of files the text names, `.words` whole words of the title), else `General` for an agent's call
// or a refusal that prints the track list for the main conversation. The real CLI in a temp project (spaces, non-ASCII
// letters). Checks the effects (plan.json, stories.json), never the wording beyond the names the spec gives.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { simplify, story, main } = require("../helpers/simplify");

const T = { timeout: 240000 };
const track = (id, stories = [], extra = {}) => ({ id, name: id, direction: `Why ${id}`, stories, retiredAt: null, ...extra });
const MAP = { alpha: { paths: ["scripts/hooks/**"], words: ["hook"] }, beta: { paths: ["docs/**/*.md"], words: ["dashboard"] } };

/** A project with story #1 (the seed), the given extra items, the tracks in plan.json and the map in the config */
function project(t, { tracks = [track("alpha"), track("beta")], map = MAP, items = [] } = {}) {
  const p = simplify(t, map ? { tracks: map } : {});
  p.seed([p.list().items[0], ...items]);
  p.planFile = path.join(p.state, "plan.json");
  p.writePlan = (list) => fs.writeFileSync(p.planFile, JSON.stringify({ version: 1, tracks: list, needs: [] }, null, 2));
  p.writePlan(tracks);
  p.plan = () => JSON.parse(fs.readFileSync(p.planFile, "utf8"));
  /** the id of the active track that holds the story, or null */
  p.homeOf = (id) => p.plan().tracks.find((one) => !one.retiredAt && one.stories.includes(Number(id)))?.id ?? null;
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
  p.refuses(["add", "Rewrite the dashboarding ü"], /alpha/, /beta/); // not a whole word: no match, the refusal prints the track list
});

test("main conversation with no match and no --track is refused with the track list, and nothing is written", T, (t) => {
  const p = project(t);
  const planBefore = fs.readFileSync(p.planFile, "utf8");
  const said = p.refuses(["idea", "Something unrelated é", "--why", "Why and what"], /alpha/, /beta/);
  assert.match(said, /--track/, "it names the way out");
  assert.equal(p.byTitleNow("Something unrelated é"), undefined);
  assert.equal(fs.readFileSync(p.planFile, "utf8"), planBefore);
});

test("two matching tracks: the first in track order wins and the output names both", T, (t) => {
  const p = project(t);
  const done = p.run("idea", "The dashboard hook é", "--why", "Why and what");
  assert.equal(done.status, 0, p.said(done));
  assert.equal(p.homeOf(p.byTitleNow("The dashboard hook é").id), "alpha");
  assert.match(p.said(done), /alpha/);
  assert.match(p.said(done), /beta/);
  p.writePlan([track("beta", p.plan().tracks[1].stories), track("alpha", p.plan().tracks[0].stories)]);
  p.ok("idea", "The dashboard hook ü", "--why", "Why and what");
  assert.equal(p.homeOf(p.byTitleNow("The dashboard hook ü").id), "beta", "the track order decides, not the names");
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

test("a part goes to its parent's track, before --track and the map", T, (t) => {
  const p = project(t, { tracks: [track("alpha", [2]), track("beta")], items: [main(2)], map: null });
  p.ok("idea", "A dashboard part é", "--why", "Why and what", "--main", "2");
  assert.equal(p.homeOf(p.byTitleNow("A dashboard part é").id), "alpha", "idea --main");
  p.ok("add", "Another dashboard part ü", "--parent", "2", "--track", "beta");
  assert.equal(p.homeOf(p.byTitleNow("Another dashboard part ü").id), "alpha", "add --parent, the parent first");
});

test("an agent's call with no match files into General, made when missing, and the story exists", T, (t) => {
  const p = project(t, { map: null });
  const done = p.as("test-writer", "idea", "A finding nobody placed é", "--why", "Why and what", "--from", "1");
  assert.equal(done.status, 0, p.said(done));
  const filed = p.byTitleNow("A finding nobody placed é");
  assert.ok(filed);
  assert.equal(p.homeOf(filed.id), "general");
  assert.equal(p.plan().tracks.filter((one) => one.id === "general").length, 1);
  const again = p.as("test-writer", "idea", "A second finding é", "--why", "Why and what", "--from", "1");
  assert.equal(again.status, 0, p.said(again));
  assert.equal(p.plan().tracks.filter((one) => one.id === "general").length, 1, "General is reused");
  assert.deepEqual(p.plan().tracks.find((one) => one.id === "general").stories, [filed.id, p.byTitleNow("A second finding é").id]);
});

test("an agent's call that matches the map goes to that track; an agent cannot choose a track with --track", T, (t) => {
  const p = project(t);
  p.as("test-writer", "idea", "Edge in scripts/hooks/y.js é", "--why", "Why and what", "--from", "1");
  assert.equal(p.homeOf(p.byTitleNow("Edge in scripts/hooks/y.js é").id), "alpha");
  p.as("test-writer", "idea", "Chosen by an agent ü", "--why", "Why and what", "--from", "1", "--track", "beta");
  const filed = p.byTitleNow("Chosen by an agent ü");
  assert.notEqual(filed ? p.homeOf(filed.id) : null, "beta", "refused, or filed into General, never into the named track");
});

test("a map entry for a retired track is ignored: no match, and `doctor` names it once", T, (t) => {
  const p = project(t, { tracks: [track("alpha"), track("gone", [], { retiredAt: "2026-12-01T00:00:00.000Z" })], map: { ...MAP, gone: { words: ["zebra"] } } });
  p.refuses(["idea", "A zebra é", "--why", "Why and what"], /alpha/);
  p.as("test-writer", "idea", "A zebra ü", "--why", "Why and what", "--from", "1");
  assert.equal(p.homeOf(p.byTitleNow("A zebra ü").id), "general", "never placed in the retired track");
  const doctor = spawnSync(process.execPath, [require("../helpers/simplify").CLI, "doctor"], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 120000, env: { ...process.env, ...p.env } });
  const named = `${doctor.stdout}${doctor.stderr}`.split("\n").filter((line) => /tracks\.gone/.test(line));
  assert.equal(named.length, 1, `doctor names the stale map entry once: ${doctor.stdout}${doctor.stderr}`);
});

test("a full track refuses a placement into it and nothing is written; an unreadable plan.json refuses the filing whole", T, (t) => {
  const filler = Array.from({ length: 60 }, (_, i) => story(i + 2));
  const p = project(t, { tracks: [track("alpha", filler.map((one) => one.id)), track("beta")], items: filler, map: null });
  p.refuses(["idea", "One more é", "--why", "Why and what", "--track", "alpha"]);
  assert.equal(p.byTitleNow("One more é"), undefined);
  fs.writeFileSync(p.planFile, "{ not json");
  p.refuses(["idea", "Half placed é", "--why", "Why and what", "--track", "beta"]);
  assert.equal(p.as("test-writer", "idea", "Half placed ü", "--why", "Why and what", "--from", "1").status, 1);
  assert.equal(p.byTitleNow("Half placed é"), undefined, "no story without its track");
  assert.equal(p.byTitleNow("Half placed ü"), undefined);
  assert.equal(fs.readFileSync(p.planFile, "utf8"), "{ not json", "the broken file is never rewritten");
});
