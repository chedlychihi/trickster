// `story reopen <id> "<why>"` and the concern `partsOf` returns (docs/specs/parts-as-stories.md, Behaviour 8 and Test plan, story #993).
// The journey: test/story/parts-as-stories.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { storyProject } = require("../helpers/story-mgmt");
const { partsOf } = require("../../scripts/story/ready-check");

/** a project with Done story #1 (PR 7, resolved) and open story #2; `child`: story #3 under #1 */
function project(t, { child = false } = {}) {
  const p = storyProject(t);
  p.ok("add", "Done one", "--kind", "chore"); p.ok("add", "Open two", "--kind", "chore");
  if (child) p.ok("add", "Child three", "--kind", "chore");
  const file = path.join(p.state, "stories.json");
  const list = JSON.parse(fs.readFileSync(file, "utf8"));
  Object.assign(list.items.find((one) => one.id === 1), { link: { pr: 7 }, resolution: { kind: "done", at: "2026-11-01T09:00:00.000Z", by: "claude", pr: 7 } });
  if (child) list.items.find((one) => one.id === 3).parent = 1;
  fs.writeFileSync(file, JSON.stringify(list, null, 2));
  return p;
}

test("reopen: a Done story is open again, counted, its PR link kept", { timeout: 120000 }, (t) => {
  const p = project(t);
  const done = p.run("reopen", "1", "part B is its own story");
  assert.equal(done.status, 0, done.stderr);
  const item = p.list().items.find((one) => one.id === 1);
  assert.deepEqual([item.reopened, item.link.pr, item.resolution], [1, 7, undefined]);
});

test("reopen: the reason is taken plain or after --why and kept in the story's log; an empty one is refused", { timeout: 120000 }, (t) => {
  for (const words of [["the total is wrong é"], ["--why", "the total is wrong é"]]) {
    const p = project(t);
    const done = p.run("reopen", "1", ...words);
    assert.equal(done.status, 0, done.stderr);
    assert.match(done.stdout, /\(#1\): the total is wrong é/);
    assert.match(p.list().items.find((one) => one.id === 1).log.map((one) => one.text).join("\n"), /reopened: the total is wrong é/, words.join(" "));
  }
  const p = project(t);
  const before = fs.readFileSync(path.join(p.state, "stories.json"), "utf8");
  for (const words of [[], [" "], ["--why"], ["--why", ""]]) {
    const done = p.run("reopen", "1", ...words);
    assert.equal(done.status, 1, `${JSON.stringify(words)}: ${done.stdout}`);
    assert.match(done.stderr, /Usage: story reopen/);
  }
  assert.equal(fs.readFileSync(path.join(p.state, "stories.json"), "utf8"), before);
});

test("reopen: a story stays a plain story, with or without children (one-pr-per-story R8)", { timeout: 120000 }, (t) => {
  for (const child of [false, true]) {
    const p = project(t, { child });
    assert.equal(p.run("reopen", "1", "more work").status, 0);
    assert.notEqual(p.list().items.find((one) => one.id === 1).level, "main", `child: ${child}`);
  }
});

test("reopen: a story that is not Done is refused and nothing changes", { timeout: 120000 }, (t) => {
  const p = project(t);
  const before = fs.readFileSync(path.join(p.state, "stories.json"), "utf8");
  const done = p.run("reopen", "2", "why");
  assert.notEqual(done.status, 0);
  assert.match(done.stderr, /[^\n]*\(#2\) is not Done/);
  assert.equal(fs.readFileSync(path.join(p.state, "stories.json"), "utf8"), before);
});

test("partsOf: each row also carries its concern", () => {
  const body = "| Part | One concern | Build items |\n|------|-------------|-------------|\n| A | story reopen | 2 |\n| B | children made | 3 |";
  assert.deepEqual(partsOf(body), [{ part: "A", concern: "story reopen", items: 2 }, { part: "B", concern: "children made", items: 3 }]);
});

test("reopen: the old PR stays merged in the view, the story stays open, and a wish can be put into it", { timeout: 120000 }, (t) => {
  const p = project(t);
  p.ok("add", "Child four", "--kind", "chore");
  assert.equal(p.run("reopen", "1", "it gets parts").status, 0);
  fs.writeFileSync(path.join(p.state, "view.json"), JSON.stringify({ at: new Date().toISOString(), prs: { 7: { state: "MERGED" } }, branches: {} }));
  assert.notEqual(p.list().items.find((one) => one.id === 1).stage, "done", "reopened: open although PR 7 is merged");
  const put = p.run("put", "3", "into", "1");
  assert.equal(put.status, 0, put.stderr);
});
