// Story truth part 0a, rows a1-a14 (docs/specs/story-truth-part0.md, story #696): every changing write of stories.json
// appends a baseline line (`wrote`, `facts`, `cmd`; `outside: true` and `copy` when the list was not the last baseline's) to
// backups/list/manifest.jsonl; `story check` and `story orchestrate` print ONE "state changed outside the tool" line when the
// list's hash differs from the newest baseline, facts.jsonl is shorter than it, or an outside line has no later seen line;
// `story restore --seen` and `restore <copy>` clear it. Detection only: no repair, no gate, exit codes unchanged.
// A project per test (spaces, non-ASCII letters); the lock test holds the list lock in-process and releases it in finally.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { simplify, ROOT, CLI } = require("../helpers/simplify");
const O = require("../helpers/outside");

const T = { timeout: 180000 };
const lib = (...names) => require(path.join(ROOT, "scripts", ...names));
const REFUSED = "trickster story restore: refused for a subagent: only the main conversation restores the list";
const last = (p) => O.baselines(p).at(-1);
const seeded = (t) => { const p = simplify(t); p.ok("set", "1", "--title", "One"); return p; };

test("a1: each tool write appends one baseline line: the list's hash, the facts count, the command; no outside; the copy lines still read", T, (t) => {
  const p = simplify(t);
  for (const title of ["One", "Two"]) {
    const before = O.manifest(p).length;
    p.ok("set", "1", "--title", title);
    const line = last(p);
    assert.ok(line, "a manifest line holding `wrote` after the write");
    assert.ok(O.manifest(p).length > before);
    assert.equal(line.wrote, O.sha(O.listBytes(p)));
    assert.equal(line.facts, O.factsCount(p));
    assert.equal(line.cmd, "story set 1");
    assert.ok(Number.isFinite(Date.parse(line.at)) && line.at.endsWith("Z"), "at is ISO, UTC");
    assert.equal(Object.hasOwn(line, "outside"), false);
    assert.equal(Object.hasOwn(line, "file"), false, "a baseline has no file key");
  }
  const copies = lib("story", "copies.js").listCopies(p.state);
  assert.ok(copies.length > 0);
  for (const { name, entry } of copies) assert.ok(entry?.sha256, `${name} keeps its manifest line`);
});

test("a2: the list edited by fs between two tool writes: the next baseline line holds outside: true and the copy that keeps the edit", T, (t) => {
  const p = seeded(t);
  const edited = O.edit(p);
  p.ok("set", "1", "--title", "Two");
  const line = last(p);
  assert.equal(line?.outside, true);
  assert.ok(line.copy, "names the copy just taken");
  assert.ok(fs.readFileSync(path.join(p.state, "backups", "list", line.copy)).equals(edited), "the copy is the outside edit, byte for byte");
});

test("a3: after the outside edit and a tool write, story check prints the list line (exit code as without it)", T, (t) => {
  const p = seeded(t);
  const clean = p.run("check");
  O.edit(p);
  p.ok("set", "1", "--title", "Two");
  const done = p.run("check");
  assert.ok(O.printed(done, O.listText(last(p) || {})), done.stdout);
  assert.equal(done.status, clean.status, "exit code unchanged");
});

test("a4: the list edited, no tool write yet: story check prints the line; story orchestrate prints it too", T, (t) => {
  const p = seeded(t);
  O.edit(p);
  const text = O.listText(last(p) || {});
  assert.ok(O.printed(p.run("check"), text), "check");
  const orchestrate = p.run("orchestrate");
  assert.ok(O.printed(orchestrate, text), `orchestrate: ${orchestrate.stdout}${orchestrate.stderr}`);
});

test("a5: facts.jsonl cut short: the facts text with both counts", T, (t) => {
  const p = seeded(t);
  p.ok("add", "Two");
  const was = last(p);
  assert.ok(was && was.facts >= 2, "the baseline counts the facts");
  O.cutFacts(p);
  assert.ok(O.printed(p.run("check"), O.factsText(O.factsCount(p), was.facts, was)));
});

test("a5: facts.jsonl cut short and the list edited too: the both text", T, (t) => {
  const p = seeded(t);
  p.ok("add", "Two");
  O.cutFacts(p);
  O.edit(p);
  assert.ok(O.printed(p.run("check"), O.bothText(last(p) || {})));
});

test("a6: story restore --seen keeps the list, appends a seen line (was, wrote, facts) and clears the line", T, (t) => {
  const p = seeded(t);
  const edited = O.edit(p);
  const was = last(p);
  const done = p.run("restore", "--seen");
  assert.equal(done.status, 0, done.stderr);
  assert.ok(done.stdout.includes("Kept: the list as it is now"), done.stdout);
  const seen = O.manifest(p).at(-1);
  assert.equal(seen.seen, true);
  assert.equal(seen.was, was.wrote);
  assert.equal(seen.wrote, O.sha(edited));
  assert.equal(seen.facts, O.factsCount(p));
  assert.ok(Number.isFinite(Date.parse(seen.at)));
  assert.ok(O.listBytes(p).equals(edited), "the list is as it was");
  assert.equal(O.anyLine(p.run("check")), false);
});

test("a7: story restore --seen with nothing to clear exits 0 and says Kept", T, (t) => {
  const p = seeded(t);
  const done = p.run("restore", "--seen");
  assert.equal(done.status, 0, done.stderr);
  assert.ok(done.stdout.includes("Kept: the list as it is now"), done.stdout);
  assert.equal(O.anyLine(p.run("check")), false);
});

test("a7: story restore --seen by a subagent is refused with today's text and the line stays", T, (t) => {
  const p = seeded(t);
  O.edit(p);
  const done = p.as("builder", "restore", "--seen");
  assert.equal(done.status, 1);
  assert.ok(done.stderr.includes(REFUSED), done.stderr);
  assert.ok(O.printed(p.run("check"), O.listText(last(p) || {})), "the subagent cleared nothing");
});

test("a8: story restore <copy> after an outside edit clears the line: a seen line follows the restore", T, (t) => {
  const p = seeded(t);
  O.edit(p);
  const copy = lib("story", "copies.js").listCopies(p.state).find(({ name, entry }) => entry && !name.startsWith("daily/"));
  assert.ok(copy, "a copy to restore");
  const done = p.run("restore", copy.name);
  assert.equal(done.status, 0, done.stderr);
  const seen = O.manifest(p).at(-1);
  assert.equal(seen.seen, true, "the newest line is a seen line");
  assert.equal(seen.wrote, O.sha(O.listBytes(p)));
  assert.equal(O.anyLine(p.run("check")), false);
});

const NOTHING = [
  ["no manifest", (p) => fs.rmSync(O.manifestFile(p))],
  ["manifest lines without wrote", (p) => fs.writeFileSync(O.manifestFile(p), O.manifest(p).filter((line) => line.file).map((line) => `${JSON.stringify(line)}\n`).join(""))],
  ["the list missing", (p) => fs.rmSync(path.join(p.state, "stories.json"))],
  ["the backups folder a link", (p, t) => {
    const elsewhere = fs.mkdtempSync(path.join(os.tmpdir(), "trickster outside é "));
    const link = path.join(p.state, "backups");
    t.after(() => { try { fs.rmdirSync(link); } catch { try { fs.unlinkSync(link); } catch { /* gone */ } } try { fs.rmSync(elsewhere, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });
    fs.renameSync(link, path.join(elsewhere, "backups"));
    fs.symlinkSync(path.join(elsewhere, "backups"), link, "junction");
  }],
];
for (const [name, arrange] of NOTHING) {
  test(`a9: ${name}: no outside line, no throw, key outside is null`, T, (t) => {
    const p = seeded(t);
    assert.ok(last(p), "a baseline exists before the case is set up");
    arrange(p, t);
    if (name !== "the list missing") O.edit(p);
    const { done, json } = O.checkJson(p);
    assert.ok(json, `check --json printed json: ${done.stdout}${done.stderr}`);
    assert.equal(Object.hasOwn(json, "outside"), true, "the key outside");
    assert.equal(json.outside, null);
    assert.equal(done.status, 0, done.stderr);
    assert.doesNotMatch(done.stderr, /TypeError|at .*\.js:\d+/);
    assert.equal(O.anyLine(p.run("check")), false);
  });
}

test("a10: a list moved aside and rebuilt by a tool write: that write sets the baseline, check is clean", T, (t) => {
  const p = seeded(t);
  fs.renameSync(path.join(p.state, "stories.json"), path.join(p.state, "stories.aside.json"));
  p.ok("add", "Again");
  const line = last(p);
  assert.equal(line?.wrote, O.sha(O.listBytes(p)));
  assert.equal(Object.hasOwn(line, "outside"), false, "a write to a missing list is not outside");
  assert.equal(O.checkJson(p).json?.outside, null);
});

test("a11: while the list lock is held, story check prints no line and still finishes; free again, the line shows", T, (t) => {
  const p = seeded(t);
  O.edit(p);
  const { withLock } = lib("lib", "artifacts.js");
  let held;
  withLock(path.join(p.state, "stories.json"), () => { held = p.run("check"); });
  const free = p.run("check");
  assert.ok(O.printed(free, O.listText(last(p) || {})), "the line shows when the lock is free");
  assert.equal(held.error, undefined, "check came back");
  assert.equal(held.status, free.status, "exit code as usual");
  assert.equal(O.anyLine(held), false, "lock busy: no line this run");
});

test("a12: a write that throws after the copy line appends no baseline; the next write is not outside", T, (t) => {
  const p = seeded(t);
  const before = O.baselines(p).length;
  assert.ok(before >= 1, "a baseline exists");
  const store = lib("story", "store.js").openStore(p.main);
  const failing = t.mock.method(fs, "renameSync", () => { throw new Error("disk full"); });
  try {
    assert.throws(() => store.change((list) => ({ status: 200, list: { ...list, items: list.items.map((one) => ({ ...one, title: "Never written" })) }, item: list.items[0] })), /disk full/);
  } finally { failing.mock.restore(); }
  assert.equal(O.baselines(p).length, before, "no baseline line for a write that failed");
  p.ok("set", "1", "--title", "After");
  assert.equal(Object.hasOwn(last(p), "outside"), false);
  assert.equal(O.anyLine(p.run("check")), false);
});

test("a13: after an outside edit nothing is refused: the merge gate passes, a story write works, story check --json sets outside", T, (t) => {
  const p = seeded(t);
  const was = p.run("check", "--json");
  O.edit(p);
  const { done, json } = O.checkJson(p);
  assert.equal(typeof json?.outside, "string", "key outside set");
  assert.equal(json.outside, O.listText(last(p) || {}).replace(/^Needs you: /, ""));
  assert.equal(done.status, was.status, "exit code unchanged");
  t.mock.method(console, "log", () => {});
  assert.equal(lib("story", "check-invariants.js").gate(p.main, { env: p.env }), null, "the merge gate is not refused");
  assert.equal(p.run("set", "1", "--title", "Two").status, 0, "a tool write is not refused");
});

test("a14: the outside edit is never rewritten by check, orchestrate or restore listing", T, (t) => {
  const p = seeded(t);
  const edited = O.edit(p);
  assert.ok(O.printed(p.run("check"), O.listText(last(p) || {})), "the line shows");
  p.run("orchestrate");
  p.run("restore");
  assert.ok(O.listBytes(p).equals(edited), "the list is byte-equal to the edit");
});

test("a14: a write in one worktree, a check in the main checkout (one shared store): clean", T, (t) => {
  const p = seeded(t);
  p.ok("set", "1", "--title", "In the worktree");
  assert.equal(last(p)?.wrote, O.sha(O.listBytes(p)), "the write set the baseline of the shared store");
  const other = spawnSync(process.execPath, [CLI, "story", "check"], { cwd: p.main, encoding: "utf8", windowsHide: true, env: { ...process.env, ...p.env } });
  assert.equal(other.status, 0, other.stderr);
  assert.equal(O.anyLine(other), false);
});
