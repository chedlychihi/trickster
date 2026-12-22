// #1142 Part E (docs/specs/workflow-gaps-run-21-12-hook-caller-iden.md, Spec values 11 and 12): `story spec-ready <id>` and `story set <id>` on a
// main story print ONE table of the open stories related to it (a shared `## Touches` file, 3 shared words after the stop list in the
// titles, the same track), at most 5 rows, strongest first, each with a proposed action; none related: no table. Real CLI in a temp
// project (spaces and non-ASCII letters). All tests are red today (no finder exists); the cases the spec leaves open are in the report.
// Fixture: main story #1 (level main, spec on feature/x); each related story has its own branch and ready spec with its own Touches.
const test = require("node:test");
const assert = require("node:assert/strict");
const { inbox, story } = require("../helpers/inbox-work");
const { readySpec } = require("../helpers/spec-ready");

const SHARED = "scripts/story/call-log.js";
const touches = (file) => ({ Touches: `- \`${file}\`` });
const header = /^\|\s*story\s*\|.*why related.*\|.*proposed action.*\|\s*$/im;
const ACTION = /resolve duplicate|take in as part|leave/i;
const say = (run) => `${run.stdout}\n${run.stderr}`;
/** the table's data rows (lines that start with `|`, but not the header and the rule line) */
const rows = (text) => text.split("\n").filter((one) => /^\s*\|/.test(one) && !header.test(one) && !/^\s*\|[\s:|-]+\|\s*$/.test(one));

/** `others`: [{ id, title, file }] open stories with their own spec; the main (#1) touches SHARED; `track`: ids placed in one track with the main */
function world(t, others, { track = [], main = "Hook caller identity gaps é" } = {}) {
  const items = [story(1, { kind: "feature", level: "main", title: main, link: { branch: "feature/x" } }),
    ...others.map((one) => story(one.id, { kind: "feature", title: one.title, link: { branch: `feature/${one.id}-ready` } }))];
  const p = inbox(t, items);
  readySpec(p, 1, { branch: "feature/x", parts: touches(SHARED) });
  for (const one of others) readySpec(p, one.id, { parts: touches(one.file || `src/own-${one.id}.js`) });
  if (track.length) assert.equal(p.cli(["track", "add", "Gaps", "--direction", "one line", "1", ...track.map(String)]).status, 0);
  return p;
}
const FIVE = [{ id: 2, title: "File sharer é", file: SHARED }, { id: 3, title: "Hook caller identity refusals é" }, { id: 4, title: "Unrelated cleanup é" }];

test("E1: spec-ready on a main story prints one table: a shared Touches file first, then 3 shared words, then the same track, each with an action", { timeout: 180000 }, (t) => {
  const p = world(t, [...FIVE, { id: 5, title: "Dashboard colours é" }], { track: [4] });
  const done = p.cli(["spec-ready", "1"]);
  const text = say(done);
  assert.equal(text.split("\n").filter((one) => header.test(one)).length, 1, `one table: ${text}`);
  const table = rows(text);
  assert.equal(table.length, 3, text);
  assert.deepEqual(table.map((one) => /#(\d+)/.exec(one)?.[1]), ["2", "3", "4"], text);
  assert.match(table[0], /shared file/i);
  assert.match(table[1], /same words/i);
  assert.match(table[2], /same track/i);
  for (const one of table) assert.match(one, ACTION);
  assert.ok(!/#5\b/.test(table.join("\n")), "an unrelated story is no row");
});

test("E1: story set on a main story prints the same table", { timeout: 180000 }, (t) => {
  const p = world(t, FIVE, { track: [4] });
  const done = p.cli(["set", "1", "--details", "the spec draft changed é"]);
  assert.equal(done.status, 0, say(done));
  assert.equal(rows(say(done)).length, 3, say(done));
});

test("E1: at most 5 rows, the strongest first: seven related stories show the five that share a file", { timeout: 180000 }, (t) => {
  const more = [6, 7, 8, 9].map((id) => ({ id, title: `Sharer ${"é".repeat(1)} number${id}`, file: SHARED }));
  const p = world(t, [...FIVE, ...more], { track: [4] });
  const table = rows(say(p.cli(["spec-ready", "1"])));
  assert.equal(table.length, 5, table.join("\n"));
  const ids = table.map((one) => Number(/#(\d+)/.exec(one)[1])).sort((a, b) => a - b);
  assert.deepEqual(ids, [2, 6, 7, 8, 9]);
});

test("E1: no related story: no table. Only stop-list words, or only 2 shared words, relate nothing (GUARD: passes while no finder exists)", { timeout: 180000 }, (t) => {
  const p = world(t, [{ id: 2, title: "Workflow trickster story gaps with that é" }, { id: 3, title: "Hook caller dashboard é" }, { id: 4, title: "Dashboard colours é" }]);
  const text = say(p.cli(["spec-ready", "1"]));
  assert.ok(!header.test(text), text);
  assert.equal(rows(text).length, 0, text);
});
