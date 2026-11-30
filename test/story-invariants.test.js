// The story invariants as pure rules (docs/specs/self-maintaining-stories.md Invariants; Test plan "Part 1, rules"):
// checkInvariants({ items, facts, prs }) → [{ invariant, story, cause, fix }], prs null when gh is absent. Each edge
// beside the break it borders.
const test = require("node:test");
const assert = require("node:assert/strict");

const AT = "2026-11-20T10:00:00.000Z";
const item = (id, fields = {}) => ({ id, title: `Story ${id}`, kind: "feature", stage: "todo", needs: null, agent: null, link: null, steps: [], log: [], stageLog: [], ...fields });
const fact = (story, kind, data = {}) => ({ ts: AT, story: String(story), kind, by: "trickster", data });
const steps = (count) => Array.from({ length: count }, (_, at) => ({ id: at + 1, text: `Step ${at + 1}`, done: false }));
// required in each test, so each fails on its own until the checker exists
const breaks = (input) => require("../scripts/story/check-invariants").checkInvariants({ facts: [], prs: [], worktrees: [], ...input }).map((one) => `${one.invariant}:${String(one.story).replace(/^#/, "")}`);

test("invariant 1: a part story whose link moved to the next open PR is clean; still on the merged part (link.part), it is clean too", { timeout: 10000 }, () => {
  const facts = [fact(1, "pr", { pr: 201 }), fact(1, "merged", { pr: 201, part: true }), fact(1, "pr", { pr: 202 })];
  const prs = [{ number: 201, state: "MERGED" }, { number: 202, state: "OPEN" }];
  assert.deepEqual(breaks({ items: [item(1, { stage: "building", parts: 2, link: { pr: 202, part: true } })], facts, prs }), []);
  assert.deepEqual(breaks({ items: [item(1, { stage: "building", parts: 2, link: { pr: 201, part: true } })], facts, prs }), [], "a merged part leaves the story open");
});

test("invariant 1: an open story whose merged PR is not a part (no link.part) breaks, by gh's state or by its merged fact", { timeout: 10000 }, () => {
  const prs = [{ number: 301, state: "MERGED" }];
  assert.deepEqual(breaks({ items: [item(1, { stage: "building", link: { pr: 301 } })], prs }), ["1:1"]);
  assert.deepEqual(breaks({ items: [item(1, { stage: "review", link: { pr: 301 } })], facts: [fact(1, "merged", { pr: 301 })] }), ["1:1"]);
});

test("invariant 2: a Done story resolved --no-pr is clean; Done with no merge record and no resolution breaks", () => {
  const noPr = item(1, { stage: "done", doneAt: AT, resolution: { kind: "done", reason: "docs only", by: "you", at: AT } });
  assert.deepEqual(breaks({ items: [noPr], facts: [fact(1, "resolved", { kind: "done", reason: "docs only" })] }), []);
  assert.deepEqual(breaks({ items: [item(1, { stage: "done", doneAt: AT })] }), ["2:1"]);
});

test("invariant 4: exactly 10 open steps is clean; the 11th breaks", () => {
  assert.deepEqual(breaks({ items: [item(1, { steps: steps(10) })] }), []);
  assert.deepEqual(breaks({ items: [item(1, { steps: steps(11) })] }), ["4:1"]);
});

test("invariant 8: without gh (prs null) a closed PR is not judged; with gh it breaks", () => {
  const items = [item(1, { stage: "checks", link: { pr: 108 } })];
  assert.deepEqual(breaks({ items, prs: null }), []);
  assert.deepEqual(breaks({ items, prs: [{ number: 108, state: "CLOSED" }] }), ["8:1"]);
});

test("invariant 3: a needs line on a story with an open PR is clean; left on a Done story it breaks", () => {
  const prs = [{ number: 203, state: "OPEN" }];
  assert.deepEqual(breaks({ items: [item(1, { stage: "building", needs: "Look at PR #203", link: { pr: 203 } })], prs }), []);
  const done = item(1, { stage: "done", needs: "Merge PR #203", resolution: { kind: "done", reason: "docs only" } });
  assert.deepEqual(breaks({ items: [done], prs }), ["3:1"]);
});

test("invariant 5: a 120-character step whose details say more is clean; one stored cut from its details breaks", () => {
  const whole = `${"a step text cut at the old limit é ".repeat(5)}and its end`;
  const own = { id: 1, text: whole.slice(0, 120), details: "a note of its own, not the text", done: false };
  assert.deepEqual(breaks({ items: [item(1, { steps: [own] })] }), []);
  assert.deepEqual(breaks({ items: [item(1, { steps: [{ ...own, details: whole }] })] }), ["5:1"]);
});

test("invariant 7: an Inbox item under a main with room in flight is clean; under a main at inFlightPerMain it breaks; planned stories never count", () => {
  const main = item(9, { level: "main" });
  const children = (count, stage) => Array.from({ length: count }, (_, at) => item(10 + at, { parent: 9, stage }));
  const queued = item(1, { stage: "inbox", parent: 9 });
  assert.deepEqual(breaks({ items: [main, ...children(1, "building"), queued] }), []);
  assert.deepEqual(breaks({ items: [main, ...children(2, "building"), queued] }), ["7:1"]);
  assert.deepEqual(breaks({ items: [main, ...children(5, "todo"), queued] }), [], "five planned stories fill nothing");
});

test("without gh the saved snapshot keeps the known invariant 8 breaks, so gh's next run does not call them new", (t) => {
  const fs = require("node:fs");
  const path = require("node:path");
  const os = require("node:os");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster check é ü "));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });
  const file = path.join(dir, "check-snapshot.json");
  fs.writeFileSync(file, JSON.stringify({ at: AT, breaks: ["8:4", "2:3"] }));
  const store = { root: dir, dir, factsFile: path.join(dir, "facts.jsonl"), read: () => ({ items: [item(1, { stage: "done" })] }), clone: () => null, config: {}, now: () => Date.parse(AT) };
  const { run } = require("../scripts/story/check-invariants");
  const result = run(store, { pulled: { prs: null, skipped: "gh did not run" } });
  assert.equal(result.skipped, "gh did not run");
  assert.deepEqual(JSON.parse(fs.readFileSync(file, "utf8")).breaks.sort(), ["2:1", "8:4"]);
});
