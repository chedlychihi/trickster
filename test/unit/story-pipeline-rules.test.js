// The story's life (scripts/dashboard/story-life.js): `approved` is the latest approval that is neither carried nor forced.
// The pipeline and holder rules that were tested here went with the pipeline itself (docs/specs/story-window-checks.md, part A).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { lifeOf } = require("../../scripts/dashboard/story-life");

const at = (minute) => new Date(Date.UTC(2026, 0, 1, 10, minute)).toISOString();

test("the life of a story counts its latest approval, never a carried or a forced one", { timeout: 60000 }, (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "story life é "));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });
  const approved = (minute, extra = {}) => ({ story: "a-1", kind: "approved", ts: at(minute), by: "hook", via: "hook", data: {}, ...extra });
  const facts = [approved(1), approved(3), approved(6, { by: "merge", via: "tool", data: { carried: true } }), approved(8, { by: "owner", via: "forced" })];
  const life = lifeOf({ store: { clone: () => "a", dir }, facts, now: Date.parse(at(30)) }, { id: 1, addedAt: at(0) });
  assert.equal(life.approved, at(3));
});

test("a job card's title names its parts by letter or by number", { timeout: 60000 }, () => {
  const { cardParts } = require("../../scripts/story/print");
  assert.deepEqual(cardParts("# Job card: parts B and D"), ["B", "D"]);
  assert.deepEqual(cardParts("# Job card: part 2\n## Problem"), ["2"]);
});
