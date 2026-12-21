// #996 (docs/specs/mechanical-check.md, value 2): each source test exports its checking function, returning structured problems
// { file, problem, fix }. Choices of these tests (the spec leaves them open): the export is `mechanical(root, files)`, root the
// project folder to read, files the changed files (relative, with /) that decide whether the check has anything to look at;
// no changed file of its kind: []. Requiring a source test must not run its own test() calls (register them only when
// `require.main === module`, as `node --test <file>` runs it). Fixtures are in temp folders with spaces and non-ASCII letters.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { ROOT, gitIn } = require("../helpers/project");

const SOURCES = ["test/docs/phase4b-docs.test.js", "test/unit/lane-guard.test.js", "test/unit/fixture-budget.test.js", "test/unit/hook-refusal-texts.test.js"];
const load = (file) => require(path.join(ROOT, file));
const mechanical = (file) => {
  const fn = load(file).mechanical;
  assert.equal(typeof fn, "function", `${file} exports mechanical(root, files)`);
  return fn;
};
const SHAPE = { file: "string", problem: "string", fix: "string" };

/** a temp folder with spaces and a non-ASCII letter, removed at the end (retries, never throws) */
function folder(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mécanique check "));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });
  return dir;
}
const put = (dir, file, text) => { fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true }); fs.writeFileSync(path.join(dir, file), text); };

test("each of the four source tests exports mechanical, and with no changed file it finds nothing", { timeout: 120000 }, () => {
  for (const file of SOURCES) assert.deepEqual(mechanical(file)(ROOT, []), [], file);
});

test("docs: a verb a skill names and COMMANDS lacks is a problem with the exact fix line; a known verb is none", { timeout: 120000 }, (t) => {
  const dir = folder(t);
  put(dir, "skills/x/SKILL.md", "Run `trickster frobnicate` now.\n");
  put(dir, "docs/known.md", "Run `trickster agents` now.\n");
  const found = mechanical("test/docs/phase4b-docs.test.js")(dir, ["skills/x/SKILL.md", "docs/known.md"]);
  assert.equal(found.length, 1, JSON.stringify(found));
  assert.deepEqual(Object.fromEntries(Object.entries(found[0]).map(([key, value]) => [key, typeof value])), SHAPE);
  assert.equal(found[0].file, "skills/x/SKILL.md");
  assert.match(found[0].fix, /add "frobnicate" to COMMANDS in test\/docs\/phase4b-docs\.test\.js/);
});

test("lane guard: a tracked test file in no lane names the lane's files entry; a lane entry of a missing file says remove", { timeout: 120000 }, (t) => {
  const dir = folder(t);
  gitIn(dir, "init", "-q");
  const config = { version: 1, lanes: [{ name: "unit", command: "node --test --test-timeout=1000 test/a.test.js test/gone.test.js", files: ["test/a.test.js", "test/gone.test.js"] }] };
  put(dir, "trickster.config.json", JSON.stringify(config, null, 2));
  for (const name of ["a", "b"]) put(dir, `test/${name}.test.js`, "// t\n");
  gitIn(dir, "add", "-A");
  const found = mechanical("test/unit/lane-guard.test.js")(dir, ["test/a.test.js", "test/b.test.js", "test/gone.test.js"]);
  const byFile = Object.fromEntries(found.map((one) => [one.file, one]));
  assert.deepEqual(Object.keys(byFile).sort(), ["test/b.test.js", "test/gone.test.js"], JSON.stringify(found));
  assert.match(byFile["test/b.test.js"].fix, /trickster\.config\.json[^]*files|files[^]*trickster\.config\.json/);
  assert.match(byFile["test/b.test.js"].fix, /test\/b\.test\.js/);
  assert.match(byFile["test/gone.test.js"].fix, /remove/i);
  assert.deepEqual(mechanical("test/unit/lane-guard.test.js")(dir, ["docs/x.md"]), [], "no test file touched: nothing to look at");
});
