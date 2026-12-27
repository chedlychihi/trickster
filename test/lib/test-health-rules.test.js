// #704 (docs/specs/test-health.md, values 3, 5, 9): which runs write history, what counts as flaky, tests.onFinding.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const H = require("../helpers/test-health");
const { check, put } = require("../helpers/lanes");
const { A, green, red, report, fails, passes, records, finding, found, ideas, output, lines } = H;
const LONG = { timeout: 300000 };

test("red then green with changed content is not flaky", LONG, (t) => {
  const p = H.junitProject(t);
  red(report(p, fails()));
  H.commit(p, { [A]: "// fixed\n" });
  const fixed = green(report(p, passes()));
  assert.deepEqual(finding(fixed, A, "flaky"), []);
  assert.deepEqual(ideas(p), []);
  assert.equal(records(p, A).length, 2, "both runs kept");
  const [before, after] = records(p, A);
  assert.notEqual(after.fingerprint, before.fingerprint);
});

test('tests.onFinding "report" prints the finding and files no story', LONG, (t) => {
  const p = H.junitProject(t, { tests: { onFinding: "report" } });
  red(report(p, fails()));
  const second = green(report(p, passes()));
  assert.equal(finding(second, A, "flaky").length, 1, output(second));
  assert.deepEqual(ideas(p), []);
  red(report(p, fails()));
  const again = green(report(p, passes()));
  assert.deepEqual(finding(again, A, "flaky"), [], "a reported finding is not said again");
});

test('tests.onFinding "off" prints and files nothing, and still keeps the history', LONG, (t) => {
  const p = H.junitProject(t, { tests: { onFinding: "off" } });
  red(report(p, fails()));
  const second = green(report(p, passes()));
  assert.deepEqual(finding(second, A, "flaky"), []);
  assert.deepEqual(ideas(p), []);
  assert.deepEqual(records(p, A).map((one) => one.ok), [false, true]);
});

for (const flag of ["--all", "--no-post"]) {
  test(`check ${flag} writes no history`, LONG, (t) => {
    const p = H.junitProject(t);
    green(report(p, passes()));
    H.commit(p, { [A]: "// next\n" });
    const args = flag === "--all" ? ["--all"] : ["--no-post", "--lane", "J"];
    green(report(p, passes(), { args }));
    assert.equal(records(p, A).length, 1);
  });
}

test("a cached lane and a reused green record nothing", LONG, (t) => {
  const p = H.junitProject(t, { cache: true });
  green(report(p, passes(), { args: [] }));
  assert.equal(records(p, A).length, 1);
  const reused = green(report(p, passes(), { args: [] }));
  assert.match(reused.stdout, /reused/i);
  const cached = green(report(p, passes()));
  assert.match(cached.stdout, /cached/i);
  assert.equal(records(p, A).length, 1);
});

test("a run that changed the content records nothing", LONG, (t) => {
  const p = H.junitProject(t);
  put(p.wt, "dirty.txt", "dirty before the run: the lane rewrites it, which the check allows");
  green(report(p, { ...passes(), touch: "dirty.txt" }));
  assert.equal(records(p, A).length, 0);
  green(report(p, passes()));
  assert.equal(records(p, A).length, 1);
});

test("a CPU-capped run records pass or fail and no time", LONG, (t) => {
  const p = H.junitProject(t);
  const fake = path.join(__dirname, "..", "helpers", "fake-cpu.js");
  // the fake setter stands in for the affinity call: the machine's affinity is never set
  const env = { NODE_OPTIONS: `--require "${fake.replace(/\\/g, "/")}"`, FAKE_CPUS: "2/20", TRICKSTER_AFFINITY: fake,
    FAKE_AFFINITY_LOG: path.join(p.dir, "affinity.jsonl") };
  green(report(p, passes(), { env }));
  const [one] = records(p, A);
  assert.equal(one?.ok, true, JSON.stringify(one));
  assert.ok(typeof one.ms !== "number", `no time: ${one.ms}`);
});

test("a link as the history file is refused: said once, not written through, check green", LONG, (t) => {
  const p = H.junitProject(t);
  green(report(p, passes()));
  const file = records(p, A)[0]?.source;
  assert.ok(file, "a history file in the trust folder");
  const target = path.join(p.dir, "planted history.json");
  fs.renameSync(file, target);
  try { fs.symlinkSync(target, file); } catch { t.skip("this OS refuses file links here"); return; }
  const text = fs.readFileSync(target, "utf8");
  const run = green(report(p, passes()));
  assert.equal(lines(run, /history/i).length, 1, output(run));
  assert.equal(fs.readFileSync(target, "utf8"), text);
  assert.ok(fs.lstatSync(file).isSymbolicLink(), "left as it is");
});

test("a node lane records a failed file as failed and the others as passed", LONG, (t) => {
  const lane = { name: "T", command: `"${process.execPath}" --test ${A} ${H.B}`, files: ["test/**"], cache: false };
  const p = H.lanesProject(t, lane, { [A]: "require('node:test')('a', () => { throw new Error('no'); });\n", [H.B]: "require('node:test')('b', () => {});\n" });
  red(check(p, ["--lane", "T"]));
  assert.deepEqual(records(p, A).map((one) => one.ok), [false]);
  assert.deepEqual(records(p, H.B).map((one) => one.ok), [true]);
  assert.equal(typeof records(p, H.B)[0].ms, "number");
});

test("a broken history file never turns the check red", LONG, (t) => {
  const p = H.junitProject(t);
  green(report(p, passes()));
  const file = records(p, A)[0]?.source;
  assert.ok(file, "a history file in the trust folder");
  put(path.dirname(file), path.basename(file), "{ not json");
  green(report(p, passes()));
  assert.equal(records(p, A).length, 1, "a new history");
  assert.deepEqual(ideas(p), []);
});

// #1274 part C (docs/specs/moving-project.md value 9): more than 5 files flaky from one red run are one note
test("more than 5 flaky files of one red run make one note; one that turns red alone later gets its own", LONG, (t) => {
  const files = [1, 2, 3, 4, 5, 6].map((n) => `test/f${n}.test.js`);
  const turn = (some) => {
    const p = H.junitProject(t);
    H.commit(p, Object.fromEntries(files.map((file) => [file, "// f\n"])));
    red(report(p, { cases: some.map((file) => ({ file, fail: true })) }));
    green(report(p, { cases: some.map((file) => ({ file })) }));
    return p;
  };
  assert.equal(ideas(turn(files.slice(0, 5))).length, 5, "5 files: a note each");
  const p = turn(files);
  const [note, ...rest] = ideas(p);
  assert.equal(note.title, "flaky: whole run of lane J");
  assert.deepEqual(rest, []);
  for (const file of files) assert.ok(note.details.includes(file), `${file} in ${note.details}`);
  assert.match(note.details, /\b6\b/);
  red(report(p, fails(files[0])));
  green(report(p, passes(files[0])));
  assert.deepEqual(ideas(p).map((one) => one.title).sort(), [`flaky: ${files[0]}`, "flaky: whole run of lane J"].sort());
});
