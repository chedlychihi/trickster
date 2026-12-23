// docs/specs/story-three-things.md, "Test plan", Rules (#1192): the conversion is stable, Done is told by the files, and
// which steps are lines of a checklist.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { story } = require("../helpers/old-list");

test("rules: convert twice gives the same, a merged fact of only specs is no work, and only an open task step is a line", { timeout: 60000 }, () => {
  const { convert } = require("../../scripts/story/three-things-migration");
  const list = { version: 4, next: 5, foreign: [], tracks: [], needs: [], items: [
    story(1, "Built main", { level: "main", done: 4 }), story(2, "Open part", { parent: 1 }),
    story(3, "Open main", { level: "main" }), story(4, "Plain part", { parent: 3 })] };
  const once = convert(structuredClone(list));
  assert.equal(once.items.find((one) => one.id === 2).parent ?? null, null, "the open part stands alone");
  assert.deepEqual(convert(structuredClone(once)), once);

  const { isWork } = require("../../scripts/story/facts");
  assert.equal(typeof isWork, "function", "facts.js has isWork");
  const merged = (files) => ({ kind: "merged", story: "1", data: { pr: 1, ...(files ? { files } : {}) } });
  assert.deepEqual([isWork(merged("specs")), isWork(merged("work")), isWork(merged())], [false, true, true], "no files known counts as work");

  const { isLine } = require("../../scripts/story/steps");
  assert.equal(typeof isLine, "function", "steps.js has isLine");
  const step = (more) => ({ id: 1, type: "task", text: "Build it", done: false, ...more });
  assert.equal(isLine(step()), true);
  assert.equal(isLine(step({ from: 7, text: "from #7: a wish" })), true, "a taken-in wish is a line");
  for (const [name, one] of [["a question", step({ type: "question", text: "Which?" })], ["a round cap", step({ type: "question", text: "Round cap: #1" })],
    ["a ticked step", step({ done: true })], ["an ended step", step({ resolution: { kind: "wont-do" } })]]) assert.equal(isLine(one), false, name);
});

test("rules: a story merged before the update without an end is ended done, so no drift line stays; a reopened one stays open", { timeout: 60000 }, () => {
  const { convert } = require("../../scripts/story/three-things-migration");
  const { storyDrift } = require("../../scripts/story/drift");
  const at = "2026-12-01T10:00:00.000Z", work = (pr) => [{ kind: "merged", ts: at, data: { pr, files: "work" } }];
  const list = { version: 4, next: 5, foreign: [], tracks: [], needs: [], items: [
    story(1, "Main with an agreed spec", { level: "main", link: { pr: 11, branch: "fix/a-1" } }), story(2, "Plain story", { link: { pr: 12 } }),
    story(3, "Reopened story", { link: { pr: 13 }, reopenedPr: 13 }), story(4, "Not merged")] };
  const made = convert(structuredClone(list), { merged: new Map([[1, work(11)], [2, work(12)], [3, work(13)]]), agreed: new Set([1]) });
  const end = (id) => made.items.find((one) => one.id === id).resolution;
  assert.deepEqual([1, 2, 3, 4].map((id) => end(id)?.kind ?? null), ["done", "done", null, null]);
  assert.deepEqual([end(1).pr, end(1).at], [11, at], "the end names its PR and the day of the merge");
  const prs = Object.fromEntries([11, 12, 13].map((pr) => [pr, { state: "MERGED" }]));
  assert.deepEqual(storyDrift({ list: { ...made, view: { prs } } }).filter((gap) => gap.gap === "merged-not-done"), []);
});

/** A temp state folder (spaces, non-ASCII letters) with a list of format 4 and its merged facts */
function stateDir(t, items, facts) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "three things é "));
  const dir = path.join(root, ".trickster");
  t.after(() => { try { fs.rmSync(root, { recursive: true, force: true, maxRetries: 5 }); } catch { /* the next run's temp */ } });
  fs.mkdirSync(dir);
  fs.writeFileSync(path.join(dir, "stories.json"), JSON.stringify({ version: 4, next: 9, foreign: [], tracks: [], needs: [], items }));
  fs.writeFileSync(path.join(dir, "facts.jsonl"), facts.map((fact) => `${JSON.stringify(fact)}\n`).join(""));
  return dir;
}
const merged = (id, pr) => ({ ts: "2026-12-01T10:00:00.000Z", story: String(id), kind: "merged", by: "watcher", data: { pr, files: "work" } });
const line = { id: 1, type: "task", text: "Still to do", done: false };

test("rules: a main with open lines stays open with them though its own PR merged, with or without a linked PR, and the counts agree", { timeout: 60000 }, (t) => {
  const { migrate } = require("../../scripts/story/three-things-migration");
  const dir = stateDir(t, [story(1, "No linked PR", { level: "main", steps: [line] }), story(2, "Linked PR", { level: "main", link: { pr: 12 }, steps: [line] })], [merged(1, 11), merged(2, 12)]);
  migrate(dir);
  for (const item of JSON.parse(fs.readFileSync(path.join(dir, "stories.json"), "utf8")).items) {
    assert.deepEqual([item.resolution ?? null, item.steps.map((step) => step.done)], [null, [false]], item.title);
    assert.equal(require("../../scripts/story/links").staleMerge(item, item.id === 1 ? 11 : 12), true, `${item.title}: the old merge closes it no more`);
  }
});

test("rules: the ship-blocker mark stays on an open story; every other tag, and a done story's mark, goes to the log", { timeout: 60000 }, () => {
  const { convert } = require("../../scripts/story/three-things-migration");
  const made = convert({ version: 4, next: 4, foreign: [], tracks: [], needs: [], items: [
    story(1, "Open blocker", { tag: "ship-blocker" }), story(2, "Open other", { tag: "ux" }), story(3, "Done blocker", { tag: "ship-blocker", done: 4 })] });
  assert.deepEqual(made.items.map((item) => item.tag ?? null), ["ship-blocker", null, null]);
  assert.match(JSON.stringify(made.items[2].log), /tag: ship-blocker/);
});

test("rules: a fact appended while the update marks a specs-only merge is not lost", { timeout: 60000 }, (t) => {
  const { keepSpecs } = require("../../scripts/story/three-things-state");
  const fact = { ...merged(1, 11), data: { pr: 11 } };
  const dir = stateDir(t, [], [fact]), file = path.join(dir, "facts.jsonl");
  const write = fs.writeFileSync.bind(fs);
  let appended = false;
  t.mock.method(fs, "writeFileSync", (target, ...rest) => {
    if (!appended && String(target).endsWith(".tmp")) { appended = true; fs.appendFileSync(file, `${JSON.stringify({ kind: "added", story: "2" })}\n`); }
    return write(target, ...rest);
  });
  keepSpecs(dir, new Set([JSON.stringify(fact)]));
  const facts = fs.readFileSync(file, "utf8").split("\n").filter(Boolean).map((one) => JSON.parse(one));
  assert.deepEqual(facts.map((one) => one.data?.files ?? one.kind), ["specs", "added"]);
});
