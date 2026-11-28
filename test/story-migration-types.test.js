// #313 part 2, the migration (docs/specs/self-maintaining-stories-parts.md "Migration"; spec Flow 10, Test plan
// "Part 2, migration"): MIGRATIONS `to: 4` (config FORMAT 4) turns a version 2 list into version 3: every step and log
// entry typed (unknown: `imported`, text whole), a story over 10 open steps split (it becomes a main holding a new
// child with the rest), a text over 2000 code points moved to the log, a cap-queued Inbox item back in To do with a
// cap fact; the REPAIRS step removes stories.caps.openPerMain with its line; a rerun is a no-op; a crash leaves the
// old file. Effects on stories.json and facts.jsonl are checked, never wording (the REPAIRS line is fixed by the spec).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT } = require("./helpers/project");
const { storyProject, CLI } = require("./helpers/story-mgmt");
const { MIGRATIONS, REPAIRS } = require("../scripts/lib/migrations");

const AT = "2026-11-20T10:00:00.000Z";
const LATER = "2026-11-21T10:00:00.000Z";
const STEP_TYPES = ["todo", "question", "parked"];
const LOG_TYPES = ["stage-move", "fact", "report", "decision", "finding", "note", "proposal", "moved-in", "imported"];
const points = (text) => [...text].length;
// A to-do as the 120-character cut stored it: the first 120 characters as text, the whole in details
const LONG = `Write the importer's retry so a dropped connection resumes from the last saved page, é ü ${"and the owner sees one line per page ".repeat(30)}`.trim();
const OVER = `Ünïcode 😀 ${"😀".repeat(1991)}`; // 2001 code points, 3993 UTF-16 units
const FULL = `Ünïcode 😀 ${"😀".repeat(1990)}`; // 2000 code points
const step = (id, text, extra = {}) => ({ id, text, done: false, at: AT, addedAt: AT, stage: "todo", ...extra });
const cut = (id, whole) => step(id, whole.slice(0, 120), { details: whole });
const done = (id, text) => step(id, text, { done: true, doneBy: "you", doneAt: LATER, resolution: { kind: "done", by: "you", at: LATER } });
const item = (id, title, fields = {}) => ({ id, title, details: "", kind: "feature", stage: "todo", level: "story", needs: null, agent: null, link: null, steps: [], nextStep: 1,
  order: id, by: "you", addedAt: AT, updatedAt: AT, touchedAt: AT, doneAt: null, closedBy: null, milestone: null, doneWhen: ["it works"], stageLog: [{ stage: "todo", at: AT, by: "you" }], log: [], ...fields });
const withSteps = (steps) => ({ steps, nextStep: Math.max(...steps.map((one) => one.id)) + 1 });

/** The old log of #1: every kind the real list holds today, and two it no longer writes */
const OLD_LOG = [
  { at: AT, by: "you", kind: "decision", text: "Owner 28-11 (day): keep the blue badge" },
  { at: AT, by: "hook", kind: "report", text: "card-reviewer: APPROVED: fixes all four findings." },
  { at: AT, by: "hook", kind: "report", text: "agent-started → Tests" },
  { at: AT, by: "you", kind: "note", text: "Your note → made it blue" },
  { at: AT, by: "builder", kind: "later", text: "decline: not this project's problem" },
  { at: AT, by: "you", kind: "moved-in", text: "An idea that was a duplicate of this one" },
  { at: AT, by: "trickster", kind: "auto", text: "auto: merged PR #12" },
  { at: LATER, by: "claude", text: "An old free text line without a kind" },
];

/** A version 2 list shaped like the 28-11 real one: cut steps, report and idea steps, a question, 13 open steps, a cap queue */
function realShaped() {
  return {
    version: 2, next: 11, foreign: [],
    items: [
      item(1, "Real-shaped open story é", { needs: "Answer step 5: which colour?", log: OLD_LOG, ...withSteps([
        done(1, "Write the page"), cut(2, LONG), step(3, "builder: DONE, 3 files changed"), step(4, "later: rename the badge"),
        step(5, "Which colour should the badge use?"), cut(6, OVER), cut(7, FULL),
        step(8, "Moved away", { done: true, doneBy: "you", doneAt: LATER, resolution: { kind: "moved", to: 2, by: "you", at: LATER } }),
      ]) }),
      item(2, "Thirteen open steps ü", { doneWhen: ["the import resumes"], ...withSteps([...Array.from({ length: 13 }, (_, at) => step(at + 1, `Chore ${at + 1}`)), done(14, "Chore done")]) }),
      item(3, "Queued by the cap", { stage: "inbox", parent: 4, doneWhen: [], stageLog: [{ stage: "inbox", at: AT, by: "you" }] }),
      item(4, "A main at its cap", { level: "main", doneWhen: ["the board reads true"] }),
      ...[5, 6, 7, 8, 9].map((id) => item(id, `Planned ${id}`, { parent: 4 })),
      item(10, "Shipped", { stage: "done", doneAt: LATER, link: { pr: 12, branch: "feature/10" }, closedBy: { by: "merge", pr: 12 } }),
    ],
  };
}

const OLD_FACTS = [{ ts: AT, story: "10", kind: "pr", by: "trickster", data: { pr: 12 } }, { ts: AT, story: "10", kind: "merged", by: "trickster", data: { pr: 12 } }];

/** A project whose state holds `list` and its facts; p.migrate() runs MIGRATIONS `to: 4` and returns what it printed */
function fixture(t, list = realShaped()) {
  const p = storyProject(t);
  p.ok("add", "Seed"); // the state folder, the clone id and the facts log
  p.file = path.join(p.state, "stories.json");
  p.factsFile = path.join(p.state, "facts.jsonl");
  fs.writeFileSync(p.file, JSON.stringify(list, null, 2));
  fs.writeFileSync(p.factsFile, OLD_FACTS.map((one) => `${JSON.stringify(one)}\n`).join(""));
  p.migrate = () => {
    const migration = MIGRATIONS.find((one) => one.to === 4 && typeof one.state === "function");
    assert.ok(migration, "MIGRATIONS has a step `to: 4` that migrates the state");
    const printed = [];
    const log = console.log;
    console.log = (...args) => printed.push(args.join(" "));
    try { migration.state(p.state); } finally { console.log = log; }
    return printed.join("\n");
  };
  p.raw = () => fs.readFileSync(p.file, "utf8");
  p.check = () => spawnSync(process.execPath, [CLI, "story", "check", "--json"], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 120000,
    env: { ...process.env, TRICKSTER_GH: path.join(ROOT, "test", "helpers", "fake-gh.js"), FAKE_GH_FILE: path.join(p.dir, "gh prs.json") } });
  fs.writeFileSync(path.join(p.dir, "gh prs.json"), JSON.stringify([{ number: 12, state: "MERGED", title: "PR 12", headRefName: "feature/10", baseRefName: "main", mergedAt: AT, closedAt: AT }]));
  return p;
}

const openOf = (one) => one.steps.filter((s) => !s.done && !(s.resolution && s.resolution.kind !== "done"));
const everywhere = (list) => list.items.flatMap((one) => [one.title, one.details, ...one.steps.map((s) => s.text), ...(one.log || []).map((e) => e.text)]);

test("the formats: config FORMAT 4, the list's version 3, MIGRATIONS has its `to: 4` step", () => {
  assert.equal(require("../scripts/lib/config").FORMAT, 4);
  assert.equal(require("../scripts/story/stories").FORMAT, 3);
  assert.ok(MIGRATIONS.some((one) => one.to === 4 && typeof one.state === "function"), "a `to: 4` step that migrates the state");
});

test("migration: every step gets a type; a cut step gets its whole text back; a report step goes to the log; a question stays a question", (t) => {
  const p = fixture(t);
  p.migrate();
  const list = p.list();
  assert.equal(list.version, 3);
  for (const one of list.items) for (const s of one.steps) assert.ok(STEP_TYPES.includes(s.type), `#${one.id}.${s.id} typed: ${s.type}`);
  const one = p.item(1);
  const long = one.steps.find((s) => s.id === 2);
  assert.equal(long.type, "todo");
  assert.equal(long.text, LONG, "the whole details back as text");
  assert.equal(long.done, false);
  assert.equal(one.steps.find((s) => s.id === 1).done, true, "a done to-do stays done");
  assert.ok(!openOf(one).some((s) => s.text.startsWith("builder:")), "a report is no open step");
  assert.ok(one.log.some((e) => ["report", "imported"].includes(e.type) && e.text.includes("builder: DONE, 3 files changed")), "the report step is in the log");
  assert.ok(!openOf(one).some((s) => s.type === "todo" && s.text.startsWith("later:")), "an idea is no open to-do");
  assert.ok(everywhere(list).some((text) => String(text).includes("rename the badge")), "the idea's text is kept (parked or an Inbox item)");
  const question = one.steps.find((s) => s.id === 5);
  assert.deepEqual([question.type, question.answer], ["question", null], "`?` at the end and needs set: a question");
  const full = one.steps.find((s) => s.id === 7);
  assert.equal(full.text, FULL, "2000 code points stay a step, whole");
  assert.equal(points(full.text), 2000);
});

test("migration: a step over 2000 code points moves to the log whole as `imported`; the migration prints the to-do it moved", (t) => {
  const p = fixture(t);
  const printed = p.migrate();
  const one = p.item(1);
  // whole or as the old cut stored it (FULL, kept as a step, shares OVER's first 1990 emoji: a prefix test can't tell them apart)
  assert.ok(!one.steps.some((s) => s.text === OVER || s.details === OVER || s.text === OVER.slice(0, 120)), "no step holds it");
  const entry = one.log.find((e) => e.text === OVER);
  assert.ok(entry, "one log entry holds the 2001 code points whole");
  assert.equal(entry.type, "imported");
  assert.equal(entry.at, AT, "its date kept");
  assert.match(printed, /#1\b/, "the moved to-do is printed with its story");
});

test("migration: every log entry typed; `later` → proposal, `moved-in` kept, a note stays a note, the rest imported with text, date, by and old kind", (t) => {
  const p = fixture(t);
  p.migrate();
  const log = p.item(1).log;
  for (const entry of log) {
    assert.ok(LOG_TYPES.includes(entry.type), `typed: ${entry.text.slice(0, 40)} → ${entry.type}`);
    assert.ok(entry.at && entry.by, "at and by on every entry");
  }
  const of = (text) => log.filter((e) => e.text === text);
  for (const old of OLD_LOG) {
    assert.equal(of(old.text).length, 1, `kept whole, once: ${old.text}`);
    assert.equal(of(old.text)[0].at, old.at, `its date: ${old.text}`);
  }
  assert.equal(of(OLD_LOG[4].text)[0].type, "proposal");
  assert.equal(of(OLD_LOG[5].text)[0].type, "moved-in");
  assert.equal(of(OLD_LOG[3].text)[0].type, "note");
  for (const old of [OLD_LOG[6], OLD_LOG[7]]) {
    const entry = of(old.text)[0];
    assert.equal(entry.type, "imported", `${old.text}: imported`);
    assert.equal(entry.by, old.by, "by kept");
    assert.equal(entry.kind, old.kind, "the old kind kept");
  }
  for (const old of OLD_LOG.slice(0, 3)) assert.ok([old.kind, "imported"].includes(of(old.text)[0].type), `${old.kind}: its name or imported`);
  const report = log.find((e) => e.type === "report");
  if (report) assert.ok(report.role && report.verdict, "a typed report has its fields filled");
  const decision = log.find((e) => e.type === "decision");
  if (decision) assert.ok(decision.source, "a typed decision has its source");
});

test("migration: 13 open steps → the story becomes a main with its Done when, 10 stay, 3 move to a new child with moved-in entries", (t) => {
  const p = fixture(t);
  p.migrate();
  const list = p.list();
  const old = p.item(2);
  assert.equal(old.level, "main");
  assert.deepEqual(old.doneWhen, ["the import resumes"]);
  assert.deepEqual(openOf(old).map((s) => s.text), Array.from({ length: 10 }, (_, at) => `Chore ${at + 1}`), "the first 10 stay open");
  const children = list.items.filter((one) => one.parent === 2);
  assert.equal(children.length, 1, "one new child");
  const child = children[0];
  assert.ok(child.id > 10, "a new story");
  assert.deepEqual(openOf(child).map((s) => [s.type, s.text]), [11, 12, 13].map((n) => ["todo", `Chore ${n}`]));
  for (const n of [11, 12, 13]) {
    const moved = old.steps.find((s) => s.id === n);
    assert.equal(moved.resolution?.kind, "moved", `step ${n} resolved moved`);
    assert.equal(Number(moved.resolution.to), child.id);
  }
  const movedIn = child.log.filter((e) => e.type === "moved-in");
  assert.equal(movedIn.length, 3);
  assert.ok(movedIn.every((e) => Number(String(e.from).replace(/^#/, "")) === 2), "from #2");
  assert.ok(old.steps.find((s) => s.id === 14).done, "the done step stays");
});

test("migration: a cap-queued Inbox item returns to To do under its main with a cap fact; old facts are not rewritten", (t) => {
  const p = fixture(t);
  const before = fs.readFileSync(p.factsFile, "utf8");
  p.migrate();
  const queued = p.item(3);
  assert.deepEqual([queued.stage, queued.parent], ["todo", 4]);
  const facts = fs.readFileSync(p.factsFile, "utf8");
  assert.ok(facts.startsWith(before), "the facts already there are unchanged");
  const added = facts.slice(before.length).split("\n").filter(Boolean).map((line) => JSON.parse(line));
  assert.ok(added.some((fact) => fact.story === "3" && /cap/i.test(JSON.stringify(fact))), `a fact naming the cap on #3: ${JSON.stringify(added)}`);
});

test("migration: invariants 4 and 5 are clean on the migrated real-shaped list, and nothing is lost", (t) => {
  const p = fixture(t);
  const old = realShaped();
  p.migrate();
  const run = p.check();
  let data;
  assert.doesNotThrow(() => { data = JSON.parse(run.stdout); }, run.stdout + run.stderr);
  assert.deepEqual(data.breaks.filter((one) => [4, 5].includes(Number(one.invariant))), [], "no story over 10 open steps, no cut text");
  const now = everywhere(p.list()).join("\n");
  // the idea step (#1.4) may become an Inbox item worded by the sweep: its own test checks its words
  for (const text of old.items.flatMap((one) => [...one.steps.filter((s) => !s.text.startsWith("later:")).map((s) => s.details || s.text), ...one.log.map((e) => e.text)])) {
    assert.ok(now.includes(text), `kept whole: ${text.slice(0, 50)}`);
  }
});

test("migration: at 7/7 mains the split still happens and story check lists one Needs-you item", (t) => {
  const mains = Array.from({ length: 7 }, (_, at) => item(at + 1, `Outcome ${at + 1}`, { level: "main", doneWhen: [`outcome ${at + 1} holds`] }));
  const big = item(8, "Eleven open steps", withSteps(Array.from({ length: 11 }, (_, at) => step(at + 1, `Task ${at + 1}`))));
  const p = fixture(t, { version: 2, next: 9, foreign: [], items: [...mains, big] });
  p.migrate();
  assert.equal(p.item(8).level, "main", "promoted over the cap");
  assert.equal(p.list().items.filter((one) => one.parent === 8).length, 1, "with its child");
  assert.equal(p.list().items.filter((one) => one.level === "main" && one.stage !== "done").length, 8);
  const run = spawnSync(process.execPath, [CLI, "story", "check"], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 120000,
    env: { ...process.env, TRICKSTER_GH: path.join(ROOT, "test", "helpers", "fake-gh.js"), FAKE_GH_FILE: path.join(p.dir, "gh prs.json") } });
  const needs = run.stdout.split(/\r?\n/).filter((line) => /needs you/i.test(line));
  assert.equal(needs.length, 1, run.stdout + run.stderr);
  assert.match(needs[0], /main/i);
});

test("migration: a rerun changes no byte of the list or the facts", (t) => {
  const p = fixture(t);
  p.migrate();
  const once = [p.raw(), fs.readFileSync(p.factsFile, "utf8")];
  assert.equal(JSON.parse(once[0]).version, 3);
  p.migrate();
  assert.deepEqual([p.raw(), fs.readFileSync(p.factsFile, "utf8")], once);
});

test("migration: a crash before the write leaves the version 2 list as it was", (t) => {
  const p = fixture(t);
  const before = p.raw();
  const rename = fs.renameSync;
  fs.renameSync = () => { throw Object.assign(new Error("disk gone"), { code: "EIO" }); };
  try { assert.throws(() => p.migrate(), /disk gone/); } finally { fs.renameSync = rename; }
  assert.equal(p.raw(), before);
  assert.equal(JSON.parse(p.raw()).version, 2);
});

test("repair: stories.caps.openPerMain is removed with its one line; a second run changes nothing", () => {
  const LINE = "stories.caps.openPerMain removed: caps now count in-flight stories (stories.caps.inFlightPerMain)";
  const raw = { version: 4, stories: { caps: { openPerMain: 20, mains: 7 } } };
  const repair = REPAIRS.find((one) => typeof one.notice === "function" && one.notice(raw) === LINE);
  assert.ok(repair, "a REPAIRS step prints the line");
  const once = repair.config(raw);
  assert.deepEqual(once, { version: 4, stories: { caps: { mains: 7 } } });
  assert.equal(repair.notice(once), null);
  assert.deepEqual(repair.config(once), once);
});
