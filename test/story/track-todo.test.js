// docs/specs/story-three-things.md, values 5 and 6, journey track-todo (#1192): a track keeps "still to do", an idea needs
// only its text, and no workflow gap is forgotten.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { storyProject } = require("../helpers/story-mgmt");
const { ROOT } = require("../helpers/project");
const { openStore } = require("../../scripts/story/store");

test("journey track-todo: a line becomes a story and is ticked by its merge, the 31st is refused, an accepted idea lands below the line, and Line reached names the open gaps", { timeout: 300000 }, (t) => {
  const p = storyProject(t);
  p.ok("add", "First é", "--kind", "docs"); // #1
  p.ok("track", "add", "Shop", "--direction", "go é");
  p.ok("track", "add", "Full", "--direction", "fill é");
  p.ok("track", "todo", "shop", "Export the orders é");
  p.ok("add", "--from-track", "shop.1"); // #2
  const made = p.byTitle("Export the orders é");
  assert.ok(made, "the line made a story");
  assert.equal(made.track, "shop");
  const line = () => p.ok("track", "list").split("\n").find((one) => one.includes("Export the orders é") && one.includes(`#${made.id}`));
  assert.ok(line(), "the line shows its story");
  const open = line();
  const merge = (id) => assert.equal(openStore(p.main).record({ story: String(id), kind: "merged", by: "watcher", via: "tool", data: { pr: id + 20 } }).error, undefined);
  merge(made.id);
  assert.notEqual(line(), open, "its merge ticks the line");
  assert.match(String(line()), /✓|☑|\[x\]|ticked|done/i);

  for (let n = 1; n <= 30; n += 1) p.ok("track", "todo", "full", `Line ${n} é`);
  const over = p.run("track", "todo", "full", "Line 31 é");
  assert.equal(over.status, 1, `30 lines at most: ${over.stdout}${over.stderr}`);
  assert.match(over.stderr, /30/);
  assert.doesNotMatch(p.ok("track", "list"), /Line 31 é/);

  p.ok("line", "after", "1");
  p.ok("idea", "A darker theme é");
  const idea = p.byTitle("A darker theme é");
  assert.equal(idea.inbox, true);
  p.ok("accept", String(idea.id));
  assert.equal(p.item(idea.id).inbox ?? false, false);
  assert.ok(p.item(idea.id).order > p.list().line.order, "below the line");

  p.ok("idea", "Gap slow gate é", "--gap");
  p.ok("idea", "Gap lost note é", "--gap");
  p.ok("put", String(p.id("Gap slow gate é")), "into", String(idea.id));
  merge(1); // nothing above the line is left
  const reached = () => {
    const text = p.ok("line");
    assert.match(text, /Line reached/);
    assert.match(text, /Gap lost note é/, "the open gap is named");
    assert.doesNotMatch(text, /Gap slow gate é/, "the one put into a story is not");
    return text;
  };
  const day = reached();
  assert.ok(day.indexOf("Gap lost note é") < day.indexOf("A darker theme é") || !day.includes("A darker theme é"), `the gap stands before the stories: ${day}`);
  const trust = require(path.join(ROOT, "scripts", "lib", "main-checkout.js")).trustDir(p.main);
  fs.mkdirSync(trust, { recursive: true });
  fs.writeFileSync(path.join(trust, "switches.json"), JSON.stringify({ nightRun: { value: "12:00", at: new Date().toISOString(), by: "owner" } }));
  assert.match(reached(), /no new build/, "at night too");
});
