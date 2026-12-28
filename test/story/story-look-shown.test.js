// `trickster story look-shown <id>` (#962, docs/features/screen-work.md, Test plan "story-look-shown"): the one writer of
// "the pictures were shown": one look-asked fact (never a look-shown kind) with data.shownAt, the story's picture labels and
// the head of the checkout it runs in; labels bounded to 20 of 80 characters; an empty list for a story with no pictures;
// a re-ask keeps the stage look and shows once; a subagent is refused. Choice the spec leaves open: the labels are read from
// the story's stored pictures (what the check or `story picture --label` put there).
const test = require("node:test");
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const { storyProject, CLI } = require("../helpers/story-mgmt");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT, gitIn } = require("../helpers/project");

const PR_HEAD = "d".repeat(40); // never the head of any checkout of the fixture: the ask must name the PR's

function project(t, labels = [], { pr = true } = {}) {
  const gh = path.join(require("node:os").tmpdir(), `look-shown-gh-${process.pid}-${Math.random().toString(36).slice(2)}.json`);
  fs.writeFileSync(gh, JSON.stringify(pr ? [{ number: 1, state: "OPEN", headRefName: "feature/x", headRefOid: PR_HEAD, baseRefName: "main" }] : []));
  t.after(() => fs.rmSync(gh, { force: true }));
  // uxReviewer off: these tests are about the ask; the check before it is test/story/try-out.test.js (#1228)
  const p = storyProject(t, { ui: { lookStep: true, uxReviewer: false } }, { TRICKSTER_GH: path.join(ROOT, "test/helpers/fake-gh.js"), FAKE_GH_FILE: gh });
  p.ok("add", "Cart é"); p.ok("set", "1", "--branch", "feature/x");
  p.runIn = (cwd, ...args) => spawnSync(process.execPath, [CLI, "story", ...args], { cwd, encoding: "utf8", windowsHide: true, timeout: 120000, env: { ...process.env, ...p.env } });
  const store = require("../../scripts/story/store").openStore(p.wt);
  store.change((list) => ({ status: 200, list: { ...list, items: list.items.map((item) => ({ ...item, pictures: labels.map((label) => ({ label, path: `${label.slice(0, 20)}.png`, by: "claude", at: new Date().toISOString() })) })) } }));
  p.asks = () => p.facts().filter((fact) => fact.kind === "look-asked");
  return p;
}

test("one look-asked fact: shownAt from its own clock, the labels only, the checkout's head; the story is in its look", { timeout: 60000 }, (t) => {
  const p = project(t, ["before /cart", "after /cart"]);
  const before = Date.now();
  const done = p.run("look-shown", "1");
  assert.equal(done.status, 0, done.stderr);
  const asks = p.asks(); assert.equal(asks.length, 1);
  assert.equal(p.facts().filter((fact) => fact.kind === "look-shown").length, 0, "there is no look-shown fact kind");
  const { data } = asks[0];
  assert.ok(Date.parse(data.shownAt) >= before - 1000 && Date.parse(data.shownAt) <= Date.now() + 1000, data.shownAt);
  assert.deepEqual(data.pictures, ["after /cart", "before /cart"], "newest first (#1086 value 2)");
  assert.equal(data.head, PR_HEAD, "the PR head, never the checkout's HEAD"); assert.equal(data.pr, 1);
  assert.equal(p.item(1).stage, "look");
});

test("at most 20 labels of at most 80 characters", { timeout: 60000 }, (t) => {
  const p = project(t, Array.from({ length: 25 }, (_, at) => `${String(at).padStart(2, "0")} ${"x".repeat(100)}`));
  assert.equal(p.run("look-shown", "1").status, 0);
  const { pictures } = p.asks()[0].data;
  assert.equal(pictures.length, 20);
  for (const label of pictures) assert.ok([...label].length <= 80, label);
});

test("a story with no pictures: an empty list, and the ask is still written", { timeout: 60000 }, (t) => {
  const p = project(t);
  assert.equal(p.run("look-shown", "1").status, 0);
  const [ask] = p.asks(); assert.deepEqual(ask.data.pictures, []); assert.ok(Date.parse(ask.data.shownAt) > 0);
  assert.equal(p.item(1).stage, "look");
});

test("a re-ask keeps the stage look and shows it once: one entry in its history, one needs line", { timeout: 60000 }, (t) => {
  const p = project(t, ["before /"]);
  assert.equal(p.run("look-shown", "1").status, 0); assert.equal(p.run("look-shown", "1").status, 0);
  assert.equal(p.asks().length, 2);
  const item = p.item(1);
  assert.equal(item.stage, "look");
  assert.equal(item.history.filter((entry) => entry.stage === "look").length, 1);
  assert.equal(String(item.needs || "").split("\n").filter((line) => /your look/.test(line)).length, 1, item.needs);
  const { displayOf } = require("../../scripts/story/history");
  assert.equal(displayOf("merge", p.facts()), "look");
});

test("a subagent is refused and writes nothing; so is an unknown story", { timeout: 60000 }, (t) => {
  const p = project(t, ["before /"]);
  const agent = spawnSync(process.execPath, [CLI, "story", "look-shown", "1"], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 120000, env: { ...process.env, TRICKSTER_AGENT: "builder" } });
  assert.equal(agent.status, 1, agent.stdout); assert.deepEqual(p.asks(), []);
  assert.equal(p.run("look-shown", "99").status, 1); assert.deepEqual(p.asks(), []);
  assert.equal(p.run("look-shown").status, 1);
  for (const refusal of [agent.stderr, p.run("look-shown", "99").stderr, p.run("look-shown").stderr]) assert.doesNotMatch(refusal, /unknown command/, "a refusal of the command, not a missing command");
  assert.equal(p.run("look-shown", "1").status, 0, "the main conversation's own call works");
  assert.equal(p.asks().length, 1);
});

test("run from the main checkout (not the PR's worktree) the ask still names the PR head", { timeout: 60000 }, (t) => {
  const p = project(t, ["before /"]);
  const done = p.runIn(p.main, "look-shown", "1");
  assert.equal(done.status, 0, done.stderr);
  assert.equal(p.asks()[0].data.head, PR_HEAD);
});

// #1328 (docs/features/screen-work.md): the pictures may be shown before the PR
test("a story with no PR: the ask names the branch's head and the needs line names the branch", { timeout: 120000 }, (t) => {
  const p = project(t, ["before /"], { pr: false });
  const done = p.runIn(p.main, "look-shown", "1");
  assert.equal(done.status, 0, done.stderr);
  const [{ data }] = p.asks();
  assert.equal(data.head, gitIn(p.wt, "rev-parse", "refs/heads/feature/x").trim());
  assert.equal(data.pr, null);
  assert.match(p.item(1).needs, /your look: branch feature\/x, then a "Look OK" step/);
});

test("no PR and no branch, or GitHub not readable (which is not \"no PR\"): refused, no ask recorded", { timeout: 120000 }, (t) => {
  const none = project(t, ["before /"], { pr: false });
  none.ok("add", "No branch é");
  const bare = none.run("look-shown", "2");
  assert.equal(bare.status, 1, bare.stdout); assert.match(bare.stderr, /branch/i); assert.deepEqual(none.asks(), []);
  const offline = spawnSync(process.execPath, [CLI, "story", "look-shown", "1"], { cwd: none.wt, encoding: "utf8", windowsHide: true, timeout: 120000, env: { ...process.env, ...none.env, FAKE_GH_DOWN: "1" } });
  assert.equal(offline.status, 1, offline.stdout); assert.doesNotMatch(offline.stderr, /no open PR/i); assert.deepEqual(none.asks(), []);
});

test("a PR head that cannot be read: refused in a plain sentence, no ask recorded", { timeout: 60000 }, (t) => {
  const down = project(t, ["before /"]);
  fs.writeFileSync(down.env.FAKE_GH_FILE, JSON.stringify([{ number: 1, state: "OPEN", headRefName: "feature/x", headRefOid: "not a sha", baseRefName: "main" }])); // GitHub answers no usable head
  const bad = spawnSync(process.execPath, [CLI, "story", "look-shown", "1"], { cwd: down.wt, encoding: "utf8", windowsHide: true, timeout: 120000, env: { ...process.env, ...down.env } });
  assert.equal(bad.status, 1, bad.stdout); assert.match(bad.stderr, /PR head/i); assert.deepEqual(down.asks(), []);
});
