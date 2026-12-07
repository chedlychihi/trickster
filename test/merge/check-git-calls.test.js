// #744: one check reads the source version from git at its start and once at its end, and still detects a change.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { fixture, seed, check, put, read } = require("../helpers/lanes");
const { gitIn } = require("../helpers/project");
const Status = require("../../scripts/ship/status");
const { loadConfig } = require("../../scripts/lib/config");

const say = (run) => `${run.stdout}${run.stderr}`;
const commit = (p, file, text) => {
  put(p.wt, file, text); gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", "change");
};
const entries = (p) => {
  const file = path.join(p.trust, "checks.json");
  const data = fs.existsSync(file) ? read(file) : {};
  return { ...data.greens, ...data.laneGreens };
};
/** a clean check whose two cached lanes both run; GIT_TRACE logs every git command of the check process */
function traced(t) {
  const p = fixture(t);
  seed(p);
  commit(p, "A/input.txt", "two"); commit(p, "B/input.txt", "two");
  const trace = path.join(p.dir, "git trace.log");
  const done = check(p, [], { env: { ...process.env, GIT_TRACE: trace } });
  assert.equal(done.status, 0, say(done));
  return { p, trace: fs.readFileSync(trace, "utf8") };
}

test("a check reads the source version from git at most twice", { timeout: 240000 }, (t) => {
  const { trace } = traced(t);
  const reads = trace.split("\n").filter((line) => /git ls-files -s -z/.test(line)).length;
  assert.equal(reads, 2);
});

test("a check saves the same lane keys as a fresh read of the unchanged tree", { timeout: 240000 }, (t) => {
  const { p } = traced(t);
  const [entry] = Object.values(entries(p));
  const lanes = loadConfig(p.wt).lanes;
  assert.deepEqual(entry.laneKeys, Status.keysOf({ config: loadConfig(p.wt) }, lanes, p.wt));
});

for (const [change, script] of [
  ["a lane file is edited", "require('node:fs').appendFileSync('A/input.txt', ' edited');"],
  ["a new file lands in the lane folder", "require('node:fs').writeFileSync('A/new.txt', 'x');"],
  ["a new lane file is committed", "require('node:fs').writeFileSync('A/new.txt', 'x'); for (const args of [['add', '-A'], ['-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'mid']]) require('node:child_process').execFileSync('git', args);"],
]) test(`a check refuses and saves no green when ${change} while it runs`, { timeout: 240000 }, (t) => {
  const p = fixture(t, { lanes: [{ name: "A", command: 'node "A.js"', files: ["A/**"], cache: true }], fallbackLane: "A" });
  seed(p);
  commit(p, "A.js", script);
  const done = check(p);
  assert.equal(done.status, 1, say(done));
  assert.match(say(done), /check source changed while running/);
  assert.deepEqual(Object.keys(entries(p)), []);
  assert.equal(fs.existsSync(path.join(p.trust, "lane-cache.json")) && Boolean(read(path.join(p.trust, "lane-cache.json")).A), false);
});
