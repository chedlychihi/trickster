// #313 part 5 rules (docs/specs/self-maintaining-stories.md Flow 3, Settings; parts file item 5): the REPAIRS step that
// removes stories.caps.openPerMain, and the dashboard's two readers counting stories in flight, not planned ones.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { ROOT } = require("./helpers/project");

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

/** The dashboard's state: the list, the caps and the clock */
const stateOf = (items) => ({ list: { items }, config: { stories: { caps: { inFlightPerMain: 2, inFlight: 4, mains: 7 }, staleDays: 14 }, dashboard: {} }, now: Date.parse(AT) });

test("dashboard: the triage menu counts a main's in-flight stories and never marks a main with only planned stories full", () => {
  const { mainOptions } = lib("dashboard", "inbox.js");
  const html = mainOptions(stateOf([main(1), main(2), story(3, { parent: 1, stage: "building" }), story(4, { parent: 1, stage: "checks" }),
    ...[5, 6, 7, 8].map((id) => story(id, { parent: 2 }))]));
  const [one, two] = ["1", "2"].map((id) => html.split("</option>").find((option) => option.includes(`value="${id}"`)));
  assert.match(one, /2\/2 in flight/);
  assert.match(two, /0\/2 in flight/);
  assert.doesNotMatch(html, /disabled|full|undefined/, "planned stories are uncapped: no option is disabled");
});

test("dashboard: a lane's cap count shows in-flight stories out of inFlightPerMain, amber only when it is reached", () => {
  const { lanesBlock } = lib("dashboard", "lanes.js");
  const items = [main(1), main(2), story(3, { parent: 1, stage: "tests" }), story(4, { parent: 1, stage: "building" }), ...[5, 6, 7].map((id) => story(id, { parent: 2 }))];
  const state = stateOf(items);
  const html = String(lanesBlock(state, {}, [{ id: "todo", label: "To do" }, { id: "building", label: "Build" }], items.filter((one) => one.level !== "main"), (one) => one.stage, () => "", () => true));
  const laneOf = (id) => html.split("<section").find((chunk) => chunk.includes(`data-lane="${id}"`)) || "";
  // #406 part 5: the cap count is a ui chip, its tone amber only when the cap is reached
  const capOf = (id, count) => new RegExp(`<[a-z][^>]*\\bdata-ui="chip"[^>]*>[^<]*${count} in flight`).exec(laneOf(id))?.[0] || "";
  assert.match(capOf(1, "2/2"), /data-tone="amber"/);
  assert.ok(capOf(2, "0/2") && !/data-tone="amber"/.test(capOf(2, "0/2")), "a chip, not amber");
});
