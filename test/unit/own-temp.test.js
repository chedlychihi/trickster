// #920, part 4 of #877 (docs/specs/own-cleanup.md values 7 and 8): trickster's own temp folders. The rules, as unit tests.
// INTERFACE of the new scripts/lib/own-temp.js, chosen by these tests (the builder follows it; the spec leaves the shape):
//   rootOf()            the root: the one useRoot gave, else <os.userInfo().homedir>/.trickster/tmp (the REAL home, also when HOME and USERPROFILE are faked)
//                       In a GitHub job (GITHUB_ACTIONS is "true") it is <RUNNER_TEMP>/trickster (#1276): a Windows runner's home is on a slow disk.
//   useRoot(dir|null)   the only other way to take another root, in-process: no other variable, setting, command word or file outside a test reaches it.
//                       A spawned bin/trickster.js in a test is kept out of the real home by `node --require test/helpers/own-temp-root.js`,
//                       whose first line calls useRoot (test/helpers/own-temp.js `bin`). A test never starts bin/trickster.js without it.
//   keyOf(main)         8 hex characters of the real main path (fs.realpathSync.native), lower case on Windows
//   begin({ main, env = process.env, shortTemp = false })  → { dir, owned, why, end() }. Makes <rootOf()>/<keyOf(main)>/<pid>-<start>, the start the
//                       process's own, in epoch ms, from the clock (Date.now() - process.uptime() * 1000). Sets TEMP, TMP and TMPDIR of `env` to it
//                       (shortTemp, on win32: its 8.3 short form, as lanes/short-temp.js gives) and keeps the old values as JSON in
//                       env.TRICKSTER_SYSTEM_TEMP ({ TEMP, TMP, TMPDIR }, a name only when it was set); env.TRICKSTER_RUN_TEMP = dir.
//                       end() (also by itself at process exit, also after an error) removes dir: retries, never throws. When env.TRICKSTER_RUN_TEMP
//                       names an existing folder, that is the starter's: owned false, same dir, nothing set, end() does nothing.
//                       The root cannot be made (mkdir fails) or lies inside a git repository (checked once): dir null, why = the reason,
//                       env untouched (the system's folder, as today).
//   problem()           the one line `trickster doctor` prints for that: `own temp root unusable (<why>): the system's temp folder is used`,
//                       null when the last begin made its folder
//   sweep({ dry = false, processes })  → { removed, kept: [[what, reason]] } (the shape of scripts/story/cleanup.js; `temp folders` is its seventh
//                       kind). SYNC. `processes()` → Map(pid → start ms | null): the one process list of the sweep (default: read from the OS);
//                       a pid not in it is gone, a null start is unreadable. In the root, a folder `<key>/<pid>-<start>` goes when its pid is gone or
//                       the listed start is more than 2 s later than its own (the pid is used again); stays when not, or unreadable. Links are removed, never followed;
//                       other names stay; an empty key folder (8 hex) goes, also one the sweep emptied; `removed`
//                       counts the run folders and the key folders empty before the sweep (not one the sweep emptied itself), so a dry run counts
//                       the same; dry: removes nothing.
//   backgroundEnv(env)  (scripts/lib/background.js) also puts the system's temp values back from TRICKSTER_SYSTEM_TEMP and drops
//                       TRICKSTER_RUN_TEMP and TRICKSTER_SYSTEM_TEMP.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { project, ROOT } = require("../helpers/project");
const { scene, link, same, startOf, freePid, own } = require("../helpers/own-temp");
delete process.env.GITHUB_ACTIONS; // these are the rules outside a GitHub job; inside one: own-temp-github.test.js

/** a scene whose root is the module's root for this test */
function rooted(t) {
  const s = scene(t);
  own().useRoot(s.root);
  t.after(() => own().useRoot(null));
  return s;
}
const sys = (s) => ({ TEMP: s.system, TMP: s.system, TMPDIR: s.system, PATH: "x" });
const MS = /^\d+-\d{13}$/;

test("the root is under the real home, also when HOME and USERPROFILE are faked; useRoot is the only other way", { timeout: 120000 }, (t) => {
  const fake = fs.mkdtempSync(path.join(os.tmpdir(), "fake home é "));
  const before = { HOME: process.env.HOME, USERPROFILE: process.env.USERPROFILE };
  t.after(() => { Object.assign(process.env, before); fs.rmSync(fake, { recursive: true, force: true, maxRetries: 5 }); own().useRoot(null); });
  process.env.HOME = fake; process.env.USERPROFILE = fake;
  own().useRoot(null);
  assert.equal(own().rootOf(), path.join(os.userInfo().homedir, ".trickster", "tmp"));
  assert.ok(!own().rootOf().startsWith(fake), "never the faked home");
  own().useRoot(path.join(fake, "other"));
  assert.equal(own().rootOf(), path.join(fake, "other"));
  own().useRoot(null);
  assert.equal(own().rootOf(), path.join(os.userInfo().homedir, ".trickster", "tmp"));
});

test("keyOf: 8 hex characters; two folders with the same name in different places have different keys", { timeout: 120000 }, (t) => {
  const s = scene(t);
  const a = path.join(s.base, "one", "my project é"), b = path.join(s.base, "two", "my project é");
  fs.mkdirSync(a, { recursive: true }); fs.mkdirSync(b, { recursive: true });
  assert.match(own().keyOf(a), /^[0-9a-f]{8}$/);
  assert.equal(own().keyOf(a), own().keyOf(a));
  assert.notEqual(own().keyOf(a), own().keyOf(b));
});

test("keyOf: a folder by its 8.3 name, in another case, or through a junction has the one key", { timeout: 120000 }, (t) => {
  const s = scene(t);
  const dir = path.join(s.base, "my project é");
  fs.mkdirSync(dir);
  const through = path.join(s.base, "through é");
  link(dir, through);
  assert.equal(own().keyOf(through), own().keyOf(dir), "a link");
  if (process.platform !== "win32") return;
  assert.equal(own().keyOf(dir.toUpperCase()), own().keyOf(dir), "another case (Windows compares paths without case)");
  const short = require(path.join(ROOT, "scripts", "lanes", "short-temp")).shortTempEnv({ TEMP: dir }, { platform: "win32", log() {} }).TEMP;
  if (short === dir) t.diagnostic("no 8.3 name on this volume"); else assert.equal(own().keyOf(short), own().keyOf(dir), "the 8.3 name");
});

test("begin: the folder is <root>/<key>/<pid>-<start from the clock>, TEMP, TMP and TMPDIR follow, end removes it and says nothing twice", { timeout: 120000 }, (t) => {
  const s = rooted(t);
  const env = sys(s), main = path.join(s.base, "my project é");
  fs.mkdirSync(main);
  const run = own().begin({ main, env });
  t.after(() => run.end());
  assert.equal(run.owned, true);
  assert.equal(path.dirname(run.dir), path.join(s.root, own().keyOf(main)));
  assert.match(path.basename(run.dir), MS);
  assert.equal(Number(path.basename(run.dir).split("-")[0]), process.pid);
  assert.ok(Math.abs(startOf(run.dir) - (Date.now() - process.uptime() * 1000)) < 5000, "the start is this process's own, from the clock");
  assert.ok(fs.statSync(run.dir).isDirectory());
  for (const name of ["TEMP", "TMP", "TMPDIR"]) assert.equal(env[name], run.dir, name);
  assert.equal(env.TRICKSTER_RUN_TEMP, run.dir);
  assert.deepEqual(JSON.parse(env.TRICKSTER_SYSTEM_TEMP), { TEMP: s.system, TMP: s.system, TMPDIR: s.system });
  assert.equal(env.PATH, "x");
  run.end(); run.end();
  assert.equal(fs.existsSync(run.dir), false);
  assert.equal(own().problem(), null);
});

test("begin with shortTemp: the short form of the new folder on Windows, the folder itself elsewhere", { timeout: 120000 }, (t) => {
  const s = rooted(t);
  const env = sys(s);
  const run = own().begin({ main: s.base, env, shortTemp: true });
  t.after(() => run.end());
  assert.ok(same(env.TEMP, run.dir));
  assert.equal(env.TMP, env.TEMP);
  if (process.platform !== "win32") return assert.equal(env.TEMP, run.dir);
  const wanted = require(path.join(ROOT, "scripts", "lanes", "short-temp")).shortTempEnv({ TEMP: run.dir }, { platform: "win32", log() {} }).TEMP;
  assert.equal(env.TEMP, wanted);
});

test("begin under a starter's folder uses it: same folder, owned false, nothing made, its end leaves it; a missing one is not a starter's", { timeout: 120000 }, (t) => {
  const s = rooted(t);
  const starter = { ...sys(s) }, main = s.base;
  const first = own().begin({ main, env: starter });
  t.after(() => first.end());
  const before = s.runs();
  const inner = own().begin({ main, env: { ...starter } });
  assert.equal(inner.owned, false);
  assert.equal(inner.dir, first.dir);
  assert.deepEqual(s.runs(), before, "no second folder");
  inner.end();
  assert.ok(fs.existsSync(first.dir), "the starter's folder stays");
  const gone = { ...sys(s), TRICKSTER_RUN_TEMP: path.join(s.base, "no such folder") };
  const lost = own().begin({ main, env: gone });
  t.after(() => lost.end());
  assert.equal(lost.owned, true);
  assert.equal(gone.TRICKSTER_RUN_TEMP, lost.dir, "its own folder, made and named");
  assert.ok(fs.statSync(lost.dir).isDirectory());
});

test("the root cannot be made: no folder, the environment untouched, one doctor line with the reason", { timeout: 120000 }, (t) => {
  const s = scene(t);
  const file = path.join(s.base, "a file");
  fs.writeFileSync(file, "x");
  own().useRoot(path.join(file, "root"));
  t.after(() => own().useRoot(null));
  const env = sys(s), kept = { ...env };
  const run = own().begin({ main: s.base, env });
  assert.equal(run.dir, null);
  assert.ok(run.why, "the reason");
  assert.deepEqual(env, kept);
  assert.match(own().problem(), /^own temp root unusable \(.+\): the system's temp folder is used$/);
});

test("a root inside a git repository: the system's folder, one doctor line; outside one it works again", { timeout: 120000 }, (t) => {
  const p = project(t), s = scene(t);
  own().useRoot(path.join(p.main, "own root"));
  t.after(() => own().useRoot(null));
  const env = sys(s), kept = { ...env };
  const run = own().begin({ main: p.main, env });
  assert.equal(run.dir, null);
  assert.match(run.why, /git/i);
  assert.deepEqual(env, kept);
  assert.equal(fs.existsSync(path.join(p.main, "own root")), false, "nothing made inside the repository");
  assert.match(own().problem(), /^own temp root unusable \(.*git.*\): the system's temp folder is used$/i);
  own().useRoot(s.root);
  const again = own().begin({ main: p.main, env: sys(s) });
  t.after(() => again.end());
  assert.ok(again.dir);
  assert.equal(own().problem(), null);
});

test("sweep: a gone pid goes, a live one with its start stays (also 1 s off, or 9 s earlier), a pid used again by another program goes, an unreadable start stays", { timeout: 120000 }, (t) => {
  const s = rooted(t);
  const start = 1760000000000, key = "1a2b3c4d";
  const gone = s.make(key, `4000001-${start}`), live = s.make(key, `4000002-${start}`), near = s.make(key, `4000003-${start}`), slow = s.make(key, `4000006-${start}`); // slow: node itself began 9 s after its process, on a busy PC
  const reused = s.make(key, `4000004-${start}`), doubt = s.make(key, `4000005-${start}`);
  const asked = [];
  const processes = () => { asked.push(1); return new Map([[4000002, start], [4000003, start + 1000], [4000004, start + 86400000], [4000005, null], [4000006, start - 9000]]); };
  const out = own().sweep({ processes });
  assert.equal(asked.length, 1, "one process list for all folders");
  assert.deepEqual([gone, reused].map(fs.existsSync), [false, false]);
  assert.deepEqual([live, near, doubt, slow].map(fs.existsSync), [true, true, true, true]);
  assert.equal(out.removed, 2);
  assert.equal(out.kept.length, 4);
  assert.ok(out.kept.every((one) => Array.isArray(one) && one.length === 2 && one[1]));
});

test("sweep --dry-run counts and removes nothing", { timeout: 120000 }, (t) => {
  const s = rooted(t);
  const dead = s.make("1a2b3c4d", `4000001-1760000000000`), empty = path.join(s.root, "5e6f7a8b");
  fs.mkdirSync(empty);
  const out = own().sweep({ dry: true, processes: () => new Map() });
  assert.equal(out.removed, 2);
  assert.ok(fs.existsSync(dead) && fs.existsSync(empty));
});

test("sweep: an empty key folder goes, also one the sweep emptied; other names under the root and under a key stay", { timeout: 120000 }, (t) => {
  const s = rooted(t);
  const emptied = s.make("1a2b3c4d", `4000001-1760000000000`), empty = path.join(s.root, "5e6f7a8b");
  const odd = s.make("9c8d7e6f", "my notes é"), oddRun = s.make("9c8d7e6f", `4000002-17600000000x`);
  const loose = path.join(s.root, "not a key é"), note = path.join(s.root, "readme.txt");
  fs.mkdirSync(empty); fs.mkdirSync(loose); fs.writeFileSync(note, "x");
  const out = own().sweep({ processes: () => new Map() });
  assert.deepEqual([emptied, path.dirname(emptied), empty].map(fs.existsSync), [false, false, false]);
  assert.deepEqual([odd, oddRun, loose, note].map(fs.existsSync), [true, true, true, true]);
  assert.equal(out.removed, 2, "the run folder and the empty key folder");
});

test("sweep: a link inside a run folder goes, its target stays; a run folder that is itself a link goes, its target stays", { timeout: 120000 }, (t) => {
  const s = rooted(t);
  const target = path.join(s.base, "target é"), outside = path.join(s.base, "outside é");
  for (const dir of [target, outside]) { fs.mkdirSync(dir); fs.writeFileSync(path.join(dir, "keep é.txt"), "keep"); }
  const dead = s.make("1a2b3c4d", `${freePid()}-1760000000000`);
  link(target, path.join(dead, "link é"));
  link(outside, path.join(s.root, "1a2b3c4d", `${freePid() - 1}-1760000000000`));
  own().sweep({ processes: () => new Map() });
  assert.equal(fs.existsSync(dead), false);
  assert.equal(fs.readFileSync(path.join(target, "keep é.txt"), "utf8"), "keep");
  assert.equal(fs.readFileSync(path.join(outside, "keep é.txt"), "utf8"), "keep");
  assert.deepEqual(s.runs(), []);
});

test("sweep with no root yet: nothing removed, nothing made", { timeout: 120000 }, (t) => {
  const s = rooted(t);
  assert.deepEqual(own().sweep({ processes: () => new Map() }), { removed: 0, kept: [] });
  assert.equal(fs.existsSync(s.root), false);
});

test("backgroundEnv gives the system's temp values back and drops the starter's folder; a TMPDIR the system had not stays unset", { timeout: 120000 }, () => {
  const { backgroundEnv } = require(path.join(ROOT, "scripts", "lib", "background"));
  const keep = { PATH: process.env.PATH || "x", SystemRoot: process.env.SystemRoot || "x" };
  const run = path.join(os.tmpdir(), "run é");
  const env = { ...keep, TEMP: run, TMP: run, TMPDIR: run, TRICKSTER_RUN_TEMP: run, TRICKSTER_OTHER: "kept",
    TRICKSTER_SYSTEM_TEMP: JSON.stringify({ TEMP: "C:\\sys é", TMP: "C:\\sys 2" }) };
  const out = backgroundEnv(env);
  assert.equal(out.TEMP, "C:\\sys é");
  assert.equal(out.TMP, "C:\\sys 2");
  assert.equal(out.TMPDIR, undefined, "the system had none");
  assert.equal(out.TRICKSTER_RUN_TEMP, undefined);
  assert.equal(out.TRICKSTER_SYSTEM_TEMP, undefined);
  assert.equal(out.TRICKSTER_OTHER, "kept", "the other trickster variables still pass");
  const none = backgroundEnv({ ...keep, TEMP: run });
  assert.equal(none.TEMP, run, "not under an entry point: nothing to put back");
});

test("the starts of many processes come in one reading: each live one with its start, a gone one not at all", { timeout: 120000 }, () => {
  const { startsOf } = require("../../scripts/lib/process-start");
  const gone = freePid(), found = startsOf([process.pid, process.ppid, gone]);
  assert.deepEqual([...found.keys()].sort(), [process.pid, process.ppid].sort());
  if (process.platform !== "darwin") assert.ok(Math.abs(found.get(process.pid) - (Date.now() - process.uptime() * 1000)) < 2000, String(found.get(process.pid)));
  assert.equal(startsOf([]).size, 0);
});

test("an empty key folder that gets a run's folder while the sweep looks keeps it", { timeout: 120000 }, (t) => {
  const s = rooted(t), dir = path.join(s.root, "0a1b2c3d");
  fs.mkdirSync(dir, { recursive: true });
  const late = path.join(dir, `${process.pid}-1700000000000`);
  const list = fs.readdirSync;
  t.mock.method(fs, "readdirSync", (at, ...more) => { const names = list(at, ...more); if (at === dir && !names.length) fs.mkdirSync(late); return names; });
  own().sweep({ processes: () => new Map() });
  assert.ok(fs.existsSync(late));
});
