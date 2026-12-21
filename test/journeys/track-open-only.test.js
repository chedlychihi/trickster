// docs/specs/tracks-tidy.md Part A (#1161, of #1127): a track lists its open stories in the plan's order; done stories fold
// into a count (`Merged: N`, --json `mergedCount`). A temp project (spaces, non-ASCII letters) through the CLI, the PR tool a fake.
// Parts B (Plan panel) and C (Board To do) have their own journey cases.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { simplify, story, main } = require("../helpers/simplify");

const ago = (days) => new Date(Date.now() - days * 86400000).toISOString();
const track = (id, stories = []) => ({ id, name: id, direction: `Why ${id}`, stories, retiredAt: null });
const merged = (id, days, extra = {}) => story(id, { doneAt: ago(days), resolution: { kind: "done", merged: true, pr: 900 + id, by: "merge", at: ago(days) }, ...extra });
const shipped = (id, extra = {}) => story(id, { link: { pr: 100 + id, branch: `feature/s${id}` }, ...extra });

function project(t, items, tracks, batchIds) {
  const p = simplify(t);
  p.seed(items, batchIds ? { batch: { name: "Night é", goal: "Ship it", ids: batchIds, at: ago(0) } } : {});
  p.view({ prs: Object.fromEntries(items.filter((one) => one.link).map((one) => [one.link.pr, { state: "OPEN", branch: one.link.branch }])) });
  fs.writeFileSync(path.join(p.state, "plan.json"), JSON.stringify({ version: 1, tracks, needs: [] }, null, 2));
  p.status = (...args) => p.ok("status", "--no-file", ...args);
  p.json = (...args) => JSON.parse(p.ok("status", "--json", ...args));
  return p;
}
/** The `## Track 1` part up to the next heading */
const part = (text) => text.replace(/\r/g, "").split(/^(?=## )/m).find((one) => one.startsWith("## Track 1")) || assert.fail(`no Track 1 in:\n${text}`);
const rowIds = (text) => part(text).split("\n").filter((line) => /\(#\d+\).*\|/.test(line)).map((line) => /#\d+/.exec(line)[0]);

test("track rows are open stories only; a story merged today and one merged last week fold into Merged: 2", { timeout: 120000 }, (t) => {
  const p = project(t, [merged(10, 0), merged(11, 7), story(12), story(13)], [track("alpha", [10, 11, 12, 13])]);
  const text = p.status();
  assert.deepEqual(rowIds(text), ["#12", "#13"]);
  assert.match(part(text), /^Merged: 2$/m);
});

test("track rows follow the plan's batch order, unnamed open stories after in track order", { timeout: 120000 }, (t) => {
  const p = project(t, [merged(10, 0), story(11), story(12), story(13), story(14)], [track("alpha", [10, 11, 12, 13, 14])], [13, 12]);
  assert.deepEqual(rowIds(p.status()), ["#13", "#12", "#11", "#14"]);
});

test("a story in flight stands first although the plan names another first", { timeout: 120000 }, (t) => {
  const p = project(t, [shipped(12), story(13)], [track("alpha", [13, 12])], [13, 12]);
  assert.deepEqual(rowIds(p.status()), ["#12", "#13"]);
});

test("a track of merged stories only prints Nothing and the count, no rows", { timeout: 120000 }, (t) => {
  const p = project(t, [merged(1, 0), merged(2, 7)], [track("alpha", [1, 2])]);
  const text = p.status();
  assert.deepEqual(rowIds(text), []);
  assert.match(part(text), /^- Nothing\.$/m);
  assert.match(part(text), /^Merged: 2$/m);
});

test("a track of merged and unnamed open stories keeps the open ones in track order and counts right", { timeout: 120000 }, (t) => {
  const p = project(t, [merged(1, 0), story(3), story(2), merged(4, 5)], [track("alpha", [1, 3, 2, 4])]);
  const text = p.status();
  assert.deepEqual(rowIds(text), ["#3", "#2"]);
  assert.match(part(text), /^Merged: 2$/m);
});

test("a reopened story leaves the count and returns as a row", { timeout: 120000 }, (t) => {
  const p = project(t, [merged(1, 0), merged(2, 7), story(3)], [track("alpha", [1, 2, 3])]);
  assert.match(part(p.status()), /^Merged: 2$/m);
  p.patch(2, { doneAt: null, resolution: null });
  const text = p.status();
  assert.match(part(text), /^Merged: 1$/m);
  assert.ok(rowIds(text).includes("#2"), `#2 is a row again in:\n${text}`);
});

test("--json keeps merged as the 24-hour { id, title } list and adds mergedCount", { timeout: 120000 }, (t) => {
  const p = project(t, [merged(1, 0), merged(2, 7), story(3)], [track("alpha", [1, 2, 3])]);
  const [one] = p.json().tracks;
  assert.deepEqual(one.merged.map((row) => row.id), [1]);
  assert.deepEqual(Object.keys(one.merged[0]).sort(), ["id", "title"]);
  assert.equal(one.mergedCount, 2);
});

test("a merged part of an open main is not counted; a merged main counts once, its parts not", { timeout: 120000 }, (t) => {
  const items = [main(20), merged(21, 1, { parent: 20 }), story(22, { parent: 20 }), merged(30, 1, { level: "main", mainState: "done", title: "Main 30 ü" }), merged(31, 1, { parent: 30 }), merged(32, 2, { parent: 30 })];
  const p = project(t, items, [track("alpha", [20, 21, 30, 31, 32])]);
  const text = p.status();
  assert.deepEqual(rowIds(text), ["#20"]);
  assert.match(part(text), /\(#20\).*parts 1\/2 merged/);
  assert.equal(p.json().tracks[0].mergedCount, 1);
});

test("--since lists no merges as track rows, only the count; the loose Merged line keeps the untracked ones", { timeout: 120000 }, (t) => {
  const p = project(t, [merged(1, 2), story(2), merged(9, 2)], [track("alpha", [1, 2])]);
  const text = p.status("--since", ago(3));
  assert.deepEqual(rowIds(text), ["#2"]);
  assert.match(part(text), /^Merged: 1$/m);
  assert.match(text.replace(/\r/g, "").split(/^## /m)[0], /^Merged: .*#9/m);
});
