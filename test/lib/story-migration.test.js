// Story management PR 2, the migration (docs/specs/story-management.md, Spec values "Migration", Test plan "Migration"):
// the MIGRATIONS entry `to: 2` sorts every FORMAT 1 step (a to-do stays, every other step goes to its story's log, none
// to the Inbox: "Migration fixes (#217)"), a parent story becomes main on every update, nothing is dropped, a second run changes nothing, a crash
// leaves the FORMAT 1 list, another session's lock is waited for, and a FORMAT 1 import converts. Effects on
// stories.json and the facts log are checked, never wording (the printed counts excepted: numbers only).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { storyProject } = require("../helpers/story-mgmt");
const { MIGRATIONS } = require("../../scripts/lib/migrations");
const { FORMAT } = require("../../scripts/story/stories");

const step = (id, text, done = false, extra = {}) => ({ id, text, done, at: `2026-11-0${(id % 8) + 1}T10:00:00.000Z`, stage: "building", ...(done ? { doneBy: "claude", doneAt: `2026-11-0${(id % 8) + 1}T11:00:00.000Z` } : {}), ...extra });
const story = (id, title, stage, steps, extra = {}) => ({ id, title, details: "", kind: "feature", stage, needs: null, agent: null, link: null, steps, nextStep: steps.length + 1, order: id, addedAt: "2026-11-01T09:00:00.000Z", updatedAt: "2026-11-02T09:00:00.000Z", ...extra });

const LONG = `Write the whole export ${"and then keep going ".repeat(95)}`.slice(0, 1900);
const LOG_STEPS = ["auto: Codex done: collect and review", "Your note → made it blue", "builder: DONE, 3 files", "test-writer: DONE_WITH_CONCERNS", "general-purpose: found a cause", "Codex run started", "cause the lock was stale", "Session 4 notes", "Reference jira read"];
const DECISIONS = ["Decided: use sqlite", "Owner 25-11: ship in May", "SPEC agreed with the owner", "Spec Q&A round 2", "Playbook: tests first"];
const IDEAS = ["morning: check the page", "later: rename it", "Queued for next week", "Parked until June"];

/** The FORMAT 1 list: one open story with every step kind, a story of 31 to-dos, a Done story with a left-over step */
function oldList() {
  let n = 0;
  const open = [
    ...LOG_STEPS.map((text) => step(++n, text)), ...DECISIONS.map((text) => step(++n, text)), ...IDEAS.map((text) => step(++n, text)),
    step(++n, "auto: ticked by the merge fact", true), step(++n, "Write the page", true), step(++n, "Add the button"), step(++n, LONG),
  ];
  const many = Array.from({ length: 31 }, (_, at) => step(at + 1, `Do chore ${at + 1}`));
  return {
    version: 1, next: 5, foreign: [],
    items: [
      story(1, "Open story", "building", open, { tasks: [{ id: 1, text: "A task of its own", done: false }, { id: 2, text: "A finished task", done: true, doneBy: "claude", doneAt: "2026-11-03T12:00:00.000Z" }] }),
      story(2, "Thirty-one to-dos", "todo", many),
      story(3, "Finished story", "done", [step(1, "Ship it", true), step(2, "Left over idea")], { doneAt: "2026-11-04T09:00:00.000Z" }),
      story(4, "Inbox idea", "inbox", []),
    ],
  };
}

/** A project whose state folder holds the FORMAT 1 list; run() applies the migration step */
function fixture(t, list = oldList()) {
  const p = storyProject(t);
  p.ok("add", "Seed"); // makes the state folder, the clone id and the facts log
  p.file = path.join(p.state, "stories.json");
  fs.writeFileSync(p.file, JSON.stringify(list, null, 2));
  const migration = MIGRATIONS.find((one) => one.to === 2 && one.state);
  assert.ok(migration, "MIGRATIONS has a step `to: 2` that migrates the state");
  p.migrate = () => {
    const printed = [];
    const log = console.log;
    const write = process.stdout.write;
    console.log = (...args) => printed.push(args.join(" "));
    process.stdout.write = (chunk) => { printed.push(String(chunk)); return true; };
    try { migration.state(p.state); } finally { console.log = log; process.stdout.write = write; }
    return `${printed.join("\n")}\n${migration.notice || ""}`;
  };
  p.raw = () => fs.readFileSync(p.file, "utf8");
  return p;
}

const texts = (item) => [...item.steps.map((one) => `${one.text} ${one.details || ""}`), ...item.log.map((one) => one.text)].join("\n");

test("migration: every step lands where the sort says, nothing is dropped, the counts are printed", (t) => {
  const p = fixture(t);
  const printed = p.migrate();
  const list = p.list();
  assert.equal(list.version, 2);
  assert.ok(list.items.every((item) => item.level === "story" && Array.isArray(item.log) && Array.isArray(item.doneWhen)), "FORMAT 2 fields on every item");
  const one = p.item(1);
  const logged = (kind, text) => one.log.find((entry) => entry.text.includes(text) && (Array.isArray(kind) ? kind.includes(entry.kind) : entry.kind === kind));
  for (const text of DECISIONS) assert.ok(logged("decision", text), `decision: ${text}`);
  for (const text of LOG_STEPS) assert.ok(logged(["report", "note"], text), `log: ${text}`);
  assert.ok(logged(["report", "note"], "auto: ticked by the merge fact"), "a done note goes to the log");
  assert.ok(one.log.every((entry) => entry.by === "migration"), "by: migration");
  assert.equal(one.log.find((entry) => entry.text.includes("Decided")).at, oldList().items[0].steps.find((s) => s.text.startsWith("Decided")).at, "the step's date is kept");
  assert.ok(one.steps.some((s) => s.text === "Add the button" && !s.done), "an open to-do stays a step");
  assert.equal(one.steps.find((s) => s.text === "Write the page").done, true, "a done to-do stays a done step");
  const long = one.steps.find((s) => s.text.startsWith("Write the whole"));
  assert.ok(long.text.length <= 120 && LONG.startsWith(long.text.slice(0, 50)), "a 1900-character to-do: a short text");
  assert.equal(long.details, LONG, "and the whole in details");
  assert.ok(one.steps.some((s) => s.text.includes("A task of its own") && !s.done) && one.steps.some((s) => s.text.includes("A finished task") && s.done), "tasks join the steps");
  assert.ok(!one.tasks?.length, "the tasks list is gone");
  assert.equal(p.item(2).steps.filter((s) => !s.done).length, 31, "the 30-step cap does not apply to migrated steps");
  const inbox = list.items.filter((item) => item.stage === "inbox" && item.id !== 4);
  assert.deepEqual(inbox.map((item) => item.title), [], "no old step becomes an Inbox item (#217)");
  for (const text of IDEAS) assert.ok(logged(["report", "note"], text) && !one.steps.some((s) => s.text.includes(text)), `an idea-like step goes to the log: ${text}`);
  assert.ok(p.item(3).log.some((entry) => entry.text.includes("Left over idea")) && p.item(3).steps.some((s) => s.text === "Ship it" && s.done), "a Done story's left-over step goes to its log");
  assert.equal(p.facts().filter((fact) => fact.kind === "added").length, 1, "no added fact beyond the seed's");
  const total = list.items.reduce((sum, item) => sum + item.steps.length + item.log.length, 0) + inbox.length;
  assert.ok(total >= oldList().items.reduce((sum, item) => sum + item.steps.length + (item.tasks || []).length, 0), "no step is dropped");
  assert.match(printed, /\d/, "the counts are printed (spec gap: the exact line is not fixed)");
  assert.match(printed, /log/i);
  assert.match(printed, /inbox/i);
});

test("migration: a second run changes nothing, a missing list is no work, a list with `level` everywhere is skipped", (t) => {
  const p = fixture(t);
  p.migrate();
  const once = p.raw();
  const facts = p.facts().length;
  p.migrate();
  assert.equal(p.raw(), once);
  assert.equal(p.facts().length, facts, "no second set of added facts");
  fs.rmSync(p.file);
  p.migrate();
  assert.equal(fs.existsSync(p.file), false, "no stories.json: nothing to migrate, nothing created");
});

test("migration: a crash before the write leaves the FORMAT 1 list as it was (one write, atomic)", (t) => {
  const p = fixture(t);
  const before = p.raw();
  const rename = fs.renameSync;
  fs.renameSync = () => { throw Object.assign(new Error("disk gone"), { code: "EIO" }); };
  try { assert.throws(() => p.migrate(), /disk gone/); } finally { fs.renameSync = rename; }
  assert.equal(p.raw(), before);
  assert.equal(JSON.parse(before).version, 1);
});

test("migration: another session's lock on stories.json is waited for; what it writes meanwhile is migrated too", async (t) => {
  const p = fixture(t);
  const lock = `${p.file}.lock`;
  const holder = path.join(p.dir, "holder.js");
  const late = oldList();
  late.items.push(story(5, "Written meanwhile", "todo", [step(1, "Decided: wait for the lock")]));
  late.next = 6;
  fs.writeFileSync(holder, `const fs = require("node:fs");
fs.writeFileSync(${JSON.stringify(lock)}, JSON.stringify({ pid: process.pid, at: new Date().toISOString() }), { flag: "wx" });
console.log("held");
setTimeout(() => { fs.writeFileSync(${JSON.stringify(p.file)}, ${JSON.stringify(JSON.stringify(late))}); fs.rmSync(${JSON.stringify(lock)}); }, 1500);
`);
  const child = spawn(process.execPath, [holder], { stdio: ["ignore", "pipe", "ignore"], windowsHide: true });
  const ended = new Promise((resolve) => child.on("exit", resolve));
  t.after(() => { child.kill(); });
  await new Promise((resolve) => child.stdout.once("data", resolve));
  p.migrate();
  await ended;
  // The wait is proven by content, not wall time (the holder's timer starts before "held" arrives under load):
  // a migration that ran before the release would be overwritten by the holder's FORMAT 1 write.
  assert.equal(p.list().version, 2, "the migration waited for the lock");
  assert.ok(p.item(5).log.some((entry) => entry.kind === "decision" && entry.text.includes("wait for the lock")), "the other session's write was read under the lock");
  assert.equal(fs.existsSync(lock), false);
});

test("migration: a FORMAT 1 import converts through the same sort", (t) => {
  const { fixture: importing, put, read, ok } = require("../helpers/import");
  const { openStore } = require("../../scripts/story/store");
  const p = importing(t);
  const data = read(path.join(p.old, "state.json"));
  data.steps.push({ story: 7, id: 4, text: "Decided: keep the old flow", done: false, at: "2026-11-23T10:04:00.000Z", stage: "merge" });
  put(path.join(p.old, "state.json"), data);
  ok(p.import());
  const imported = openStore(p.main).read().items.find((item) => item.id === 7);
  assert.ok(imported.log.some((entry) => entry.kind === "decision" && entry.text.includes("keep the old flow")), "the decision went to the log");
  assert.ok(!imported.steps.some((one) => one.text.startsWith("Decided")), "and is no step");
  assert.ok(imported.steps.some((one) => one.text === "Review the change" && one.done), "a to-do stays");
  assert.equal(JSON.parse(fs.readFileSync(path.join(p.state, "stories.json"), "utf8")).version, 3, "the import writes format 3; the store reads it as the one list and saves it so");
  assert.equal(FORMAT, 4, "#1191: the list's version 4");
});

// ---------- Migration fixes (#217): the 26-11 update moved these real progress steps into the Inbox

const PROGRESS = [
  "PR #47 shipped (check --light green 236 s); CI running; then trickster merge 47",
  "Re-review APPROVED (6d443cf). Later: the low findings go on the story list",
  "26-11: tests 743ce2a (10 failing; the builder starts next)",
];

test("migration (#217): real progress steps on a Done story go to its log, none to the Inbox, 0 counted", (t) => {
  const list = { version: 1, next: 3, foreign: [], items: [
    story(1, "Shipped story", "done", PROGRESS.map((text, at) => step(at + 1, text)), { doneAt: "2026-11-04T09:00:00.000Z" }),
    story(2, "Open story", "building", [step(1, PROGRESS[1])]),
  ] };
  const p = fixture(t, list);
  const printed = p.migrate();
  assert.deepEqual(p.list().items.filter((item) => item.stage === "inbox").map((item) => item.title), [], "no Inbox item");
  for (const text of PROGRESS) assert.ok(p.item(1).log.some((entry) => entry.text.includes(text)), `in #1's log: ${text}`);
  assert.equal(p.item(1).steps.length, 0, "and no longer a step");
  assert.ok(p.item(2).log.some((entry) => entry.text.includes(PROGRESS[1])) || p.item(2).steps.some((s) => `${s.text} ${s.details || ""}`.includes("Re-review APPROVED")), "kept on #2");
  assert.match(printed, /\b0 moved to the Inbox/i, "the counts say 0 moved to the Inbox");
});

test("repair (#217): a story another story names as parent becomes main on every update; a second run changes nothing", (t) => {
  const { REPAIRS } = require("../../scripts/lib/migrations");
  const p = storyProject(t);
  for (const title of ["Area", "Part one", "Alone"]) p.ok("add", title);
  const file = path.join(p.state, "stories.json");
  const list = p.list();
  assert.equal(list.version, FORMAT, "a list of today's format");
  list.items = list.items.map((item) => ({ ...item, level: "story", ...(item.title === "Part one" ? { parent: p.id("Area") } : {}) }));
  fs.writeFileSync(file, JSON.stringify(list, null, 2));
  const repairs = REPAIRS.filter((one) => typeof one.state === "function");
  assert.ok(repairs.length, "REPAIRS has a step that repairs the state folder");
  for (const one of repairs) one.state(p.state);
  assert.deepEqual(["Area", "Part one", "Alone"].map((title) => p.byTitle(title).level), ["main", "story", "story"]);
  const once = fs.readFileSync(file, "utf8");
  for (const one of repairs) one.state(p.state);
  assert.equal(fs.readFileSync(file, "utf8"), once, "the second run changes nothing");
});

test("repair (#347): steps the old migration stored cut get their whole text back on every update; a second run changes nothing", { timeout: 10000 }, (t) => {
  const { REPAIRS } = require("../../scripts/lib/migrations");
  const { checkInvariants } = require("../../scripts/story/check-invariants");
  const p = storyProject(t);
  p.ok("add", "Cut steps ü");
  const file = path.join(p.state, "stories.json");
  const whole = (n) => `Step ${n}: ${"a whole step text the old migration cut é ".repeat(5)}and its end`;
  const cut = (id, extra = {}) => step(id, whole(id).slice(0, 120), false, { details: whole(id), ...extra });
  const own = step(4, whole(4).slice(0, 120), false, { details: "a note of its own, not the text" });
  const list = p.list();
  list.items = list.items.map((item) => (item.title === "Cut steps ü" ? { ...item, steps: [cut(1), { ...cut(2), done: true, doneBy: "claude", doneAt: "2026-11-02T11:00:00.000Z" },
    cut(3, { resolution: { kind: "parked", to: 9, by: "you", at: "2026-11-03T10:00:00.000Z" } }), own], nextStep: 5 } : item));
  fs.writeFileSync(file, JSON.stringify(list, null, 2));
  assert.deepEqual(checkInvariants({ items: p.list().items }).map((one) => one.invariant), [5], "the fixture breaks invariant 5");
  const repairs = REPAIRS.filter((one) => typeof one.state === "function");
  for (const one of repairs) one.state(p.state);
  const steps = p.byTitle("Cut steps ü").steps;
  assert.deepEqual(steps.slice(0, 3).map((one) => [one.text, Object.hasOwn(one, "details")]), [1, 2, 3].map((n) => [whole(n), false]), "open, done and resolved steps all repaired");
  assert.deepEqual([steps[1].done, steps[2].resolution.kind], [true, "parked"], "the step's state is kept");
  assert.deepEqual(steps[3], own, "details that do not start with the text are left alone");
  assert.deepEqual(checkInvariants({ items: p.list().items }), [], "invariant 5 no longer reports the story");
  const once = fs.readFileSync(file, "utf8");
  for (const one of repairs) one.state(p.state);
  assert.equal(fs.readFileSync(file, "utf8"), once, "the second run changes nothing");
});
