// Story #379 (docs/specs/switch-part-e.md, value 3): a lane's file times end the check with one "Slowest:" line; the
// file-times reporter reaches a real `node --test` lane through NODE_OPTIONS and stays out of the runs it starts.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gitIn } = require("../helpers/project");
const { fixture, seed, check, count, put } = require("../helpers/lanes");
const lanes = (name) => require(`../../scripts/lanes/${name}`);

const timesLane = (times) => `const fs = require("node:fs"); const path = require("node:path"); const out = process.env.TRICKSTER_FILE_TIMES;
if (out) fs.writeFileSync(out, JSON.stringify(Object.fromEntries(Object.entries(${JSON.stringify(times)}).map(([file, ms]) => [path.resolve(file), ms]))));
require("node:fs").appendFileSync(".trickster-count-A", "run\\n");`;

test("a file over 20 s ends the check with the 5 slowest files, relative paths, whole seconds", (t) => {
  const p = fixture(t); seed(p);
  put(p.wt, "A.js", timesLane({ "a.test.js": 41000, "test/b.test.js": 25400, "c.test.js": 3000, "d.test.js": 2000, "e.test.js": 1200, "f.test.js": 400 }));
  const run = check(p, ["--lane", "A"]);
  assert.equal(run.status, 0, run.stdout + run.stderr);
  const last = run.stdout.trim().split(/\r?\n/).at(-2); // #1246: the result line comes after it
  assert.equal(last, "Slowest: a.test.js 41 s, test/b.test.js 25 s, c.test.js 3 s, d.test.js 2 s, e.test.js 1 s");
});

test("no file over 20 s: the check prints no Slowest line", (t) => {
  const p = fixture(t); seed(p);
  put(p.wt, "A.js", timesLane({ "a.test.js": 19000, "b.test.js": 3000 }));
  const run = check(p, ["--lane", "A"]);
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.equal(count(p, "A"), 1, "the lane ran");
  assert.doesNotMatch(run.stdout, /Slowest:/);
});

test("the file-times reporter sums each file's top-level test durations", async () => {
  const reporter = lanes("file-times");
  const event = (type, file, nesting, ms) => ({ type, data: { file, nesting, details: { duration_ms: ms } } });
  async function* source() {
    yield event("test:pass", "/p/a.test.js", 0, 100); yield event("test:pass", "/p/a.test.js", 1, 60);
    yield event("test:fail", "/p/a.test.js", 0, 50); yield event("test:pass", "/p/b.test.js", 0, 7);
    yield { type: "test:diagnostic", data: { message: "x", nesting: 0 } };
  }
  let text = "";
  for await (const chunk of reporter(source())) text += chunk;
  assert.deepEqual(JSON.parse(text), { "/p/a.test.js": 150, "/p/b.test.js": 7 });
});

// fix round 1: the runner's own temp folder (where the times file goes) has a space and é, as the project folder has
async function realLane(t, files) {
  const p = fixture(t);
  for (const [name, text] of Object.entries(files)) put(p.wt, name, text);
  gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", "test files");
  const lane = { name: "T", command: `"${process.execPath}" --test test/a.test.js`, lock: false };
  seed(p, [lane.command]);
  const temp = path.join(p.dir, "tmp é x");
  fs.mkdirSync(temp);
  const saved = { TEMP: process.env.TEMP, TMP: process.env.TMP, TMPDIR: process.env.TMPDIR };
  Object.assign(process.env, { TEMP: temp, TMP: temp, TMPDIR: temp }); // os.tmpdir() of this runner
  try { return { temp, result: await lanes("runner").runLane(p.wt, lane, { trust: p.trust }) }; } finally {
    for (const [name, value] of Object.entries(saved)) if (value === undefined) delete process.env[name]; else process.env[name] = value;
  }
}
const LANE = { timeout: 120000 };

test("a real node --test lane with a space and é in its folders is green and its times hold its test file", LANE, async (t) => {
  const { result } = await realLane(t, { "test/a.test.js": "require('node:test')('a', () => {});\n" });
  assert.equal(result.status, "green", result.output);
  assert.deepEqual(Object.keys(result.fileTimes), ["test/a.test.js"]);
});

test("the times file is removed after its lane's result is read", LANE, async (t) => {
  const { temp, result } = await realLane(t, { "test/a.test.js": "require('node:test')('a', () => {});\n" });
  assert.equal(result.status, "green", result.output);
  assert.deepEqual(fs.readdirSync(temp).filter((name) => name.startsWith("trickster-times-")), []);
});

test("a nested node --test started by a lane's test does not overwrite the lane's times file", LANE, async (t) => {
  const nested = `const { spawnSync } = require('node:child_process');
require('node:test')('nested', () => {
  const env = { ...process.env }; delete env.NODE_TEST_CONTEXT;
  const run = spawnSync(process.execPath, ['--test', 'nested/a-much-longer-inner-file-name.test.js'], { env, encoding: 'utf8', windowsHide: true });
  require('node:assert').equal(run.status, 0, run.stdout + run.stderr);
});\n`;
  const { result } = await realLane(t, { "test/a.test.js": nested, "nested/a-much-longer-inner-file-name.test.js": "require('node:test')('inner', () => {});\n" });
  assert.equal(result.status, "green", result.output);
  assert.deepEqual(Object.keys(result.fileTimes), ["test/a.test.js"]);
});

test("a nested node --test with its own --test-reporter runs green inside a lane", LANE, async (t) => {
  const nested = `const { spawnSync } = require('node:child_process');
require('node:test')('nested', () => {
  const env = { ...process.env }; delete env.NODE_TEST_CONTEXT;
  const run = spawnSync(process.execPath, ['--test', '--test-reporter=tap', 'nested/inner.test.js'], { env, encoding: 'utf8', windowsHide: true });
  require('node:assert').equal(run.status, 0, run.stdout + run.stderr);
});\n`;
  const { result } = await realLane(t, { "test/a.test.js": nested, "nested/inner.test.js": "require('node:test')('inner', () => {});\n" });
  assert.equal(result.status, "green", result.output);
});
