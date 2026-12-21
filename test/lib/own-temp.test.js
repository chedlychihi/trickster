// Journey own-temp (#920, docs/specs/own-cleanup.md values 7 and 8, journey "own-temp"): real children and the real `trickster cleanup`.
// The interface is the comment block at the top of test/unit/own-temp.test.js. A spawned bin/trickster.js runs with
// `--require test/helpers/own-temp-root.js` (test/helpers/own-temp.js `bin`): the root is the test's, never the owner's real ~/.trickster.
// The sweep prints one more line, `temp folders: <n> removed, <n> kept`, in the form of the other kinds.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { project } = require("../helpers/project");
const { scene, freePid, link, same, startOf, own } = require("../helpers/own-temp");

const LINE = (n) => new RegExp(`^temp folders: ${n} removed, \\d+ kept$`, "m");
const said = (run) => `${run.stdout}${run.stderr}`;

test("a killed run's folder goes at the next sweep; a live one stays; a pid used again goes; links are not followed; other names stay", { timeout: 120000 }, async (t) => {
  const p = project(t), s = scene(t);
  const live = await s.start("wait", p.main), killed = await s.start("wait", p.main);
  await killed.kill();
  assert.ok(fs.existsSync(killed.info.dir), "a killed run leaves its folder, with its name on it");
  const keyDir = path.dirname(live.info.dir);
  assert.equal(keyDir, path.join(s.root, own().keyOf(p.main)));
  const reused = s.make(own().keyOf(p.main), `${live.info.pid}-${startOf(live.info.dir) - 86400000}`); // the live pid, started another day
  const target = path.join(s.base, "target é");
  fs.mkdirSync(target); fs.writeFileSync(path.join(target, "keep.txt"), "keep");
  const withLink = s.make("0f0f0f0f", `${freePid()}-1760000000000`);
  link(target, path.join(withLink, "link é"));
  const emptyKey = path.join(s.root, "1e1e1e1e"), loose = path.join(s.root, "not a key é"), stray = path.join(keyDir, "my notes é");
  for (const dir of [emptyKey, loose, stray]) fs.mkdirSync(dir);
  fs.writeFileSync(path.join(stray, "a.txt"), "x");
  const run = s.bin(["cleanup"], { cwd: p.main });
  assert.equal(run.status, 0, said(run));
  assert.match(run.stdout, LINE(4), "the killed run, the reused pid, the one with a link, the empty key folder");
  assert.deepEqual([killed.info.dir, reused, withLink, emptyKey].map(fs.existsSync), [false, false, false, false]);
  assert.equal(fs.readFileSync(path.join(target, "keep.txt"), "utf8"), "keep", "the link went, its target stayed");
  assert.ok(fs.existsSync(live.info.dir), "a running process's folder stays");
  assert.deepEqual([loose, stray].map(fs.existsSync), [true, true], "another name under the root is never removed");
  await live.kill();
});

test("`trickster cleanup --dry-run` names what would go and removes nothing", { timeout: 120000 }, async (t) => {
  const p = project(t), s = scene(t);
  const killed = await s.start("wait", p.main);
  await killed.kill();
  const empty = path.join(s.root, "1e1e1e1e");
  fs.mkdirSync(empty);
  const run = s.bin(["cleanup", "--dry-run"], { cwd: p.main });
  assert.equal(run.status, 0, said(run));
  assert.match(run.stdout, LINE(2));
  assert.deepEqual([killed.info.dir, empty].map(fs.existsSync), [true, true]);
});

test("a run that ends leaves no folder: the child's, a child's of a child (it uses its starter's), and after an error", { timeout: 120000 }, async (t) => {
  const p = project(t), s = scene(t);
  const ended = await s.start("end", p.main), threw = await s.start("throw", p.main);
  assert.equal(ended.code, 0);
  assert.notEqual(threw.code, 0, "the error still ends the process with a failure");
  assert.equal(ended.info.tmp, ended.info.dir, "os.tmpdir() follows");
  const nested = await s.start("nested", p.main);
  const [outer, both] = nested.lines;
  assert.equal(both.inner.dir, outer.dir, "a trickster started by another one uses its starter's folder");
  assert.equal(both.inner.owned, false);
  assert.equal(both.stillThere, true, "the inner one ending did not remove the starter's folder");
  assert.deepEqual([ended.info.dir, threw.info.dir, outer.dir].map(fs.existsSync), [false, false, false]);
  assert.deepEqual(s.runs(), []);
});

test("bin/trickster.js: a command's folder is made under the root while it runs and is gone after it, also after an error", { timeout: 120000 }, (t) => {
  const p = project(t), s = scene(t);
  const done = s.bin(["doctor"], { cwd: p.main });
  const seen = s.seen();
  assert.ok(seen, `the preload logged: ${said(done)}`);
  assert.equal(path.basename(path.dirname(seen.temp)), own().keyOf(p.main));
  assert.ok(same(path.dirname(path.dirname(seen.temp)), s.root), "TEMP was a folder under the root");
  assert.equal(seen.there, true);
  assert.equal(seen.tmpdir, seen.temp);
  assert.doesNotMatch(said(done), /own temp root/, "a usable root says nothing");
  assert.deepEqual(s.runs(), [], "nothing left after the command");
  const failed = s.bin(["cleanup", "--bogus"], { cwd: p.main });
  assert.notEqual(failed.status, 0);
  assert.ok(s.seen().there, "it had a folder while it ran");
  assert.deepEqual(s.runs(), [], "nothing left after the error");
});

test("`trickster hook`, `--version` and `--help` make no folder: TEMP stays the system's", { timeout: 120000 }, (t) => {
  const p = project(t), s = scene(t);
  for (const args of [["hook", "agents-status"], ["--version"], ["--help"]]) {
    const run = s.bin(args, { cwd: p.main, input: JSON.stringify({ hook_event_name: "Nothing", cwd: p.main }) });
    assert.ok(s.seen(), `${args.join(" ")}: the preload logged: ${said(run)}`);
    assert.ok(same(s.seen().temp, s.system), `${args.join(" ")}: TEMP is the system's`);
    assert.equal(s.seen().run, null, args.join(" "));
  }
  assert.equal(fs.existsSync(s.root), false, "no root folder was made either");
});

for (const [name, where] of [["cannot be made", (s) => path.join(s.base, "a file", "root")], ["lies inside a git repository", (s, p) => path.join(p.main, "own root")]]) {
  test(`the root ${name}: the command works with the system's folder and \`trickster doctor\` says it in one line`, { timeout: 120000 }, (t) => {
    const p = project(t), s = scene(t);
    fs.writeFileSync(path.join(s.base, "a file"), "x");
    const root = where(s, p);
    const sweep = s.bin(["cleanup", "--dry-run"], { cwd: p.main, root });
    assert.equal(sweep.status, 0, said(sweep));
    assert.match(sweep.stdout, /^worktrees: /m, "the command did its work");
    assert.ok(same(s.seen().temp, s.system), "the system's temp folder, as today");
    const doctor = s.bin(["doctor"], { cwd: p.main, root });
    const lines = doctor.stdout.split(/\r?\n/).filter((line) => /own temp root/i.test(line));
    assert.equal(lines.length, 1, doctor.stdout);
    assert.match(lines[0], /own temp root unusable \(.+\): the system's temp folder is used/);
    assert.equal(fs.existsSync(path.join(p.main, "own root")), false, "nothing made inside the repository");
  });
}
