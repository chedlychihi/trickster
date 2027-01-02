// A reopened story ships its second PR (spec reopened-story-ships, #1180), journey reopened-story-ship.
// Story #1 was reopened over its merged PR #1 (branch feature/old); the work branch checked out is feature/x.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { shipping, put, read } = require("../helpers/ship");
const { templateSet } = require("../helpers/project");

const templates = templateSet();
test.after(() => { try { templates.check(); } finally { templates.dispose(); } });

const at = () => new Date().toISOString();
const stageOf = (p) => require("../../scripts/story/store").openStore(p.wt).read().items[0].stage;
const merged = () => ({ number: 1, state: "MERGED", title: "Part A", body: "", headRefName: "feature/old", baseRefName: "main",
  url: "https://example.test/pr/1", isCrossRepository: false, mergedAt: at(), closedAt: at() });
const open = () => ({ number: 2, state: "OPEN", title: "Part B", body: "", headRefName: "feature/x", baseRefName: "main",
  url: "https://example.test/pr/2", isCrossRepository: false });

/** story #1 linked to merged PR #1, reopened unless `reopened` is false; a new commit on feature/x; `others`: more stories' fields */
function setup(t, { reopened = true, others = [], own = {} } = {}) {
  const p = shipping(t, { template: templates });
  const ok = (...args) => { const run = p.run(...args); assert.equal(run.status, 0, `${run.stdout}${run.stderr}`); return run; };
  p.story = (...args) => ok("story", args);
  p.watch = () => ok("story", ["watch", "--once"]);
  for (let n = 0; n <= others.length; n += 1) p.story("add", `Cart é ${n + 1}`);
  const file = path.join(p.state, "stories.json"), list = read(file);
  const fields = [{ link: { pr: 1, branch: "feature/old" }, ...(reopened ? { reopenedPr: 1, reopened: 1 } : {}), ...own }, ...others];
  list.items = list.items.map((item, n) => ({ ...item, ...fields[n] }));
  fs.writeFileSync(file, JSON.stringify(list));
  put(p.state, "view.json", JSON.stringify({ at: at(), prs: { 1: { state: "MERGED", branch: "feature/old" } }, branches: {} }));
  p.prs = (rows) => put(p.dir, "github.json", JSON.stringify(rows));
  p.prs([merged()]);
  p.item = () => read(file).items.find((item) => item.id === 1);
  p.created = () => p.calls().filter((args) => args[0] === "pr" && args[1] === "create").length;
  p.commit("A/input.txt", "part B");
  return p;
}

test("reopened-story-ship: ships a second PR without a draft, the link names it, its merge closes the story and the next ship is refused", { timeout: 120000 }, (t) => {
  const p = setup(t);
  p.story("set", "1", "--branch", "feature/x");
  const run = p.run("ship", p.args);
  assert.equal(run.status, 0, run.stderr);
  assert.equal(p.created(), 1);
  assert.ok(!read(p.file)[1].isDraft);
  assert.deepEqual([p.item().link.pr, p.item().link.branch], [2, "feature/x"]);
  p.prs(read(p.file).map((pr) => (pr.number === 2 ? { ...pr, state: "MERGED", mergedAt: at(), closedAt: at() } : pr)));
  p.watch();
  assert.equal(p.item().resolution?.pr, 2);
  p.commit("A/input.txt", "one more");
  const again = p.run("ship", p.args);
  assert.equal(again.status, 2, again.stdout);
  assert.match(again.stderr, /#1 is linked to PR #2: one story, one PR/);
  assert.equal(p.created(), 1);
});

test("reopened-story-ship: the second PR a stopped ship left open is updated, not created again, and the link names it", { timeout: 120000 }, (t) => {
  const p = setup(t);
  p.story("set", "1", "--branch", "feature/x");
  p.prs([merged(), open()]);
  const run = p.run("ship", p.args);
  assert.equal(run.status, 0, run.stderr);
  assert.equal(p.created(), 0);
  assert.equal(p.item().link.pr, 2);
});

test("reopened-story-ship: refuses another checked-out branch, naming the command that moves the story, and keeps its link", { timeout: 120000 }, (t) => {
  const p = setup(t);
  const run = p.run("ship", [...p.args, "--story", "1"]);
  assert.equal(run.status, 2, run.stdout);
  assert.match(run.stderr, /story set #?1 --branch feature\/x/);
  assert.deepEqual([p.item().link.pr, p.item().link.branch], [1, "feature/old"]);
  assert.equal(p.created(), 0);
});

test("reopened-story-ship: refuses a branch whose PR another story links, naming that story", { timeout: 120000 }, (t) => {
  const p = setup(t, { others: [{}, { link: { pr: 2, branch: "feature/other" } }] });
  p.story("set", "1", "--branch", "feature/x");
  p.prs([merged(), open()]);
  const run = p.run("ship", p.args);
  assert.notEqual(run.status, 0, run.stdout);
  assert.match(run.stderr, /#3\b/);
  assert.equal(p.item().link.pr, 1);
});

test("reopened-story-ship: a Done story is refused with the command for a new repair story", { timeout: 120000 }, (t) => {
  const p = setup(t, { reopened: false });
  const run = p.run("ship", [...p.args, "--story", "1"]);
  assert.equal(run.status, 2, run.stdout);
  assert.equal(stageOf(p), "done");
  // #1513: no step in a Done story, a new fix story
  assert.ok(run.stderr.includes('#1 is linked to PR #1: one story, one PR. #1 is Done. A red main\'s repair is always a new story, never this one reopened: trickster story add "Main is green again" --kind fix --repair, then build it on a new branch'), run.stderr);
  assert.doesNotMatch(run.stderr, /step of the same story/);
  assert.equal(p.created(), 0);
});

test("reopened-story-ship: a reopened story resolved again is refused", { timeout: 120000 }, (t) => {
  const p = setup(t, { own: { resolution: { kind: "done" } } });
  p.story("set", "1", "--branch", "feature/x");
  const run = p.run("ship", p.args);
  assert.equal(run.status, 2, run.stdout);
  assert.match(run.stderr, /#1 is linked to PR #1: one story, one PR/);
  assert.equal(p.created(), 0);
});

test("reopened-story-ship: refuses a branch another story links before it has a PR", { timeout: 120000 }, (t) => {
  const p = setup(t, { others: [{ link: { branch: "feature/x" } }] });
  const run = p.run("ship", [...p.args, "--story", "1"]);
  assert.equal(run.status, 2, run.stdout);
  assert.match(run.stderr, /#2\b/);
  assert.doesNotMatch(run.stderr, /story set/);
  assert.equal(p.created(), 0);
});

test("reopened-story-ship: a reopened link with no branch names the command, not branch null", { timeout: 120000 }, (t) => {
  const p = setup(t, { own: { link: { pr: 1, branch: null } } });
  const run = p.run("ship", [...p.args, "--story", "1"]);
  assert.equal(run.status, 2, run.stdout);
  assert.match(run.stderr, /story set 1 --branch feature\/x/);
  assert.doesNotMatch(run.stderr, /null/);
});

test("reopened-story-ship: a merged story that is held, not Done, keeps the step sentence (guard)", { timeout: 120000 }, (t) => {
  const p = setup(t, { reopened: false });
  p.story("hold", "1", "waits", "--ask");
  const run = p.run("ship", [...p.args, "--story", "1"]);
  assert.equal(run.status, 2, run.stdout);
  assert.match(run.stderr, /#1 is linked to PR #1: one story, one PR\. Put the rest in a step of the same story/);
});
