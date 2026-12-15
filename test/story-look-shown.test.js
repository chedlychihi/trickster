// `trickster story look-shown <id>` (#962, docs/specs/look-ok-in-chat.md value 5, Test plan "story-look-shown"): the one writer of
// "the pictures were shown": one look-asked fact (never a look-shown kind) with data.shownAt, the story's picture labels and
// the head of the checkout it runs in; labels bounded to 20 of 80 characters; an empty list for a story with no pictures;
// a re-ask keeps the stage look and shows once; a subagent is refused. Choice the spec leaves open: the labels are read from
// the story's stored pictures (what the check or `story picture --label` put there).
const test = require("node:test");
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const { storyProject, CLI } = require("./helpers/story-mgmt");
const { gitIn } = require("./helpers/project");

function project(t, labels = []) {
  const p = storyProject(t, { ui: { lookStep: true } });
  p.ok("add", "Cart é");
  const store = require("../scripts/story/store").openStore(p.wt);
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
  assert.deepEqual(data.pictures, ["before /cart", "after /cart"]);
  assert.equal(data.head, gitIn(p.wt, "rev-parse", "HEAD").trim());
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
  const { displayOf } = require("../scripts/story/history");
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
