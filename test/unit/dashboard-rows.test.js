// The pure rules of the state as data (docs/specs/dashboard-base.md, Spec values 2 and 3; #911 part 1): scripts/dashboard/rows.js.
// Interface: diffRows(prev[], next[]) -> { upsert, gone } (content decides, key order does not); fromState(body) -> held { boot, seq, rows };
// apply(held, "hello"|"rows", data) -> { held, resync }; stateAge({ lastAt, goneSince, now }) -> "" | "as of HH:MM".
const test = require("node:test");
const assert = require("node:assert/strict");
const { lib } = require("../helpers/dashboard-live");

const rows = () => lib("dashboard", "rows.js");
const row = (id, extra = {}) => ({ id, title: `Story ${id}`, stage: "todo", updatedAt: "2026-12-13T10:00:00.000Z", ...extra });
const held = () => rows().fromState({ boot: "b1", seq: 4, stories: [row(1), row(2)] });

test("diffRows sends the changed and new rows and the ids that left; the same content in another key order is no change", { timeout: 120000 }, () => {
  const { diffRows } = rows();
  const prev = [row(1), row(2), row(3)];
  const next = [{ stage: "todo", title: "Story 1", id: 1, updatedAt: "2026-12-13T10:00:00.000Z" }, row(2, { stage: "merge" }), row(4)];
  assert.deepEqual(diffRows(prev, next), { upsert: [row(2, { stage: "merge" }), row(4)], gone: [3] });
  assert.deepEqual(diffRows(prev, prev), { upsert: [], gone: [] });
});

test("apply takes the next number and refuses a missed one, an old one and another start", { timeout: 120000 }, () => {
  const { apply } = rows();
  const out = apply(held(), "rows", { boot: "b1", seq: 5, upsert: [row(2, { stage: "merge" }), row(3)], gone: [1] });
  assert.equal(out.resync, false);
  assert.deepEqual([out.held.seq, Object.keys(out.held.rows)], [5, ["2", "3"]]);
  assert.equal(out.held.rows[2].stage, "merge");
  for (const message of [{ boot: "b1", seq: 6 }, { boot: "b1", seq: 4 }, { boot: "b2", seq: 5 }]) assert.equal(apply(held(), "rows", { upsert: [], gone: [], ...message }).resync, true, JSON.stringify(message));
});

test("apply of hello: the same start and number is fine, another start or number asks again", { timeout: 120000 }, () => {
  const { apply } = rows();
  assert.equal(apply(held(), "hello", { boot: "b1", seq: 4, version: "v" }).resync, false);
  assert.equal(apply(held(), "hello", { boot: "b2", seq: 0, version: "v" }).resync, true);
  assert.equal(apply(held(), "hello", { boot: "b1", seq: 7, version: "v" }).resync, true);
});

test("the state's age: nothing while live and for 15 s, then the time of the last message, gone when live again", { timeout: 120000 }, () => {
  const { stateAge } = rows();
  const lastAt = new Date(2026, 11, 13, 10, 42, 30).getTime();
  assert.equal(stateAge({ lastAt, goneSince: null, now: lastAt + 600000 }), "", "live: nothing");
  assert.equal(stateAge({ lastAt, goneSince: lastAt + 1000, now: lastAt + 16000 }), "", "gone for exactly 15 s: not yet");
  assert.equal(stateAge({ lastAt, goneSince: lastAt + 1000, now: lastAt + 16001 }), "as of 10:42");
  assert.equal(stateAge({ lastAt: lastAt + 60000, goneSince: null, now: lastAt + 99000 }), "", "back: it goes by itself");
});

test("a row holds only the listed fields, and a picture's file name, never its folder", { timeout: 120000 }, () => {
  const { rowOf } = rows();
  const pictures = [{ path: "C:\\Users\\someone\\shop\\.trickster\\pictures\\a.png", by: "you", at: "2026-12-13T10:00:00.000Z", label: "after" }, { path: "/home/someone/shop/.trickster/pictures/b.png" }];
  const out = rowOf(row(1, { pictures, link: { pr: 4, branch: "fix/x" }, log: [{ text: "x" }], session: "s", aNewField: "/home/someone/secret", needs: null }));
  assert.deepEqual(out, row(1, { pictures: [{ name: "a.png", by: "you", at: "2026-12-13T10:00:00.000Z", label: "after" }, { name: "b.png" }], link: { pr: 4, branch: "fix/x" } }));
});
