// Workflow gaps run 23-12 (#1189), Spec values 11 and 12 (docs/specs/workflow-gaps-run-23-12.md): a reopened story takes
// its own card again, and a damaged story list is restored from a copy. Real CLI in a temp project.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn, spawnSync } = require("node:child_process");
const { simplify, story, main, AT, ROOT, CLI } = require("../helpers/simplify");
const { smallCard } = require("../helpers/card");

const DONE = { kind: "done", by: "you", at: AT };

// ---------- Spec value 11: a reopened story takes its own work

/** story #5 made main with `items` under it; save() saves a job card on #5 */
function parent(t, fields, items) {
  const p = simplify(t);
  p.seed([main(5, { kind: "chore", ...fields }), ...items.map(([id, more]) => story(id, { parent: 5, kind: "chore", ...more }))]);
  p.view({ prs: { 7: { state: "MERGED", branch: "feature/old" } } });
  p.save = () => {
    const card = path.join(p.dir, "card é.md");
    fs.writeFileSync(card, smallCard({ files: ["src/a.js"] }));
    return p.run("card", "save", "5", card);
  };
  return p;
}

test("reopened: a reopened story whose old PR is merged takes its card while a sub-story is open", { timeout: 180000 }, (t) => {
  const p = parent(t, { link: { pr: 7, branch: "feature/old" }, reopenedPr: 7, reopened: 1 }, [[6, {}]]);
  const saved = p.save();
  assert.equal(saved.status, 0, `${saved.stdout}${saved.stderr}`);
});

test("reopened: a plain main story with an open sub-story still takes no card", { timeout: 180000 }, (t) => {
  const p = parent(t, {}, [[6, {}]]);
  const saved = p.save();
  assert.equal(saved.status, 1, saved.stdout);
  assert.match(saved.stderr, /main story[^\n]*#6\b/);
});

test("reopened: the main-story refusal names only sub-stories that are neither done nor in the Inbox", { timeout: 180000 }, (t) => {
  const p = parent(t, {}, [[6, {}], [7, { resolution: DONE, doneAt: AT }], [8, { inbox: true }]]);
  const saved = p.save();
  assert.equal(saved.status, 1, saved.stdout);
  assert.match(saved.stderr, /#6\b/);
  assert.doesNotMatch(saved.stderr, /#[78]\b/);
});

// ---------- Spec value 12: a damaged list is restored

const listDir = (p) => path.join(p.state, "backups", "list");
const copies = (p) => fs.readdirSync(listDir(p)).filter((name) => name.endsWith(".json")).sort();
const titlesIn = (file) => JSON.parse(fs.readFileSync(file, "utf8")).items.map((item) => item.title);
const damagedFiles = (p) => fs.readdirSync(p.state).filter((name) => /^stories\.damaged-.*\.json$/.test(name));
/** the list overwritten with zeros, as after a crash; its bytes */
const zero = (p) => { const bytes = Buffer.alloc(fs.statSync(p.listFile).size); fs.writeFileSync(p.listFile, bytes); return bytes; };

/** Seed, Cart and Later in the list; p.copy is a copy that holds Cart and not Later */
function listed(t) {
  const p = simplify(t);
  delete p.env.TRICKSTER_AGENT;
  p.ok("add", "Cart é");
  p.ok("add", "Later é");
  p.copy = copies(p).findLast((name) => !titlesIn(path.join(listDir(p), name)).includes("Later é"));
  assert.ok(titlesIn(path.join(listDir(p), p.copy)).includes("Cart é"), "fixture: the copy holds Cart");
  p.spawnEnv = () => ({ ...process.env, ...p.env });
  p.doctor = (env = {}) => spawnSync(process.execPath, [CLI, "doctor", "--restore"], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 120000, env: { ...p.spawnEnv(), ...env } });
  return p;
}

/** A preload that watches the story list's file calls and writes what it saw to `out` */
function spy(p) {
  const file = path.join(p.dir, "spy é.js");
  p.out = path.join(p.dir, "seen é.json");
  p.waiting = path.join(p.dir, "waiting é");
  fs.writeFileSync(file, `const fs = require("node:fs"), path = require("node:path");
const out = ${JSON.stringify(p.out)}, waiting = ${JSON.stringify(p.waiting)}, list = ${JSON.stringify(p.listFile)};
const seen = { gaps: 0, onto: 0, direct: 0, unflushed: 0, flushedOther: [] };
const isList = (one) => typeof one === "string" && path.basename(one) === "stories.json";
const real = { writeFileSync: fs.writeFileSync, existsSync: fs.existsSync, openSync: fs.openSync, fsyncSync: fs.fsyncSync };
const opened = new Map(), flushed = new Set();
const flush = (one) => { flushed.add(path.resolve(one)); if (!path.basename(one).startsWith("stories.json")) seen.flushedOther.push(path.basename(one)); };
const wrap = (name, before, after) => { const call = fs[name]; fs[name] = function (...args) { if (before) before(...args); let result; try { result = call.apply(this, args); } catch (error) { if (error.code === "EEXIST" && String(args[0]).endsWith("stories.json.lock")) real.writeFileSync(waiting, "1"); throw error; } finally { if (!real.existsSync(list)) seen.gaps += 1; } if (after) after(result, ...args); return result; }; };
wrap("openSync", null, (fd, file) => opened.set(fd, String(file)));
wrap("fsyncSync", (fd) => opened.has(fd) && flush(opened.get(fd)));
wrap("writeFileSync", (file, data, options) => { if (isList(file)) seen.direct += 1; if (options?.flush) flush(typeof file === "number" ? opened.get(file) : String(file)); });
wrap("renameSync", (from, to) => { if (isList(String(to))) { seen.onto += 1; if (!flushed.has(path.resolve(String(from)))) seen.unflushed += 1; } });
for (const name of ["unlinkSync", "rmSync", "copyFileSync", "truncateSync"]) wrap(name);
process.on("exit", () => real.writeFileSync(out, JSON.stringify(seen)));
`);
  return file;
}
const seen = (p) => JSON.parse(fs.readFileSync(p.out, "utf8"));
const watched = (p, preload, ...args) => spawnSync(process.execPath, ["-r", preload, CLI, "story", ...args], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 120000, env: p.spawnEnv() });

/** restore <copy> started; { child, done: Promise<{ status, stderr }> }; stopped by the test's cleanup */
function start(t, p, preload) {
  const child = spawn(process.execPath, [...(preload ? ["-r", preload] : []), CLI, "story", "restore", p.copy], { cwd: p.wt, windowsHide: true, env: p.spawnEnv(), stdio: ["ignore", "ignore", "pipe"], timeout: 120000 });
  let stderr = "";
  child.stderr.on("data", (chunk) => { stderr += chunk; });
  const done = new Promise((resolve) => child.on("close", (status) => resolve({ status, stderr })));
  t.after(async () => { child.kill(); await done; });
  return { child, done };
}

test("damaged list: a list of zeros is restored from a copy, with the stories added after it and not a deleted one", { timeout: 180000 }, (t) => {
  const p = listed(t);
  p.ok("add", "Gone é");
  require("../../scripts/story/store").openStore(p.main).change((list) => require("../../scripts/story/stories").removeStory(list, String(p.id("Gone é"))));
  zero(p);
  const done = p.run("restore", p.copy);
  assert.equal(done.status, 0, `${done.stdout}${done.stderr}`);
  assert.deepEqual(titlesIn(p.listFile), ["Seed é", "Cart é", "Later é"]);
  assert.match(done.stdout, /may[\s\S]*missing|missing[\s\S]*may/i);
  assert.match(done.stdout, /steps/i);
  assert.match(done.stdout, /order/i);
});

test("damaged list: the damaged bytes are kept and there is never a moment without a list", { timeout: 180000 }, (t) => {
  const p = listed(t);
  const bytes = zero(p);
  const done = watched(p, spy(p), "restore", p.copy);
  assert.equal(done.status, 0, `${done.stdout}${done.stderr}`);
  const [kept, ...more] = damagedFiles(p);
  assert.ok(kept && !more.length, `one damaged file, got ${[kept, ...more]}`);
  assert.ok(fs.readFileSync(path.join(p.state, kept)).equals(bytes), "the damaged bytes, unchanged");
  const calls = seen(p);
  assert.equal(calls.gaps, 0, "the list is never absent");
  assert.equal(calls.direct, 0, "the list is never written in place");
  assert.ok(calls.onto >= 1, "the restored list is renamed over it");
});

test("damaged list: a list that became good while restore waited for the lock is not overwritten", { timeout: 180000 }, async (t) => {
  const p = listed(t);
  const good = fs.readFileSync(p.listFile, "utf8").replace("Cart é", "Cart mended é");
  zero(p);
  const lock = `${p.listFile}.lock`;
  fs.writeFileSync(lock, JSON.stringify({ pid: process.pid, at: new Date().toISOString() }));
  t.after(() => fs.rmSync(lock, { force: true }));
  const preload = spy(p);
  const { child, done } = start(t, p, preload);
  const deadline = Date.now() + 60000;
  while (!fs.existsSync(p.waiting) && child.exitCode === null && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 20));
  if (!fs.existsSync(p.waiting)) assert.fail(`restore did not wait for the list's lock: ${(await done).stderr}`);
  fs.writeFileSync(p.listFile, good);
  fs.rmSync(lock);
  await done;
  assert.equal(fs.readFileSync(p.listFile, "utf8"), good);
  assert.deepEqual(damagedFiles(p), []);
});

test("damaged list: two restores at once leave one good list", { timeout: 180000 }, async (t) => {
  const p = listed(t);
  const bytes = zero(p);
  const results = await Promise.all([start(t, p).done, start(t, p).done]);
  assert.ok(results.some((one) => one.status === 0), results.map((one) => one.stderr).join("\n"));
  assert.deepEqual(titlesIn(p.listFile), ["Seed é", "Cart é", "Later é"]);
  const kept = damagedFiles(p);
  assert.equal(kept.length, 1, `one damaged file, got ${kept}`);
  assert.ok(fs.readFileSync(path.join(p.state, kept[0])).equals(bytes));
});

test("damaged list: the message names the restore command with the newest copy that reads", { timeout: 180000 }, (t) => {
  const p = listed(t);
  const [older, newest] = copies(p).slice(-2);
  fs.writeFileSync(path.join(listDir(p), newest), "{ torn");
  zero(p);
  const refused = p.run("list");
  assert.notEqual(refused.status, 0);
  assert.ok(`${refused.stdout}${refused.stderr}`.includes(`story restore ${older}`), refused.stderr);
});

test("damaged list: doctor --restore leaves it to the copy while one reads", { timeout: 180000 }, (t) => {
  const p = listed(t);
  const bytes = zero(p);
  const done = p.doctor();
  assert.notEqual(done.status, 0, done.stdout);
  assert.match(done.stderr, /story restore \S+\.json/);
  assert.ok(fs.readFileSync(p.listFile).equals(bytes), "nothing written");
});

test("damaged list: doctor --restore rebuilds from the facts when no copy reads", { timeout: 180000 }, (t) => {
  const p = listed(t);
  fs.rmSync(listDir(p), { recursive: true, force: true });
  zero(p);
  const done = p.doctor();
  assert.equal(done.status, 0, `${done.stdout}${done.stderr}`);
  assert.deepEqual(titlesIn(p.listFile), ["Seed é", "Cart é", "Later é"]);
});

test("damaged list: a subagent is refused in every form that writes", { timeout: 180000 }, (t) => {
  const p = listed(t);
  const bytes = zero(p);
  for (const args of [[p.copy], ["--seen"]]) assert.notEqual(p.as("builder", "restore", ...args).status, 0, `restore ${args}`);
  fs.rmSync(listDir(p), { recursive: true, force: true }); // no copy reads: doctor would rebuild
  const done = p.doctor({ TRICKSTER_AGENT: "builder" });
  assert.notEqual(done.status, 0, done.stdout);
  assert.match(done.stderr, /subagent/);
  assert.ok(fs.readFileSync(p.listFile).equals(bytes), "nothing written");
});

test("story list: only its own file is flushed to disk before the rename", { timeout: 180000 }, (t) => {
  const p = listed(t);
  const done = watched(p, spy(p), "add", "Flushed é");
  assert.equal(done.status, 0, done.stderr);
  const calls = seen(p);
  assert.ok(calls.onto >= 1, "fixture: the list is renamed into place");
  assert.equal(calls.unflushed, 0, "flushed before its rename");
  assert.deepEqual(calls.flushedOther, []);
});
