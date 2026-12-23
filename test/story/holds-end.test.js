// docs/specs/story-three-things.md, value 4, journey holds (#1192): a hold names its end.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { storyProject } = require("../helpers/story-mgmt");
const { openStore } = require("../../scripts/story/store");

test("journey holds: a hold ends by a story, a date or a question, words alone are refused, and a merge or an end clears it", { timeout: 180000 }, (t) => {
  const p = storyProject(t);
  for (const n of [1, 2, 3, 4]) p.ok("add", `Story ${n} é`, "--kind", "docs");
  const file = path.join(p.state, "stories.json");
  const before = fs.readFileSync(file, "utf8");
  const words = p.run("hold", "1", "waits for a key é");
  assert.equal(words.status, 1, `free text alone is refused: ${words.stdout}${words.stderr}`);
  assert.match(words.stderr, /--ask/);
  assert.equal(fs.readFileSync(file, "utf8"), before);

  p.ok("hold", "1", "after the other é", "--after", "2");
  p.ok("hold", "3", "after the fair é", "--until", "2099-01-01");
  p.ok("hold", "4", "a key é", "--ask");
  assert.ok((p.item(1).after || p.item(1).hold.after || []).some((one) => one.id === 2), "a story ends it");
  assert.equal(p.item(3).hold.until, "2099-01-01");
  assert.match(String(p.item(4).hold.ask), /^\d{4}-\d{2}-\d{2}$/, "the day of the next question");

  const merged = openStore(p.main).record({ story: "1", kind: "merged", by: "watcher", via: "tool", data: { pr: 21 } });
  assert.equal(merged.error, undefined, merged.error);
  assert.deepEqual([p.item(1).hold ?? null, p.item(1).stage], [null, "done"], "a merge clears the hold");
  p.ok("end", "3", "dropped", "--why", "not needed é");
  assert.deepEqual([p.item(3).hold ?? null, p.item(3).resolution?.kind], [null, "dropped"], "an end clears the hold");
});
