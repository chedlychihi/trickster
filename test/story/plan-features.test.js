// docs/specs/story-list-line.md (#1191; before it plan-three-features.md part A, #1093), journey plan-features, without main stories
// (#1192): status shows no parts table; a story comes above the line with a why, by the main conversation only; a sweep's old batch entry is dropped. The story CLI and the real agents-status hook in a throwaway project.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { spawnSync } = require("node:child_process");
const { world, dated, shownPlan } = require("../helpers/plan-world");
const { CLI } = require("../helpers/story-mgmt");
const { openStore } = require("../../scripts/story/store");


test("a hand-written parent holds no story open: its own merged PR makes it Done", { timeout: 180000 }, (t) => {
  const p = world(t);
  p.ok("set", "4", "--parent", "3");
  p.ok("set", "3", "--branch", "feature/own");
  p.ok("line", "after", "4");
  openStore(p.main).record({ story: "3", kind: "merged", by: "watcher", via: "tool", data: { pr: 10, branch: "feature/own" } });
  assert.equal(p.item(3).stage, "done");
});

test("an old main-* fact is still replayed: a retired main story stays ended", { timeout: 180000 }, (t) => {
  const p = world(t);
  const store = openStore(p.main);
  const done = store.record({ story: "3", kind: "main-retired", by: "you", data: {} });
  assert.equal(done.error, undefined);
  assert.equal(p.item(3).resolution?.kind, "wont-do");
});

test("an agent cannot add work to the plan through the Inbox, and an Inbox find under a feature cannot start", { timeout: 180000 }, (t) => {
  const p = world(t);
  p.ok("line", "after", "7"); // #1 and its parts
  p.ok("idea", "Loose find é", "--why", "Why and what", "--from", "5");
  p.ok("idea", "Child find é", "--why", "Why and what", "--main", "1");
  const id = (title) => openStore(p.main).read().items.find((one) => one.title === title).id;
  const env = { ...process.env, ...p.env, TRICKSTER_AGENT: "builder" };
  for (const find of [id("Loose find é"), id("Child find é")]) {
    const done = spawnSync(process.execPath, [CLI, "story", "triage", String(find), "accept", "--main", "1", "--why", "sneak"], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 120000, env });
    assert.equal(done.status, 1, done.stdout + done.stderr);
    assert.match(done.stderr, /only the main conversation/);
    assert.equal(p.item(find).inbox, true);
    assert.equal(p.start(find).status, 2);
  }
  assert.deepEqual(p.list().items.filter((one) => one.joined), [], "nothing came above the line");
});

test("a part moved under a story above the line needs a why and is kept with it; a find is no join", { timeout: 180000 }, (t) => {
  const p = world(t);
  p.ok("line", "after", "7"); // #1 and its parts
  p.refused(["set", "8", "--parent", "1"], /--why/);
  p.ok("set", "8", "--parent", "1", "--why", "review found it é");
  p.ok("idea", "A low find é", "--why", "Why and what", "--from", "5");
  const find = openStore(p.main).read().items.find((one) => one.title === "A low find é").id;
  const joined = () => p.list().items.filter((one) => one.joined).map((one) => [one.id, one.joined.why]);
  assert.deepEqual(joined(), [[8, "review found it é"]]);
  p.ok("triage", String(find), "accept", "--main", "1", "--why", "it breaks the feature é");
  const join = p.item(find).joined;
  assert.equal(join?.why, "it breaks the feature é");
  dated(join);
});

test("a sweep apply batch entry is dropped with the line's command and moves nothing", { timeout: 180000 }, (t) => {
  const p = world(t);
  p.ok("line", "after", "2");
  const before = [p.ordered(), p.list().line];
  const file = require("node:path").join(p.dir, "sweep é.json");
  fs.writeFileSync(file, JSON.stringify({ items: [{ kind: "batch", ids: [3] }] }));
  assert.match(p.ok("sweep", "apply", file), /Dropped batch: gone.*story line after/);
  assert.deepEqual([p.ordered(), p.list().line], before);
});

