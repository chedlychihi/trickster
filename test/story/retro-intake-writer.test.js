// Retro intake (#395, docs/features/how-trickster-learns.md, tests plan 1-3, 14, 16-18): the `retro` log type, the one writer
// (`story retro log` and recordProblem), its repeat rule, the session's retro story, the kept keys, the clip. Every
// test runs the story CLI in a throwaway project (folder with spaces and non-ASCII letters, fake gh, removal never throws).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn, spawnSync } = require("node:child_process");
const { ROOT } = require("../helpers/project");
const { CLI } = require("../helpers/story-mgmt");
const { intake } = require("../helpers/retro-intake");

const lib = (...parts) => require(path.join(ROOT, "scripts", ...parts));
const FIELDS = { signal: "red-check", subject: "docs", evidence: "docs.js:3" };

// ---- 1: the log type

test("a retro entry without --signal, --subject or --evidence is refused naming the missing one", () => {
  const { typedEntry } = lib("story", "log-types.js");
  for (const key of Object.keys(FIELDS)) {
    const { [key]: left, ...rest } = FIELDS;
    const made = typedEntry("retro", "the cause", rest);
    assert.match(String(made.error), new RegExp(`--${key}`), `missing ${key}: ${JSON.stringify(made)}`);
  }
});

test("a retro entry passes count, lastAt and closed through typedEntry", () => {
  const { typedEntry } = lib("story", "log-types.js");
  const closed = { at: "2026-12-01T10:00:00.000Z", by: "retro 2026-12-01" };
  const made = typedEntry("retro", "the cause", { ...FIELDS, count: 3, lastAt: "2026-12-01T09:00:00.000Z", closed });
  assert.equal(made.error, undefined, JSON.stringify(made));
  assert.deepEqual([made.entry.type, made.entry.kind, made.entry.signal, made.entry.count, made.entry.lastAt, made.entry.closed],
    ["retro", "retro", "red-check", 3, "2026-12-01T09:00:00.000Z", closed]);
});

test("story log --kind retro refuses naming story retro log; story retro log without --signal writes nothing", (t) => {
  const p = intake(t);
  const typed = p.run("log", "1", "--kind", "retro", "by hand");
  assert.notEqual(typed.status, 0);
  assert.match(typed.stderr, /story retro log/);
  const bare = p.run("retro", "log", "1", "--subject", "docs", "--cause", "c", "--evidence", "e");
  assert.notEqual(bare.status, 0);
  assert.match(bare.stderr, /--signal/);
  assert.deepEqual(p.entries(), []);
});

// ---- 2: the writer

test("recordProblem: a story id gets the entry on its log, with its signal, subject, cause, evidence and count 1", (t) => {
  const p = intake(t);
  const done = p.log(1, "correction", "rule:agent-traps", { cause: "ran the full suite", evidence: "owner: \"only your files\" é" });
  assert.equal(done.status, 0, done.stderr);
  const [entry, ...more] = p.entries();
  assert.equal(more.length, 0);
  assert.deepEqual([entry.story, entry.type, entry.signal, entry.subject, entry.text, entry.evidence, entry.count, entry.closed ?? null],
    [1, "retro", "correction", "rule:agent-traps", "ran the full suite", "owner: \"only your files\" é", 1, null]);
  assert.ok(entry.at && entry.lastAt, "at and lastAt are set");
});

test("recordProblem: no story gets one session retro story, reused by the next entry; a new session hand-off starts another", (t) => {
  const p = intake(t, { story: false });
  p.handoff("first session");
  const first = p.sessionAt();
  assert.equal(p.log(null, "correction", "rule:one").status, 0);
  assert.equal(p.log(null, "correction", "rule:two").status, 0);
  let [only, ...others] = p.sessionStories();
  assert.equal(others.length, 0, "one session story");
  assert.deepEqual([only.inbox, only.kind, only.session], [true, "other", first]);
  assert.deepEqual(p.entries().map((entry) => [entry.story, entry.subject]), [[only.id, "rule:one"], [only.id, "rule:two"]]);
  p.handoff("second session");
  assert.equal(p.log(null, "correction", "rule:three").status, 0);
  const stories = p.sessionStories();
  assert.equal(stories.length, 2, "a second session story");
  assert.equal(stories[1].session, p.sessionAt());
  assert.notEqual(stories[1].session, first);
  assert.deepEqual(p.entries().filter((entry) => entry.story === stories[1].id).map((entry) => entry.subject), ["rule:three"]);
});

test("recordProblem: a clone ref of another clone goes to the session story, the ref in the evidence", (t) => {
  const p = intake(t);
  assert.equal(p.run("retro", "log", "z-9", "--signal", "correction", "--subject", "rule:x", "--cause", "c", "--evidence", "see z-9").status, 0);
  const [entry] = p.entries();
  assert.equal(p.sessionStories().length, 1);
  assert.equal(entry.story, p.sessionStories()[0].id);
  assert.match(entry.evidence, /z-9/);
});

test("recordProblem: 12 problems on one story are all recorded (no step cap)", (t) => {
  const p = intake(t);
  for (let at = 1; at <= 12; at += 1) assert.equal(p.log(1, "correction", `rule:${at}`).status, 0, `problem ${at}`);
  assert.equal(p.entries().length, 12);
  assert.equal((p.item(1).steps || []).length, 0, "no step was added");
});

// ---- 3: repeats

test("a repeat of the same signal and subject on one story is one entry: count 2, newest evidence, first cause kept", (t) => {
  const p = intake(t);
  p.problem(1, "red-check", "docs", { cause: "first cause", evidence: "run 1" });
  p.problem(1, "red-check", "docs", { cause: "second cause", evidence: "run 2" });
  const entries = p.entries();
  assert.equal(entries.length, 1, JSON.stringify(entries));
  assert.deepEqual([entries[0].count, entries[0].evidence, entries[0].text], [2, "run 2", "first cause"]);
  assert.ok(Date.parse(entries[0].lastAt) >= Date.parse(entries[0].at));
});

test("the same key on another story has its own entry; another subject on the same story too", (t) => {
  const p = intake(t);
  p.ok("add", "Pay");
  p.problem(1, "red-check", "docs");
  p.problem(2, "red-check", "docs");
  p.problem(1, "red-check", "A");
  assert.deepEqual(p.entries().map((entry) => [entry.story, entry.subject, entry.count]).sort(), [[1, "A", 1], [1, "docs", 1], [2, "docs", 1]]);
});

test("after a retro closes an entry, the same key opens a new entry with count 1", (t) => {
  const p = intake(t);
  p.problem(1, "correction", "docs");
  p.problem(1, "correction", "docs");
  p.ok("retro", "close", "--report", p.report(undefined, ["1.r1"]));
  assert.ok(p.entries()[0].closed, "closed by the retro");
  p.problem(1, "correction", "docs");
  const entries = p.entries();
  assert.equal(entries.length, 2);
  assert.deepEqual(entries.map((entry) => [entry.count, Boolean(entry.closed)]), [[2, true], [1, false]]);
});

// ---- 14: a subagent writes through the same writer

test("a subagent's story retro log is recorded by its role, repeat rule included", (t) => {
  const p = intake(t);
  const as = (...args) => spawnSync(process.execPath, [CLI, "story", ...args], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 120000, env: { ...process.env, ...p.env, TRICKSTER_AGENT: "builder" } });
  const args = ["retro", "log", "1", "--signal", "correction", "--subject", "rule:x", "--cause", "c", "--evidence", "e"];
  assert.equal(as(...args).status, 0);
  assert.equal(as(...args).status, 0);
  const entries = p.entries();
  assert.equal(entries.length, 1);
  assert.deepEqual([entries[0].by, entries[0].count], ["builder", 2]);
});

// ---- 16: keys kept

test("session, count, lastAt and closed survive story set, step, log and a fact, and the readers still read them", (t) => {
  const p = intake(t);
  p.problem(1, "red-check", "docs");
  p.problem(1, "red-check", "docs");
  p.problem(null, "correction", "rule:x");
  const keep = () => ({ entries: p.entries().map(({ text, signal, subject, evidence, count, lastAt, closed }) => ({ text, signal, subject, evidence, count, lastAt, closed: closed ?? null })),
    sessions: p.sessionStories().map((item) => [item.id, item.session ?? null]) });
  const before = keep();
  assert.equal(before.sessions.length, 1);
  assert.equal(before.entries[0].count, 2);
  const session = before.sessions[0][0];
  p.ok("set", "1", "--title", "Cart é 2");
  p.ok("set", "1", "--done-when", "the cart works");
  p.ok("step", "add", "1", "task", "wire the form", "--serves", "1");
  p.ok("log", "1", "--kind", "note", "A note ü");
  p.ok("fact", "1", "look-ok", "--by", "you");
  p.ok("set", String(session), "--title", "[Retro] Session problems kept");
  p.ok("set", String(session), "--done-when", "problems handled");
  p.ok("step", "add", String(session), "task", "check the list", "--serves", "1");
  assert.deepEqual(keep().entries, before.entries);
  assert.equal(p.item(session).session, before.sessions[0][1]);
  for (const args of [["show", "1"], ["show", String(session)], ["list"]]) assert.equal(p.run(...args).status, 0, args.join(" "));
  const doctor = spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "doctor", "--specs"], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 120000 });
  assert.doesNotMatch(doctor.stderr, /TypeError|Cannot read|.js:d+/, "doctor --specs reads the store without a crash");
});

// ---- 17: two processes, one session story

test("two processes recording with no story at once leave one session retro story holding both entries", async (t) => {
  const p = intake(t, { story: false });
  const start = (subject) => {
    const child = spawn(process.execPath, [CLI, "story", "retro", "log", "--signal", "correction", "--subject", subject, "--cause", "c", "--evidence", "e"],
      { cwd: p.wt, env: { ...process.env, ...p.env }, windowsHide: true, stdio: "ignore" });
    t.after(() => { if (child.exitCode === null) child.kill(); });
    return new Promise((resolve, reject) => { child.on("error", reject); child.on("close", resolve); });
  };
  const codes = await Promise.all([start("rule:a"), start("rule:b")]);
  assert.deepEqual(codes, [0, 0]);
  const stories = p.sessionStories();
  assert.equal(stories.length, 1, JSON.stringify(stories.map((item) => item.title)));
  assert.deepEqual(p.entries().map((entry) => [entry.story, entry.subject]).sort(), [[stories[0].id, "rule:a"], [stories[0].id, "rule:b"]]);
});

// ---- 18: the clip

test("a 1000-character cause and evidence are clipped to 300 each", (t) => {
  const p = intake(t);
  assert.equal(p.log(1, "correction", "rule:x", { cause: "c".repeat(1000), evidence: "e".repeat(1000) }).status, 0);
  const [entry] = p.entries();
  assert.ok(entry.text.length <= 300 && entry.text.startsWith("c".repeat(250)), `cause ${entry.text.length}`);
  assert.ok(entry.evidence.length <= 300 && entry.evidence.startsWith("e".repeat(250)), `evidence ${entry.evidence.length}`);
});
