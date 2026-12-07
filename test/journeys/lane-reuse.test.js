// #651 (docs/specs/ci-route-reuse.md values 10 and 11, local greens only): a green lane stays reused, after a red check
// too, until its own entry or content changes. Every refusal below also shows an untouched lane being reused, so it
// pins what must never be reused. Lanes are cache: false: only the clone's saved greens (checks.json) can skip them.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { fixture, seed, check, count, put, read, command, hashOf } = require("../helpers/lanes");
const { gitIn } = require("../helpers/project");
const { gating } = require("../helpers/merge-gate");
const { secured } = require("../helpers/secured"); // #677: a risky path is strict, it needs a security APPROVED
const { keys } = require("../../scripts/lanes/approval");

const T = { timeout: 240000 };
const said = (done) => `${done.stdout}${done.stderr}`;
const NAMES = ["A", "B", "C"];
// counts its run; red while <name>/input.txt says BROKEN or the ignored flag .trickster-count-fail<name> exists;
// edits its own tracked input while the flag .trickster-count-edit<name> exists
const LANE = `const fs = require("node:fs"); const name = process.argv[2];
fs.appendFileSync(".trickster-count-" + name, "run\\n");
if (fs.existsSync(".trickster-count-edit" + name)) fs.appendFileSync(name + "/input.txt", " edited by the run");
if (fs.existsSync(".trickster-count-fail" + name) || fs.readFileSync(name + "/input.txt", "utf8").includes("BROKEN")) process.exitCode = 1;
`;
const laneOf = (name) => ({ name, command: `${command("lane.js")} ${name}`, files: [`${name}/**`], cache: false });

const commit = (p, files) => {
  for (const [file, text] of Object.entries(files)) put(p.wt, file, text);
  gitIn(p.wt, "add", "-A", "-f", "--", ...Object.keys(files));
  gitIn(p.wt, "commit", "-qm", `change ${Object.keys(files).join(" ")}`);
};
/** main holds three lanes; feature/x is one commit past it that touches all three, B holding `b` */
function three(t, { b = "changed", extra = {}, base = {} } = {}) {
  const p = fixture(t, { lanes: NAMES.map(laneOf), ...extra });
  seed(p);
  commit(p, { "lane.js": LANE, "C/input.txt": "one", ...base });
  p.git("reset", "-q", "--hard", "feature/x");
  commit(p, { "A/input.txt": "changed é", "B/input.txt": b, "C/input.txt": "changed" });
  return p;
}
const counts = (p) => NAMES.map((name) => count(p, name));
const green = (p, args) => { const done = check(p, args); assert.equal(done.status, 0, said(done)); return said(done); };
const red = (p, args) => { const done = check(p, args); assert.equal(done.status, 1, said(done)); return said(done); };
/** the first check is red on lane B alone: A and C ran green */
function redOnB(t, options = {}) {
  const p = three(t, { ...options, b: "BROKEN" });
  red(p);
  assert.deepEqual(counts(p), [1, 1, 1]);
  return p;
}
const fixB = (p, files = {}) => commit(p, { "B/input.txt": "fixed", ...files });
const setConfig = (p, change) => {
  const config = read(path.join(p.wt, "trickster.config.json"));
  change(config);
  commit(p, { "trickster.config.json": `${JSON.stringify(config, null, 2)}\n` });
};

test("after a red check only the failed lane runs again; the red run keeps its green lanes", T, (t) => {
  const p = redOnB(t);
  const again = red(p);
  assert.deepEqual(counts(p), [1, 2, 1], "same commit: only the red lane runs, and it stays red");
  assert.doesNotMatch(again, /Reused green check/, "a red run certifies no commit");
  fixB(p);
  const out = green(p);
  assert.deepEqual(counts(p), [1, 3, 1]);
  assert.match(out, /reused green A, C of [0-9a-f]{7,}; running B/);
  const rows = fs.readdirSync(path.join(p.state, "checks")).filter((file) => file.endsWith(".json")).sort()
    .map((file) => read(path.join(p.state, "checks", file)).lanes).at(-1);
  const a = rows.find((row) => row.name === "A");
  assert.equal(a.status, "skipped");
  assert.match(a.reason, /^reused green of [0-9a-f]{7,}/);
  assert.match(green(p), /Reused green check of/, "the new commit is saved with every lane, reused and run");
});

test("never reuses a lane whose files changed", T, (t) => {
  const p = redOnB(t);
  fixB(p, { "A/input.txt": "changed again" });
  green(p);
  assert.deepEqual(counts(p), [2, 2, 1], "A changed, C did not");
});

test("never reuses a lane whose command or entry changed; a changed command needs approval; env.pass reruns all", T, (t) => {
  const p = redOnB(t);
  fixB(p);
  setConfig(p, (config) => { config.lanes[0].command += " again"; });
  assert.match(red(p), /unapproved/i);
  assert.deepEqual(counts(p), [1, 1, 1], "nothing runs or borrows a green before approval");
  p.config = read(path.join(p.wt, "trickster.config.json"));
  seed(p);
  green(p);
  assert.deepEqual(counts(p), [2, 2, 2], "new command of A runs; a config edit is in every lane key (#737), so B and C run too");
  setConfig(p, (config) => { config.lanes[0].timeoutMinutes = 7; });
  green(p);
  assert.deepEqual(counts(p), [3, 3, 3], "a timeoutMinutes-only change of A reruns every lane: the config is in every key");
  setConfig(p, (config) => { config.env = { pass: ["LANE_REUSE_X"] }; });
  put(p.trust, "approvals.json", JSON.stringify(Object.fromEntries(
    p.config.lanes.flatMap((lane) => [[hashOf(lane.command), true], [keys(lane.command, ["LANE_REUSE_X"])[0], true]]))));
  green(p);
  assert.deepEqual(counts(p), [4, 4, 4], "another env.pass reuses nothing");
});

test("a new lane in the config runs; the config edit is in every lane key (#737), so the green lanes run again", T, (t) => {
  const p = redOnB(t);
  fixB(p, { "D/input.txt": "new" });
  setConfig(p, (config) => { config.lanes.push(laneOf("D")); });
  p.config = read(path.join(p.wt, "trickster.config.json"));
  seed(p);
  green(p);
  assert.deepEqual([...counts(p), count(p, "D")], [2, 2, 2, 1]);
});

test("never reuses on a dirty tree or with --lane or --all", T, (t) => {
  const p = redOnB(t);
  fixB(p);
  put(p.wt, "untracked.txt", "dirty");
  green(p);
  assert.deepEqual(counts(p), [2, 2, 2], "dirty: every lane runs");
  fs.rmSync(path.join(p.wt, "untracked.txt"));
  green(p, ["--lane", "A"]);
  assert.deepEqual(counts(p), [3, 2, 2], "--lane runs the named lane");
  green(p);
  assert.deepEqual(counts(p), [3, 3, 2], "the clean check reuses A and C and runs B");
  green(p, ["--all"]);
  assert.deepEqual(counts(p), [4, 4, 3], "--all runs every lane");
});

test("a red run voids that lane's older green of the same key and no other", T, (t) => {
  const p = three(t);
  green(p);
  put(p.wt, ".trickster-count-failA", "x");
  red(p, ["--all"]);
  fs.rmSync(path.join(p.wt, ".trickster-count-failA"));
  const before = counts(p);
  commit(p, { "notes/A.txt": "unrelated" });
  green(p);
  // B is the fallback lane and notes/ matches no lane, so B runs as well
  assert.deepEqual(counts(p), [before[0] + 1, before[1] + 1, before[2]]);
});

test("never reuses a fallback-selected lane, though its own files did not change", T, (t) => {
  const p = three(t);
  commit(p, { "notes.txt": "one" });
  green(p);
  commit(p, { "notes.txt": "two" });
  green(p);
  assert.deepEqual(counts(p), [1, 2, 1]);
});

test("never saves a lane whose files changed while it ran", T, (t) => {
  const p = three(t, { b: "BROKEN" });
  put(p.wt, ".trickster-count-editC", "x");
  red(p);
  fs.rmSync(path.join(p.wt, ".trickster-count-editC"));
  gitIn(p.wt, "checkout", "--", "C/input.txt");
  fixB(p);
  green(p);
  assert.deepEqual(counts(p), [1, 2, 2], "C runs again, A is reused");
});

test("a version-only commit reuses every lane and still runs local-check; a scripts edit or a lock file reruns them", T, (t) => {
  const localCheck = `${command("lane.js")} L`;
  const pkg = (version, scripts) => JSON.stringify({ version, ...(scripts && { scripts }) });
  const p = three(t, { extra: { prGate: { localCheck } }, base: { "package.json": pkg("1.0.0"), "L/input.txt": "one" } });
  seed(p, [...p.config.lanes.map((lane) => lane.command), localCheck]);
  commit(p, { "package.json": pkg("1.0.1") });
  green(p);
  assert.deepEqual(counts(p), [1, 1, 1]);
  commit(p, { "package.json": pkg("1.0.2") });
  green(p);
  assert.deepEqual(counts(p), [1, 1, 1], "only the version changed");
  assert.equal(count(p, "L"), 2, "local-check has no files: it runs on the new tree");
  commit(p, { "package.json": pkg("1.0.3", { x: "y" }) });
  green(p);
  assert.deepEqual(counts(p), [2, 2, 2], "a scripts edit");
  commit(p, { "package-lock.json": "{}" });
  green(p);
  assert.deepEqual(counts(p), [3, 3, 3], "a lock file");
});

test("laneKey changes with every part of the lane entry, env.pass, its files and a non-string version only", T, (t) => {
  const p = three(t, { base: { "package.json": '{"version":"1.0.0"}', "A/.env.test": "KEY=1" } });
  const { laneKey } = require("../../scripts/ship/status");
  const lane = laneOf("A");
  const key = (entry = lane, pass = []) => laneKey(entry, p.wt, { pass });
  const first = key();
  for (const part of [{ command: "node other.js" }, { files: ["A/**", "B/**"] }, { testGlob: "A/*.test.js" }, { failCount: "x" },
    { timeoutMinutes: 3 }, { cache: true }, { lock: false }, { args: ["x"] }, { input: "x" }, { unknownKey: 1 }])
    assert.notEqual(key({ ...lane, ...part }), first, Object.keys(part)[0]);
  assert.notEqual(key(lane, ["X"]), first, "env.pass");
  put(p.wt, "outside.txt", "x");
  put(p.wt, "package.json", '{"version":"1.0.1"}');
  assert.equal(key(), first, "a file of no lane and the version string do not count");
  put(p.wt, "package.json", '{"version":2}');
  assert.notEqual(key(), first, "a non-string version is hashed as it is");
  put(p.wt, "package.json", '{"version":"1.0.0"}');
  put(p.wt, "A/input.txt", "other");
  assert.notEqual(key(), first, "the lane's file content");
  const before = key();
  commit(p, { "A/.env.test": "KEY=2" });
  assert.notEqual(key(), before, "a changed tracked .env file");
});

test("merge gate: after a red lane the next gate runs only that lane", T, (t) => {
  const p = gating(t);
  p.commit("A/input.txt", "two");
  p.commit("B/input.txt", "BROKEN");
  p.publish();
  assert.equal(p.merge().status, 1);
  assert.deepEqual(p.ran(), ["A", "B"]);
  p.commit("B/input.txt", "fixed");
  p.publish();
  const run = p.merge();
  assert.equal(run.status, 0, p.say(run));
  assert.deepEqual(p.ran(), ["A", "B", "B"]);
});

test("merge gate: a changed lane entry in the head's config selects that lane, run with the base's command", T, (t) => {
  const p = gating(t);
  const config = read(path.join(p.wt, "trickster.config.json"));
  config.lanes.find((lane) => lane.name === "A").command += " head-only";
  p.commit("trickster.config.json", `${JSON.stringify(config, null, 2)}\n`);
  secured(p, { sha: p.publish() });
  const run = p.merge();
  assert.equal(run.status, 0, p.say(run));
  assert.deepEqual(p.ran(), ["A"], "not the fallback lane B");
  assert.doesNotMatch(run.stdout, /head-only/);
});
