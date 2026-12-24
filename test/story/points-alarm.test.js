// Journey points-alarm (#689, docs/specs/stories-stay-true.md values 2 and 6): the orchestrator's check names the two
// stories longest unchecked, a skipped check shows in the status, and `pointsDays` sets when a point is due.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { world, CARD } = require("../helpers/facts-kept");
const { step, aged, seed } = require("../helpers/points");

const T = { timeout: 180000 };
const project = (t, items) => seed(world(t), items);
/** the stories whose points command the orchestrator's check names */
const job = (p) => [...new Set([...p.ok("orchestrate", "--no-status").matchAll(/trickster story points (\d+)/g)].map((found) => Number(found[1])))].sort();
const alarm = (p) => p.ok("status", "--no-file").split(/\r?\n/).find((line) => line.startsWith("Points:")) || "";

test("the check names the two stories longest unchecked; checked, there is no job and no line", T, (t) => {
  const p = project(t, [aged(1, ["Show the total"], 40), aged(2, ["Name the currency"], 30), aged(3, ["Sum the cart"], 20)]);
  assert.equal(alarm(p), "Points: 3 not checked for 14 days, oldest Story 1 é (#1); last check never: trickster story points 1"); // main prints a story by its name
  assert.deepEqual(job(p), [1, 2], "two a day");
  for (const id of [1, 2]) p.ok("points", String(id), "--apply", p.answers(`${id}.1 open`), "--yes", "none");
  assert.deepEqual(job(p), []);
  assert.equal(alarm(p), "");
});

test("the status line shows 4 days after the last check, not 3", T, (t) => {
  // an hour less than `days`: "over 3 days old" is what counts
  const checked = (days) => aged(2, [step(1, "Name the currency", 40, { checkedAt: new Date(Date.now() - days * 86400000 + 3600000).toISOString() })], 40);
  const p = project(t, [aged(1, ["Show the total"], 30), checked(3)]);
  assert.equal(alarm(p), "");
  seed(p, [aged(1, ["Show the total"], 30), checked(5)]);
  assert.match(alarm(p), /^Points: 1 not checked for 14 days, oldest Story 1 é \(#1\); last check \d\d-\d\d: trickster story points 1$/);
});

test("a point is due after 14 days, not 13", T, (t) => {
  const p = project(t, [aged(1, ["Show the total"], 13), aged(2, ["Name the currency"], 14)]);
  const out = p.ok("points");
  assert.ok(out.includes("2.1"), out);
  assert.ok(!out.includes("1.1"), out);
});

test("pointsDays 0: no refusal, no job, no line", T, (t) => {
  const p = project(t, [aged(1, ["Show the total"], 90)]);
  const { FORMAT } = require("../../scripts/lib/config");
  for (const dir of [p.main, p.wt]) {
    const file = path.join(dir, "trickster.config.json");
    const config = JSON.parse(fs.readFileSync(file, "utf8"));
    fs.writeFileSync(file, JSON.stringify({ ...config, version: FORMAT, work: { profiles: { normal: { pointsDays: 0 } } } }));
  }
  const done = p.start("builder", CARD(1));
  assert.equal(done.status, 0, done.stderr);
  assert.deepEqual(job(p), []);
  assert.equal(alarm(p), "");
  assert.doesNotMatch(p.ok("points"), /1\.1/);
});
