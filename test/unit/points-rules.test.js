// The rules of the points (#689, docs/specs/stories-stay-true.md): which lines are points, the `ended` mark, the limits of
// `pointsDays`, and the compare-before-filing text.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { world } = require("../helpers/facts-kept");
const { ago, aged, seed, lineOf } = require("../helpers/points");
const { ROOT, PIN } = require("../helpers/project");

const T = { timeout: 120000 };

test("Part lines of an agreed story, ideas, ended stories and session stories are no points; ended needs its one story done", T, (t) => {
  const done = { doneAt: ago(1), resolution: { kind: "done", by: "you", at: ago(1) } };
  const p = seed(world(t), [
    aged(1, ["Part A: the list", "Part 1: the check", "Depends on #5.", "Depends on #6", "Depends on #5 and #7"], 27, { agreed: { at: ago(27) } }),
    aged(2, ["An idea's line"], 27, { inbox: true }),
    aged(3, ["A done line"], 27, done),
    aged(4, ["A problem"], 27, { title: "[Retro] Session problems 2026-01-01 10:00" }),
    aged(5, [], 27, done),
    aged(6, ["Sum the cart"]),
    aged(7, [], 27, done),
  ]);
  const out = p.ok("points");
  assert.match(lineOf(out, "1.3"), /ended/, out);
  assert.ok(lineOf(out, "1.4") && lineOf(out, "1.5") && lineOf(out, "6.1"), out);
  assert.doesNotMatch(lineOf(out, "1.4"), /ended/, "#6 is open");
  assert.doesNotMatch(lineOf(out, "1.5"), /ended/, "two stories named");
  for (const ref of ["1.1", "1.2", "2.1", "3.1", "4.1"]) assert.equal(lineOf(out, ref), "", `${ref} is no point:\n${out}`);
});

test("pointsDays is 0 or 7 to 90", T, () => {
  const { validateConfig, FORMAT } = require(path.join(ROOT, "scripts", "lib", "config"));
  const errors = (pointsDays) => validateConfig({ version: FORMAT, trickster: PIN, work: { profiles: { normal: { pointsDays } } } });
  for (const value of [0, 7, 90]) assert.deepEqual(errors(value), [], `pointsDays ${value}`);
  for (const value of [6, 91, -1, 7.5]) assert.ok(errors(value).some((line) => line.startsWith("work.profiles.normal.pointsDays: pointsDays ")), `pointsDays ${value}: ${errors(value)}`);
});

test("rule story-writing: a problem is compared with what is built before it is filed", T, () => {
  const text = fs.readFileSync(path.join(ROOT, "rules", "story-writing.md"), "utf8").replace(/\s+/g, " ");
  assert.match(text, /compare.{0,120}built/i);
  assert.match(text, /never.{0,20}already built/i);
});
