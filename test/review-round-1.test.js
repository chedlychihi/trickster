// #438 review round 1 (PR #216): the findings of the card and security reviews, one test each. A testGlob lane is expanded
// wherever it runs (the Codex collect, the runner refuses an unexpanded one); the format-8 migration globs a lane only when
// no other lane lists a file of its folder; a merge refusal prints no control character of a failing test's name; the
// parts migration checks a branch name before it is a git argument; a malformed stories.json leaves no journal; the
// panel keeps no dead Undo code. The late-verdict PR number and the empty CHANGES verdict are in
// test/journeys/hook-timeouts-late.test.js and test/journeys/findings.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { fixture, put } = require("./helpers/lanes");
const { gitIn, ROOT } = require("./helpers/project");
const { gating, lanesOf } = require("./helpers/merge-gate");
const { migrating, story } = require("./helpers/simplify");
const { MIGRATIONS } = require("../scripts/lib/migrations");

const T = { timeout: 180000 };
const HEAD = `"${process.execPath}" --test --test-timeout=60000`;
const GLOB_LANE = { name: "T", command: HEAD, testGlob: "test/*.test.js", files: ["test/**"] };

/** a project whose tracked tests are test/a.test.js and test/b.test.js, one untracked-by-glob script outside test/ */
function tracked(t) {
  const p = fixture(t, { lanes: [GLOB_LANE], fallbackLane: "T" });
  for (const name of ["a", "b"]) put(p.wt, `test/${name}.test.js`, "require('node:test')('ok', () => {});\n");
  put(p.wt, "scripts/x/test.js", "throw new Error('outside test/');\n");
  gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", "tests");
  return p;
}

test("codex collect: a testGlob lane runs only its expanded test files", T, async (t) => {
  const p = tracked(t);
  const runner = require("../scripts/lanes/runner");
  const real = runner.runLane, calls = [];
  runner.runLane = async (root, lane) => { calls.push(lane); return { name: lane.name, status: "green", code: 0, failCount: 0 }; };
  const file = require.resolve("../scripts/codex/collect");
  delete require.cache[file];
  t.after(() => { runner.runLane = real; delete require.cache[file]; });
  const { lanes } = require(file);
  assert.equal(typeof lanes, "function", "collect exports lanes");
  await lanes(p.wt, { config: { lanes: [GLOB_LANE], extensions: [], env: { pass: [] } } }, { trust: p.trust });
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].args.filter((arg) => arg.startsWith("test/")), ["test/a.test.js", "test/b.test.js"]);
  assert.ok(!calls[0].args.some((arg) => arg.includes("scripts/")), "nothing outside test/");
});

test("runLane refuses a testGlob lane that was never expanded", T, async (t) => {
  const p = tracked(t);
  const { runLane } = require("../scripts/lanes/runner");
  await assert.rejects(runLane(p.wt, { ...GLOB_LANE, files: [] }, { trust: p.trust }), /testGlob|expand/i);
});

const RAW = (other = ["test/c.test.js"]) => ({ version: 7, trickster: "0.1.4", lanes: [
  { name: "dashboard", command: "node --test --test-timeout=300000 test/a.test.js test/b.test.js", files: ["scripts/dashboard/**", "test/a.test.js", "test/b.test.js"] },
  { name: "codex", command: `node --test --test-timeout=300000 ${other.join(" ")}`, files: ["scripts/codex/**", ...other] }] });
const step8 = () => MIGRATIONS.find((one) => one.to === 8);

test("config(raw): two lanes listing files of one folder keep their lists, and the notice names them", () => {
  const raw = RAW();
  const next = step8().config(structuredClone(raw));
  for (const lane of next.lanes) assert.equal(lane.testGlob, undefined, `${lane.name} stays a list`);
  assert.deepEqual(next.lanes.map((lane) => lane.command), raw.lanes.map((lane) => lane.command));
  assert.match(String(step8().notice(raw)), /dashboard/);
  assert.match(String(step8().notice(raw)), /codex/);
});

test("config(raw): a lane alone in its folder, or whose files the other lane only repeats, still becomes a glob; the repeating lane keeps its list", () => {
  const alone = step8().config({ ...RAW(), lanes: RAW().lanes.slice(0, 1) });
  assert.equal(alone.lanes[0].testGlob, "test/*.test.js");
  const repeats = step8().config(RAW(["test/a.test.js"]));
  assert.equal(repeats.lanes.find((lane) => lane.name === "dashboard").testGlob, "test/*.test.js");
  assert.equal(repeats.lanes.find((lane) => lane.name === "codex").testGlob, undefined, "its folder holds a file it does not list");
});

test("a failing test name with a control character is printed and recorded without it", T, (t) => {
  const lane = { name: "A", command: `"${process.execPath}" "${path.join(__dirname, "helpers", "red-lane-ansi.js")}"`, files: ["A/**"] };
  const p = gating(t, { lanes: lanesOf().map((one) => (one.name === "A" ? lane : one)) });
  p.commit("A/input.txt", "two"); p.publish();
  const refused = p.merge();
  assert.equal(refused.status, 1, p.say(refused));
  assert.match(p.say(refused), /my red test/);
  assert.doesNotMatch(p.say(refused), /[\x00-\x08\x0b-\x1f\x7f-\x9f]/, "no control character in the refusal");
  const rows = fs.readFileSync(path.join(p.state, "runs.jsonl"), "utf8").split(/\r?\n/).filter(Boolean).map(JSON.parse);
  assert.doesNotMatch(JSON.stringify(rows.findLast((one) => one.kind === "merge").red), /\\u001b|\x1b/);
});

test("migrate-parts: a branch name that git would read as an option, or refuses, is no git argument", () => {
  const { validBranch } = require("../scripts/story/migrate-parts");
  assert.equal(typeof validBranch, "function");
  for (const ok of ["main", "feature/a-438-x", "release/1.2"]) assert.equal(validBranch(ok), true, ok);
  for (const bad of ["-x", "--output=f", "a..b", "a b", "a~1", "", "x.lock", "a\nb", undefined]) assert.equal(validBranch(bad), false, String(bad));
});

test("migrate-workflow: a malformed stories.json fails the run and leaves no journal", T, (t) => {
  const p = migrating(t, [story(1, { stage: "todo", stageLog: [] })]);
  fs.writeFileSync(p.listFile, "{ not json");
  assert.throws(() => p.migrate());
  assert.equal(fs.existsSync(path.join(p.state, "workflow-migration.json")), false, "the journal is removed");
  assert.equal(fs.readFileSync(p.listFile, "utf8"), "{ not json", "the file is as it was");
});

test("the panel client keeps no Undo-last-move code: its route is gone", () => {
  const text = fs.readFileSync(path.join(ROOT, "scripts", "dashboard", "assets", "panel.js"), "utf8");
  assert.doesNotMatch(text, /undoMove|data-stage-undo|stageUndo/);
});

test("scripts/story/stories.js stays under 260 lines", () => {
  assert.ok(fs.readFileSync(path.join(ROOT, "scripts", "story", "stories.js"), "utf8").split("\n").length <= 260);
});
