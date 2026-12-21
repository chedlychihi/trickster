// Journey lane-parts (docs/specs/fast-tests.md, Spec value 1, #909): `lanes[].parts: <n>` makes the CI plan print one
// name per part (`T.2of3`), and `trickster check --lane T.2of3` runs every third file of the lane's sorted list, from
// the second on. Real CLI in a fixture project (spaces, non-ASCII letters); every test file appends a marker `.ran-<name>`.
// Approval belongs to the whole lane; a part's green is never the lane's green. Value 2 (this repository's numbers) is
// a later PR: nothing here reads trickster.config.json of this repository.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { fixture, check, put, command } = require("../helpers/lanes");
const { ROOT, minimalConfig, gitIn } = require("../helpers/project");

const HEAD = `"${process.execPath}" --test --test-timeout=60000`;
const marker = (name) => `require('node:fs').appendFileSync('.ran-${name}', 'x');\nrequire('node:test')('ok', () => {});\n`;
const red = (name) => `require('node:fs').appendFileSync('.ran-${name}', 'x');\nrequire('node:test')('red', () => { throw new Error('red'); });\n`;
const cli = (p, args) => spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), ...args], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 60000 });
const said = (done) => `${done.stdout}${done.stderr}`;
const ranFiles = (p, names) => names.filter((name) => fs.existsSync(path.join(p.wt, `.ran-${name}`)));
const LETTERS = ["a", "b", "c", "d", "e", "f", "g"];

/** A project with one glob lane T over test/*.test.js (the tracked files `names`), approved WITHOUT parts; `p.parts(n)` then sets them */
function laned(t, names = LETTERS, extra = {}) {
  const lane = { name: "T", command: HEAD, testGlob: "test/*.test.js", files: ["test/**"], cache: true };
  const p = fixture(t, { lanes: [lane, ...(extra.lanes || [])], fallbackLane: "T" });
  put(p.wt, ".gitignore", ".trickster/\n.trickster-count-*\n.ran-*\n");
  for (const name of names) put(p.wt, `test/${name}.test.js`, marker(name));
  gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", "tests");
  for (const one of [lane, ...(extra.lanes || [])]) { const done = cli(p, ["approve", one.name]); assert.equal(done.status, 0, said(done)); }
  p.lane = lane;
  p.parts = (parts, over = {}) => {
    put(p.wt, "trickster.config.json", minimalConfig({ ...p.config, lanes: [{ ...lane, parts, ...over }, ...(extra.lanes || [])] }));
    gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", `parts ${parts}`);
  };
  return p;
}
const planned = (p) => check(p, ["--plan", "--all"]);

test("a lane with 3 parts and 7 files: the plan names three, the three runs together run every file once", { timeout: 120000 }, (t) => {
  const p = laned(t);
  p.parts(3);
  const plan = planned(p);
  assert.equal(plan.status, 0, said(plan));
  assert.equal(plan.stdout.split(/\r?\n/)[0], 'lanes=["T.1of3","T.2of3","T.3of3"]');
  // part i runs every third file of the sorted list, from the i-th on
  const expected = { 1: ["a", "d", "g"], 2: ["b", "e"], 3: ["c", "f"] };
  let before = [];
  for (const i of [1, 2, 3]) {
    const done = check(p, ["--lane", `T.${i}of3`]);
    assert.equal(done.status, 0, said(done));
    const now = ranFiles(p, LETTERS);
    assert.deepEqual(now.filter((name) => !before.includes(name)), expected[i], `part ${i}`);
    before = now;
  }
  assert.deepEqual(before, LETTERS, "every file ran, each in exactly one part");
  for (const name of LETTERS) assert.equal(fs.readFileSync(path.join(p.wt, `.ran-${name}`), "utf8"), "x", `${name} ran once`);
});

test("one part red: its exit code is red, the other parts stay green, and a part's green is never the whole lane's green", { timeout: 120000 }, (t) => {
  const p = laned(t);
  put(p.wt, "test/b.test.js", red("b")); // b is in part 2 of 3
  gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", "b is red");
  p.parts(3);
  const codes = [1, 2, 3].map((i) => check(p, ["--lane", `T.${i}of3`]).status);
  assert.deepEqual(codes, [0, 1, 0]);
  // the green parts 1 and 3 saved no certificate of lane T (nor of a part name)
  const file = path.join(p.trust, "checks.json");
  const saved = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {};
  const entries = [saved, ...Object.values(saved.greens || {}), ...Object.values(saved.laneGreens || {})];
  for (const entry of entries) assert.ok(!(entry.lanes || []).some((name) => name === "T" || /^T\.\d+of\d+$/.test(name)), "a part's green must not be recorded as a lane green");
});

test("an approval of the lane covers its parts; a changed lane command covers none", { timeout: 120000 }, (t) => {
  const p = laned(t);
  p.parts(3); // approved before `parts` existed: parts are no part of the approval
  const covered = check(p, ["--lane", "T.2of3"]);
  assert.equal(covered.status, 0, said(covered));
  assert.doesNotMatch(said(covered), /Unapproved/);
  p.parts(3, { command: `"${process.execPath}" --test --test-timeout=61000` });
  const changed = check(p, ["--lane", "T.1of3"]);
  assert.equal(changed.status, 1, said(changed));
  assert.match(said(changed), /approve T\b/, "the whole lane's command is what is approved");
});

test("parts 0 or 9 is refused naming the key and its range; parts without a testGlob is refused naming parts", { timeout: 120000 }, (t) => {
  for (const parts of [0, 9]) {
    const p = laned(t, ["a", "b"]);
    p.parts(parts);
    const done = check(p, ["--plan", "--all"]);
    assert.notEqual(done.status, 0, `parts ${parts}`);
    assert.match(said(done), /parts[^\n]*integer from 1 to 8/, `parts ${parts}`);
  }
  const p = fixture(t, { lanes: [{ name: "A", command: command("A.js"), files: ["A/**"], cache: true, parts: 2 }], fallbackLane: "A" });
  const done = check(p, ["--plan", "--all"]);
  assert.notEqual(done.status, 0);
  assert.match(said(done), /parts[^\n]*testGlob/);
  assert.doesNotMatch(said(done), /unknown key/);
});

test("5 parts for 2 files make two parts; parts 1 or no parts keep today's name", { timeout: 120000 }, (t) => {
  const p = laned(t, ["a", "b"]);
  p.parts(5);
  const few = planned(p);
  assert.equal(few.status, 0, said(few));
  assert.equal(few.stdout.split(/\r?\n/)[0], 'lanes=["T.1of2","T.2of2"]');
  p.parts(1);
  const one = planned(p);
  assert.equal(one.status, 0, said(one));
  assert.equal(one.stdout.split(/\r?\n/)[0], 'lanes=["T"]');
  const whole = laned(t, ["a", "b"]); // no parts key at all
  assert.equal(planned(whole).stdout.split(/\r?\n/)[0], 'lanes=["T"]');
});

test("a lane really named T.1of2 wins over a part of T", { timeout: 120000 }, (t) => {
  const real = { name: "T.1of2", command: command("A.js"), files: ["A/**"], cache: true };
  const p = laned(t, ["a", "b", "c", "d"], { lanes: [real] });
  p.parts(2);
  const done = check(p, ["--lane", "T.1of2"]);
  assert.equal(done.status, 0, said(done));
  assert.equal(fs.readFileSync(path.join(p.wt, ".trickster-count-A"), "utf8").trim().split("\n").length, 1, "the real lane's command ran");
  assert.deepEqual(ranFiles(p, ["a", "b", "c", "d"]), [], "no test file of lane T ran");
});

test("a file in no part is impossible: for every n from 1 to 8 and every list length, the parts cover each file once", { timeout: 120000 }, (t) => {
  const { loadConfig } = require("../../scripts/lib/config");
  const { makePlan } = require("../../scripts/lanes/plan");
  const { expandLane } = require("../../scripts/lanes/globs");
  const p = laned(t, []);
  p.parts(8);
  const config = loadConfig(p.wt);
  const all = [];
  for (let length = 1; length <= 10; length += 1) {
    const name = `f${String(length).padStart(2, "0")}`;
    all.push(`test/${name}.test.js`);
    put(p.wt, all.at(-1), marker(name));
    gitIn(p.wt, "add", "-A"); // expandLane reads the index
    for (let n = 1; n <= 8; n += 1) {
      const used = Math.min(n, length); // more parts than files: as many parts as files
      const cfg = { ...config, lanes: config.lanes.map((lane) => ({ ...lane, parts: n })) };
      const got = [];
      for (let i = 1; i <= used; i += 1) {
        const picked = makePlan(cfg, [], { lane: used === 1 ? "T" : `T.${i}of${used}` }).lanes;
        assert.equal(picked.length, 1, `length ${length}, n ${n}, part ${i}`);
        got.push(...expandLane(p.wt, picked[0]).args.filter((arg) => arg.endsWith(".test.js")));
      }
      assert.deepEqual([...got].sort(), all, `length ${length}, n ${n}: every file in exactly one part`);
    }
  }
});
