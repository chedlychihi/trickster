// #732 (docs/specs/hidden-stories-reachable.md, Contract 5): the REPAIRS step that frees the stories an open batch hid.
// Every item loses `hidden`; an open idea that had it gets no expiry and the expiry sweep never declines it by age, not
// even after Batch done; every other field and item is kept; a second run changes no byte; the notice counts the freed
// open ideas. Effects on stories.json and the facts log are checked (the count: a number only). Story CLI in a temp
// project (spaces, non-ASCII letters, helpers/simplify.js).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { simplify } = require("../helpers/simplify");
const { REPAIRS } = require("../../scripts/lib/migrations");

const T = { timeout: 120000 };
const AT = "2026-11-20T10:00:00.000Z"; // 16 days before today: older than the 14 days an untouched idea may live
const story = (id, fields = {}) => ({ id, title: `Story ${id} é`, details: "", kind: "feature", level: "story", needs: null, agent: null, link: null, steps: [], nextStep: 1,
  order: id, by: "you", addedAt: AT, updatedAt: AT, touchedAt: AT, doneAt: null, doneWhen: ["it works"], log: [], ...fields });
const idea = (id, fields = {}) => story(id, { inbox: true, hidden: true, doneWhen: [], ...fields });
const OLD = [
  story(2, { title: "Batch story ü" }),
  idea(3, { title: "Hidden idea ü", details: "kept text é", size: "S", from: 2 }),
  idea(4, { title: "Hidden probe é", probe: true, from: 2 }),
  story(5, { title: "Shipped é", hidden: true, doneAt: AT, closedBy: { by: "merge", pr: 12 } }),
  story(6, { title: "Plain idea ü", inbox: true, doneWhen: [], expiresAt: "2099-01-01T00:00:00.000Z" }),
];
const without = (item, ...keys) => Object.fromEntries(Object.entries(item).filter(([key]) => !keys.includes(key)));

/** story #1 (the seed) and OLD, an open batch "night" on #2; p.repair() runs every REPAIRS state step and returns their notices */
function fixture(t) {
  const p = simplify(t);
  p.seed([p.list().items[0], ...OLD], { batch: { name: "night", goal: null, ids: [2], at: AT } });
  p.raw = () => fs.readFileSync(p.listFile, "utf8");
  p.repair = () => REPAIRS.filter((step) => typeof step.state === "function").map((step) => step.state(p.state)).filter(Boolean).join("\n");
  p.sweep = () => { fs.rmSync(path.join(p.state, "findings-expiry.json"), { force: true }); return p.ok("sweep"); }; // the hourly marker is the only clock
  return p;
}

test("migration: no item keeps `hidden`; every other field, every item and the batch are kept", T, (t) => {
  const p = fixture(t);
  const before = p.list();
  p.repair();
  const after = p.list();
  assert.deepEqual(after.items.filter((one) => Object.hasOwn(one, "hidden")).map((one) => one.id), [], "the flag is gone, the done story's too");
  assert.deepEqual(after.items.map((one) => one.id), before.items.map((one) => one.id), "nothing removed or added");
  for (const old of before.items) assert.deepEqual(without(after.items.find((one) => one.id === old.id), "expiresAt"), without(old, "hidden", "expiresAt"), `#${old.id} keeps its fields`);
  assert.deepEqual(after.batch, before.batch);
  for (const id of [3, 4]) assert.equal(after.items.find((one) => one.id === id).expiresAt ?? null, null, `#${id}: a freed idea or probe has no expiry`);
  assert.equal(after.items.find((one) => one.id === 6).expiresAt, "2099-01-01T00:00:00.000Z", "a plain idea keeps its own");
  assert.equal(after.version, before.version);
});

test("migration: the sweep leaves a freed idea in the Inbox, before and after the planned story is done", T, (t) => {
  const p = fixture(t);
  p.repair();
  p.sweep();
  assert.deepEqual([3, 4].map((id) => p.item(id).stage), ["inbox", "inbox"], "16 days untouched, still there");
  p.ok("end", "2", "answered", "--why", "built é");
  p.sweep();
  assert.deepEqual([3, 4].map((id) => p.item(id).stage), ["inbox", "inbox"], "finishing the plan starts no expiry for them");
  assert.equal(p.list().items.find((one) => one.id === 3).expiresAt ?? null, null);
  assert.deepEqual(p.facts().filter((fact) => fact.kind === "triaged" && fact.data?.exit === "decline"), [], "nothing declined");
});

test("migration: a freed idea shows in `story list` and can be triaged", T, (t) => {
  const p = fixture(t);
  p.repair();
  assert.match(p.ok("list"), /Inbox \(3\)[^]*Hidden idea/);
  p.ok("triage", "3", "decline", "--reason", "not now é");
  assert.notEqual(p.item(3).stage, "inbox");
});

test("migration: the notice counts the freed open ideas; a second run changes no byte and prints nothing", T, (t) => {
  const p = fixture(t);
  assert.match(p.repair(), /\b2\b/, "two open ideas freed (the done story is not counted)");
  const once = p.raw();
  assert.equal(p.repair().match(/\b2\b/), null, "nothing to free the second time");
  assert.equal(p.raw(), once);
});
