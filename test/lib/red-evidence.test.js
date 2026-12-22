// Story #703 (docs/specs/red-evidence.md, Test plan 1-3): every red leaves its evidence. The reporter that keeps each failed
// test file's own output (scripts/lanes/file-fails.js), its reader `readFails`, and the writer `saveRedLanes` (scripts/lib/causes.js).
// Choices of this test (the spec leaves them open), also listed in the hand-off:
// - scripts/lanes/file-fails.js exports { readFails }; `timesSetup(env)` returns `failsFile` beside `file`;
//   `readFails(setup, root)` is called before `readTimes` (which removes the folder) and returns
//   [{ file (relative, forward slashes), tests: [{ name, error }], output (that file's stdout + stderr) }], [] for no data.
// - a lane result's `failed` is that list; saveRedLanes(root, entry, reds, { err }) returns saveCause's { file, line } or null;
//   `root` is a project folder whose `.git/trickster` is the trust folder (causeTrust).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT } = require("../helpers/project");

const lanes = (name) => require(path.join(ROOT, "scripts", "lanes", name));
const FAILS = path.join(ROOT, "scripts", "lanes", "file-fails.js");
const causes = () => require(path.join(ROOT, "scripts", "lib", "causes.js"));

function folder(t, name = "trickster red é ") {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), name));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }); } catch { /* left in temp */ } });
  return dir;
}
const write = (root, file, text) => { fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true }); fs.writeFileSync(path.join(root, file), text); };

test("the reporter keeps the failed files with their own output; a passing file is dropped", (t) => {
  assert.ok(fs.existsSync(FAILS), "scripts/lanes/file-fails.js is missing (value 3 is not built)");
  const root = folder(t);
  write(root, "test/a.test.js", `const test = require("node:test");
test("cart total é", () => { console.log("OUT-A own line"); throw new Error("boom-A é"); });\n`);
  write(root, "test/b.test.js", `require("node:test")("passes", () => { console.log("OUT-B other line"); });\n`);
  write(root, "test/c.test.js", "this is not javascript (\n");
  const { timesSetup } = lanes("slowest");
  const setup = timesSetup({ ...process.env });
  t.after(() => { try { fs.rmSync(setup.folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }); } catch { /* left in temp */ } });
  const run = spawnSync(process.execPath, ["--test", "--test-timeout=60000", "test/a.test.js", "test/b.test.js", "test/c.test.js"], {
    cwd: root, env: setup.env, encoding: "utf8", windowsHide: true, timeout: 120000 });
  assert.equal(run.status, 1, run.stdout + run.stderr);
  const failed = lanes("file-fails").readFails(setup, root);
  assert.equal(failed.length, 2, `two failed files (a, c); none means this Node's test events carry no \`file\` (${process.version}): ${JSON.stringify(failed)}`);
  const byFile = Object.fromEntries(failed.map((one) => [one.file, one]));
  assert.deepEqual(Object.keys(byFile).sort(), ["test/a.test.js", "test/c.test.js"]);
  assert.deepEqual(byFile["test/a.test.js"].tests.map((one) => one.name), ["cart total é"]);
  assert.match(byFile["test/a.test.js"].tests[0].error, /boom-A é/);
  assert.match(byFile["test/a.test.js"].output, /OUT-A own line/);
  assert.doesNotMatch(byFile["test/a.test.js"].output, /OUT-B/);
  assert.ok(byFile["test/c.test.js"].tests.length >= 1 && byFile["test/c.test.js"].tests[0].name, "the syntax error file is listed with the name node gives it");
});

test("readFails on a broken line, an empty file and a missing file returns the whole lines or [], never throws", (t) => {
  assert.ok(fs.existsSync(FAILS), "scripts/lanes/file-fails.js is missing (value 3 is not built)");
  const { readFails } = lanes("file-fails");
  const root = folder(t);
  const mk = (text) => { const dir = folder(t, "trickster fails é "); const failsFile = path.join(dir, "fails.jsonl"); if (text !== null) fs.writeFileSync(failsFile, text); return { folder: dir, file: path.join(dir, "times.json"), failsFile }; };
  const good = JSON.stringify({ type: "test:fail", file: path.join(root, "test", "g.test.js"), name: "g", message: "bad" });
  const lines = readFails(mk(`${good}\n{"type":"test:fail","fi\n`), root);
  assert.deepEqual(lines.map((one) => one.file), ["test/g.test.js"], "the whole line is kept, the broken one skipped");
  assert.deepEqual(readFails(mk(""), root), []);
  assert.deepEqual(readFails(mk(null), root), []);
});

test("relativeFile names a file that is gone relative to a root reached by another name (#776: 8.3 TEMP)", (t) => {
  const dir = folder(t);
  fs.mkdirSync(path.join(dir, "real"));
  const link = path.join(dir, "link");
  fs.symlinkSync(path.join(dir, "real"), link, "junction");
  assert.equal(lanes("slowest").relativeFile(link, path.join(link, "test", "gone.test.js")), "test/gone.test.js");
});

test("failing drops the exact line `failing tests:` of the spec reporter's summary", () => {
  const { failing } = require(path.join(ROOT, "scripts", "lib", "failing-tests.js"));
  assert.deepEqual(failing("✖ failing tests:\n✖ a (1ms)"), ["a"]);
});

// ---- saveRedLanes ----
const SECRET = ["https://u:", "SECRET", "@h/x"].join("");
function project(t) {
  const root = folder(t);
  fs.mkdirSync(path.join(root, ".git"));
  const trust = path.join(root, ".git", "trickster");
  const saved = () => (fs.existsSync(path.join(trust, "causes")) ? fs.readdirSync(path.join(trust, "causes")).filter((n) => n.endsWith(".json")) : []);
  const record = (at = 0) => JSON.parse(fs.readFileSync(path.join(trust, "causes", saved()[at]), "utf8"));
  const log = (r) => fs.readFileSync(path.join(trust, "causes", r.output), "utf8");
  const all = () => fs.readdirSync(path.join(trust, "causes")).map((n) => fs.readFileSync(path.join(trust, "causes", n), "latin1")).join("\n");
  return { root, trust, saved, record, log, all };
}
const file = (name, extra = {}) => ({ file: name, tests: [{ name: `${name} fails`, error: `error of ${name}` }], output: `output of ${name}`, ...extra });
const red = (name, extra = {}) => ({ name, command: `node --test ${name}`, code: 1, reason: "", output: `lane ${name} output`, ...extra });
const ENTRY = { command: "check", story: 703, pr: null, head: "abc1234" };

test("saveRedLanes: two lanes make one record with lanes, the joined reason and both log headers", (t) => {
  const p = project(t);
  const saved = causes().saveRedLanes(p.root, ENTRY, [red("A", { failed: [file("test/a.test.js")] }), red("B", { output: "✖ plain b (2ms)\n" })]);
  assert.match(saved.line, /^cause: lane A, B failed \(.+\)$/);
  assert.equal(p.saved().length, 1);
  const r = p.record();
  assert.equal(r.reason, "lane A, B failed");
  assert.equal(r.head, "abc1234");
  assert.deepEqual(r.lanes[0], { lane: "A", command: "node --test A", exit: 1, timeout: false, complete: true, files: [{ file: "test/a.test.js", tests: ["test/a.test.js fails"] }] });
  assert.equal(r.lanes[1].lane, "B");
  assert.equal(r.lanes[1].complete, false, "a lane with no failed file is not complete");
  assert.deepEqual(r.failing, ["test/a.test.js fails", "plain b"], "a lane without failed falls back to failing(output)");
  const log = p.log(r);
  assert.match(log, /^== lane A exit 1 ==$/m);
  assert.match(log, /^== lane B exit 1 ==$/m);
  assert.match(log, /^-- test\/a\.test\.js --$/m);
  assert.match(log, /error of test\/a\.test\.js/);
  assert.ok(log.indexOf("== lane A") < log.indexOf("== lane B"), "lane order");
});

test("saveRedLanes keeps the last 6000 bytes of a file's output; a lane command is cut at 300 characters", (t) => {
  const p = project(t);
  causes().saveRedLanes(p.root, ENTRY, [red("A", { command: "c".repeat(400), failed: [file("test/a.test.js", { output: `${"H".repeat(14000)}${"T".repeat(6000)}` })] })]);
  const r = p.record(), log = p.log(r);
  assert.ok(log.includes("T".repeat(6000)));
  assert.ok(!log.includes("H".repeat(200)), "the first 14000 bytes are dropped");
  assert.equal(r.lanes[0].command.length, 300);
});

test("saveRedLanes: 12 failed files list 12 and write 10 sections; 51 files list 50 and are not complete; 11 names keep 10", (t) => {
  const p = project(t);
  const twelve = Array.from({ length: 12 }, (_, i) => file(`test/f${i}.test.js`));
  causes().saveRedLanes(p.root, ENTRY, [red("A", { failed: twelve })]);
  assert.equal(p.record().lanes[0].files.length, 12);
  assert.equal([...p.log(p.record()).matchAll(/^-- test\/f\d+\.test\.js --$/gm)].length, 10, "ten files carry output");
  const q = project(t);
  const many = Array.from({ length: 51 }, (_, i) => file(`test/m${i}.test.js`));
  causes().saveRedLanes(q.root, ENTRY, [red("A", { failed: many })]);
  assert.equal(q.record().lanes[0].files.length, 50);
  assert.equal(q.record().lanes[0].complete, false);
  const n = project(t);
  const names = { file: "test/n.test.js", output: "", tests: Array.from({ length: 11 }, (_, i) => ({ name: `${i}${"n".repeat(400)}`, error: "e" })) };
  causes().saveRedLanes(n.root, ENTRY, [red("A", { failed: [names] })]);
  const listed = n.record().lanes[0].files[0].tests;
  assert.equal(listed.length, 10);
  assert.ok(listed.every((name) => name.length <= 300));
  assert.equal(n.record().lanes[0].complete, false, "a cut list is not complete");
});

test("saveRedLanes: a timeout lane has timeout true, is not complete and keeps its last 16000 bytes", (t) => {
  const p = project(t);
  causes().saveRedLanes(p.root, ENTRY, [red("A", { code: null, reason: "timeout", output: `${"H".repeat(20000)}${"T".repeat(16000)}`, failed: [file("test/a.test.js")] })]);
  const r = p.record(), log = p.log(r);
  assert.equal(r.lanes[0].timeout, true);
  assert.equal(r.lanes[0].exit, null);
  assert.equal(r.lanes[0].complete, false);
  assert.ok(log.includes("T".repeat(16000)));
  assert.ok(!log.includes("H".repeat(200)));
});

test("saveRedLanes scrubs secrets and ANSI from every part, and never throws on an unwritable trust", (t) => {
  const p = project(t);
  const dirty = `${SECRET}\nAuthorization: Bearer SECRET2\n\u001b[2Jcleared`;
  causes().saveRedLanes(p.root, ENTRY, [red("A", { output: dirty, failed: [file("test/a.test.js", { output: dirty, tests: [{ name: "n SECRET", error: dirty }] })] })]);
  const all = p.all();
  for (const word of ["SECRET", "SECRET2", "Bearer"]) assert.ok(!all.includes(word), `${word} saved`);
  assert.ok(!/\u001b/.test(all), "ANSI stored clean");
  const q = project(t);
  fs.mkdirSync(q.trust, { recursive: true });
  fs.writeFileSync(path.join(q.trust, "causes"), "a file");
  const errors = [];
  assert.equal(causes().saveRedLanes(q.root, ENTRY, [red("A")], { err: (line) => errors.push(line) }), null);
  assert.deepEqual(errors, ["cause: could not save the cause record"]);
});
