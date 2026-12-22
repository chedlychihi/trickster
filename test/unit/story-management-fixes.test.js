// Story management PR 3 must-fixes (docs/specs/story-management.md, "PR split" 3): each a regression test on the
// function it fixes. (a) migrateList keeps a step's own `details` when the step moves out (to the log, #217); (c) processWarnings
// matches only the watcher's own override entry, never any text that quotes the word.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { ROOT } = require("../helpers/project");

const lib = (name) => require(path.join(ROOT, "scripts", "story", `${name}.js`));
const NOW = Date.parse("2026-11-26T10:00:00.000Z");
const at = "2026-11-20T10:00:00.000Z";
const step = (id, text, extra = {}) => ({ id, text, done: false, at, stage: "building", ...extra });
const old = (steps, stage = "building") => ({ version: 1, next: 2, foreign: [], items: [{ id: 1, title: "Cart", details: "", kind: "feature", stage, needs: null, agent: null, link: null, steps, nextStep: steps.length + 1, order: 1, addedAt: at, updatedAt: at }] });

test("migration keeps a moved step's own details in the log text; an idea-like step too, no Inbox item (#217)", () => {
  const { migrateList } = lib("migrate-steps");
  const { list } = migrateList(old([
    step(1, "Decided: use sqlite", { details: "because the file must travel" }),
    step(2, "builder: DONE, 3 files", { details: "see handoff-7" }),
    step(3, "later: rename it", { details: "the owner said blue" }),
  ]));
  const log = list.items[0].log.map((entry) => entry.text).join("\n");
  assert.match(log, /because the file must travel/, "a decision's details");
  assert.match(log, /see handoff-7/, "a report's details");
  assert.match(log, /rename it[\s\S]*the owner said blue/, "an idea-like step and its details");
  assert.equal(list.items.length, 1, "no Inbox item");
});

test("migration keeps the details of a Done story's left-over step in its log, no Inbox item (#217)", () => {
  const { migrateList } = lib("migrate-steps");
  const { list } = migrateList(old([step(1, "Left over idea", { details: "needs the export first" })], "done"));
  assert.match(list.items[0].log.map((entry) => entry.text).join("\n"), /Left over idea[\s\S]*needs the export first/);
  assert.equal(list.items.length, 1, "no Inbox item");
});

test("processWarnings: only the watcher's own override entry warns; a step or log text quoting the word does not", () => {
  const { processWarnings } = lib("orchestrate");
  const ago = (h) => new Date(NOW - h * 3600000).toISOString();
  const story = (extra) => ({ id: 1, title: "Cart", log: [], steps: [], ...extra });
  const quoted = story({
    steps: [{ id: 1, text: "Check why the merge overrode the stage", done: false, at: ago(1) }],
    log: [
      { at: ago(1), by: "claude", kind: "note", text: "the old merge overrode my stage, look into it" },
      { at: ago(1), by: "builder", kind: "report", text: "DONE: the fix overrode nothing" },
      { at: ago(1), by: "claude", kind: "decision", text: "auto: merged: overrode Building (quoted by hand)" },
    ],
  });
  assert.deepEqual(processWarnings({ stories: [quoted], now: NOW }), []);
  const real = story({ log: [{ at: ago(1), by: "trickster", kind: "report", text: "auto: merged: overrode Building" }] });
  assert.deepEqual(processWarnings({ stories: [real], now: NOW }), ["#1: merged: overrode Building"]);
});
