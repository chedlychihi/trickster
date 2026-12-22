// #313 part 5 rules (docs/specs/self-maintaining-stories.md Flow 3, Settings; parts file item 5): the REPAIRS step that
// removes stories.caps.openPerMain, and the dashboard's reader counting stories in flight, not planned ones.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { ROOT } = require("../helpers/project");

const lib = (...parts) => require(path.join(ROOT, "scripts", ...parts));
const LINE = "stories.caps.openPerMain removed: caps now count in-flight stories (stories.caps.inFlightPerMain)";
const AT = "2026-11-20T10:00:00.000Z";
const story = (id, fields = {}) => ({ id, title: `Story ${id}`, stage: "todo", level: "story", doneWhen: ["x"], steps: [], log: [], touchedAt: AT, updatedAt: AT, addedAt: AT, stageLog: [], ...fields });
const main = (id) => story(id, { level: "main", mainState: "active", title: `Main ${id}` });
const repair = (raw) => lib("lib", "migrations.js").REPAIRS.reduce((next, step) => (step.config ? step.config(next) : next), structuredClone(raw));
const notices = (raw) => lib("lib", "migrations.js").REPAIRS.map((step) => step.notice?.(raw)).filter(Boolean);

test("REPAIRS: stories.caps.openPerMain is removed with one printed line; the other caps stay", () => {
  const raw = { version: 1, trickster: "0.1.4", stories: { caps: { mains: 3, openPerMain: 20 }, staleDays: 9 } };
  assert.ok(notices(raw).includes(LINE), notices(raw).join(" | "));
  assert.deepEqual(repair(raw).stories, { caps: { mains: 3 }, staleDays: 9 });
});

test("REPAIRS: a second run changes nothing and prints nothing; a config without the key prints nothing", () => {
  const raw = { version: 1, trickster: "0.1.4", stories: { caps: { mains: 3, openPerMain: 20 } } };
  const once = repair(raw);
  assert.deepEqual(repair(once), once);
  assert.ok(!notices(once).includes(LINE));
  assert.ok(!notices({ version: 1, trickster: "0.1.4" }).includes(LINE));
});

test("REPAIRS: a config whose only cap was openPerMain loses the empty caps object, never a neighbour key", () => {
  const raw = { version: 1, trickster: "0.1.4", stories: { caps: { openPerMain: 20 }, doneWhenMax: 4 } };
  const fixed = repair(raw).stories;
  assert.equal(fixed.doneWhenMax, 4);
  assert.equal(fixed.caps?.openPerMain, undefined);
});
