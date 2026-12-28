// #1283 part B (docs/features/reviews-and-building.md, value 1, journey part): a job that built one part is collected while a later
// part's tests are red, and they are named. Fake codex only; every temp folder has spaces and non-ASCII letters.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { put } = require("../helpers/lanes");
const { testCommand } = require("../helpers/codex");
const { REF } = require("../helpers/codex-moved");
const { LATER, LINE, T, red, laneOf, card, partJob, taken, kept, facts } = require("../helpers/codex-parts");

test("collect takes one part: the later part's red file is printed and saved on the job, and the build has concerns", T, (t) => {
  const p = partJob(t);
  assert.match(taken(p).stdout, LINE);
  assert.ok(JSON.stringify(p.job().excused || null).includes(LATER), `job.excused names the file: ${JSON.stringify(p.job().excused)}`);
  assert.equal(facts(p, "built").at(-1).data.concerns, true);
});

test("collect runs the other lanes after an excused one and saves a green status for those only", T, (t) => {
  const p = partJob(t, { lanes: [laneOf("later", testCommand(LATER)), laneOf("unit", testCommand("test/value.test.js"))], check: "all" });
  assert.match(taken(p).stdout, LINE);
  const { loadConfig } = require("../../scripts/lib/config"), root = p.job().worktree, config = loadConfig(root);
  const green = require("../../scripts/ship/status").greenLanes({ root, trust: p.trust, config }, p.job().head, config.lanes, { root });
  assert.deepEqual(green.map((lane) => lane.name), ["unit"]);
});

test("collect with no red later file prints no such line and records no concerns", T, (t) => {
  const p = partJob(t, { later: "require('node:test')('later', () => {});\n" });
  assert.doesNotMatch(taken(p).stdout, /left red/);
  assert.notEqual(facts(p, "built").at(-1).data.concerns, true);
});

// the second case let through: the file needs a module the job makes, so nothing in it could run before
test("collect takes a later file that could not load before the job, and prints it", T, (t) => {
  const p = partJob(t, { later: "require('../new-part');\nrequire('node:test')('needs more', () => { throw new Error('later'); });\n" });
  put(p.job().worktree, "new-part.js", "module.exports = 1;\n");
  assert.match(taken(p).stdout, LINE);
});

test("collect uses the card as saved at run: an edit after run that drops its test changes nothing", T, (t) => {
  const p = partJob(t);
  card(p, "`value.js`", "`test/cart.test.js`");
  assert.match(taken(p).stdout, LINE);
});

test("collect finished after an interruption still records the concerns", T, (t) => {
  const p = partJob(t), lock = `.git/${REF}.lock`;
  put(p.job().worktree, lock, "");
  const first = p.collect();
  assert.equal(first.status, 1, first.stdout + first.stderr);
  assert.match(first.stderr, /\.lock/);
  fs.rmSync(path.join(p.job().worktree, lock));
  const run = p.collect();
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.equal(facts(p, "built").at(-1).data.concerns, true);
});

// ---------- refused: each case leaves one condition false and every other true

test("collect refuses when the job broke a passing test of the later file through a helper it changed", T, (t) => {
  const p = partJob(t, { later: `${red("later")}require('node:test')('keeps', () => require('node:assert/strict').equal(require('../helper'), 1));\n` });
  put(p.job().worktree, "helper.js", "module.exports = 2;\n");
  kept(p);
});

const wants = (n) => `require('node:test')('wants ${n}', () => require('node:assert/strict').equal(require('../value'), ${n}));\n`;
test("collect refuses a failure that is new by its name, at the same count", T, (t) => {
  kept(partJob(t, { later: wants(42) + wants(0) }));
});

test("collect refuses a second failure under a name that failed once before", T, (t) => {
  kept(partJob(t, { later: `${red("same")}require('node:test')('same', () => require('node:assert/strict').equal(require('../value'), 0));\n` }));
});

test("collect refuses a later file the job changed itself", T, (t) => {
  const p = partJob(t);
  fs.appendFileSync(path.join(p.job().worktree, LATER), "// touched by the job\n");
  kept(p);
});

// the lane's other red file is main's own: the branch did not change it, and one file not excused keeps the whole lane red
test("collect refuses a lane with main's red test beside the later file", T, (t) => {
  const lanes = [laneOf("unit", testCommand("test/value.test.js", "test/main.test.js", LATER))];
  kept(partJob(t, { lanes, check: "all", base: { "test/main.test.js": red("main's own") } }));
});

for (const [name, file, column] of [["Test", "`value.js`", `\`test/value.test.js\`, \`${LATER}\``], ["File", `\`value.js\`, \`${LATER}\``, "`test/value.test.js`"]]) {
  test(`collect refuses a red file the card's ${name} column names`, T, (t) => { kept(partJob(t, { file, column })); });
}

test("collect refuses when the card's Test column names no file", T, (t) => {
  kept(partJob(t, { file: "`value.js`, `test/value.test.js`", column: "none: no test of its own" }));
});

test("collect refuses when the card as saved at run named the file, whatever was saved later", T, (t) => {
  const p = partJob(t, { column: `\`test/value.test.js\`, \`${LATER}\`` });
  card(p, "`value.js`", "`test/value.test.js`");
  kept(p);
});

test("collect excuses nothing for a job record with no saved tests", T, (t) => {
  const p = partJob(t), old = p.job();
  delete old.tests;
  fs.writeFileSync(p.file, JSON.stringify(old));
  kept(p);
});

test("collect refuses when the tests-first stage fails in no file the card names", T, (t) => {
  kept(partJob(t, { column: "`test/cart.test.js`" }));
});

test("collect excuses nothing when the base does not check on GitHub", T, (t) => {
  kept(partJob(t, { ci: null }));
});

// the script runs a passing test file, so its report is complete and lists no failure
test("collect refuses a red lane that names no failed file", T, (t) => {
  const command = `"${process.execPath}" check.js`;
  const p = partJob(t, { lanes: [laneOf("unit", testCommand("test/value.test.js")), laneOf("script", command)], check: "all", approve: [command],
    base: { "check.js": "require('node:child_process').execFileSync(process.execPath, ['--test', 'test/value.test.js'], { stdio: 'ignore' });\nprocess.exit(1);\n" } });
  assert.match(kept(p).stderr, /Final tests failed: script/);
});

// over 4 MB of output: only the report's tail is read, so a failure before it may be missing
test("collect refuses a red lane whose failure report is not complete", T, (t) => {
  const floods = "require('node:test')('floods', () => { for (let n = 0; n < 5; n++) process.stdout.write('x'.repeat(1 << 20) + '\\n'); });\n";
  kept(partJob(t, { later: floods + red("later") }));
});
