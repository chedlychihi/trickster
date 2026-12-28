// Journey light-archive (docs/specs/keep-light.md, values 6 and 7): a done story's long texts move to <state>/archive.jsonl
// and no text is ever lost. `trickster cleanup` is the run that archives. Pinned here: the row's `archived.from` and
// `archived.bytes` are the line's byte offset and length in archive.jsonl. Every child ends before its test does.
const test = require("node:test");
const { commitFor } = require("../helpers/tick");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn, spawnSync } = require("node:child_process");
const { ROOT, projectTemplate, minimalConfig } = require("../helpers/project");

const CLI = path.join(ROOT, "bin", "trickster.js");
const lib = (...parts) => require(path.join(ROOT, "scripts", ...parts));
const template = projectTemplate();
test.after(() => { template.check(); template.dispose(); });

const ago = (days) => new Date(Date.now() - days * 86400000).toISOString();
/** A story done `days` ago; its moved texts are marked DETAILS-n, SECOND-n, LOG-n and STEP-n */
const story = (id, days = 20, more = {}) => ({
  id, title: `Story ${id}`, kind: "feature", level: "story", details: `DETAILS-${id} first sentence. SECOND-${id} ${"long ".repeat(600)}`,
  steps: [{ id: 1, type: "task", text: `STEP-${id}`, done: true }], nextStep: 2, log: [{ kind: "note", by: "claude", at: ago(days + 1), text: `LOG-${id}` }],
  doneWhen: [], order: id, by: "claude", addedAt: ago(days + 2), updatedAt: ago(days), touchedAt: ago(days), doneAt: ago(days),
  resolution: { kind: "done", by: "claude", at: ago(days) }, ...more,
});
const open = (id, more = {}) => story(id, 1, { doneAt: null, resolution: undefined, ...more });
const marks = (id) => [`DETAILS-${id}`, `SECOND-${id}`, `LOG-${id}`, `STEP-${id}`];

function fixture(t, items, list = {}) {
  const p = template.copy(t);
  const state = path.join(p.main, ".trickster");
  fs.mkdirSync(state);
  const file = path.join(state, "stories.json");
  const write = (value) => fs.writeFileSync(file, JSON.stringify(value));
  write({ version: 3, next: 100, items, foreign: [], ...list });
  const run = (...args) => spawnSync(process.execPath, [CLI, ...args], { cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 60000 });
  const ok = (...args) => { const done = run(...args); assert.equal(done.status, 0, `${args.join(" ")}: ${done.stdout}${done.stderr}`); return done.stdout; };
  const read = () => JSON.parse(fs.readFileSync(file, "utf8"));
  const row = (id) => read().items.find((one) => one.id === id);
  const patch = (id, change) => { const all = read(); Object.assign(all.items.find((one) => one.id === id), change); write(all); };
  const archive = path.join(state, "archive.jsonl"), copy = path.join(state, "backups", "archive.jsonl");
  /** The line a row's mark points at */
  const line = (id) => { const at = row(id).archived; return fs.readFileSync(archive).subarray(at.from, at.from + at.bytes).toString("utf8"); };
  const whole = (id) => ok("story", "show", String(id), "--full");
  return { ...p, state, file, write, run, ok, read, row, patch, archive, copy, line, whole };
}
const has = (text, words, why = "") => { for (const word of words) assert.ok(text.includes(word), `${word} is lost ${why}\n${text.slice(0, 1500)}`); };
const times = (text, word) => text.split(word).length - 1;

test("cleanup moves a long-done story's texts to the archive and its copy and leaves a small row; a dry run moves nothing", { timeout: 120000 }, (t) => {
  const p = fixture(t, [story(1, 20, { details: `DETAILS-1 first sentence. SECOND-1 see docs/specs/alpha.md and #4321. ${"long ".repeat(600)}` }),
    story(2, 20, { about: "the user's own line" })]);
  const before = fs.readFileSync(p.file, "utf8");
  p.ok("cleanup", "--dry-run");
  assert.equal(fs.readFileSync(p.file, "utf8"), before, "a dry run changes nothing");
  p.ok("cleanup");
  const row = p.row(1);
  assert.ok(row.archived, "story 1 is marked archived");
  assert.deepEqual([row.details || "", row.log || [], row.steps || []], ["", [], []]);
  assert.ok(row.archived.at && row.archived.bytes > 0 && row.progress !== undefined, JSON.stringify(row));
  has(JSON.stringify(row.archived.names), ["alpha.md", "4321"], "from the row's names");
  assert.match(row.gist, /DETAILS-1 first sentence/);
  assert.doesNotMatch(row.gist, /SECOND-1/);
  assert.equal(p.row(2).about, "the user's own line");
  assert.ok(Buffer.byteLength(JSON.stringify(row)) <= 1536, "1.5 KB a row at most");
  has(p.line(1), marks(1), "from the archive line");
  assert.equal(fs.readFileSync(p.copy, "utf8"), fs.readFileSync(p.archive, "utf8"), "the copy holds the same lines");
});

test("a story that is not finished with stays whole: open steps and retro entries, an awaited one, punch list, the line's count, no finish time, recent", { timeout: 120000 }, (t) => {
  const learn = { title: "Learn 2026-01-01: shell x3: quoting", resolution: { kind: "wont-do", by: "you", at: ago(20) } };
  const retro = (closed) => ({ type: "retro", kind: "retro", by: "claude", at: ago(30), signal: "correction", subject: "u", text: "retro", ...(closed ? { closed: { at: ago(29), by: "retro" } } : {}) });
  const p = fixture(t, [
    story(14, 20, { steps: [{ id: 1, type: "task", text: "open", done: false }] }),
    story(15, 20, { log: [retro(false)] }),
    story(16), open(17, { after: [{ id: 16, name: "Story 16" }] }),
    story(18, 20, { title: "Punch list: speed" }),
    story(19),
    story(20, 20, { doneAt: null, resolution: { kind: "done", by: "claude" } }),
    story(21, 20, learn),
    story(22, 13),
    story(30, 15), story(31, 40, { ...learn, resolution: { ...learn.resolution, at: ago(40) } }),
    story(32, 20, { resolution: { kind: "wont-do", by: "you", at: ago(20) } }), story(33, 20, { log: [retro(true)] }),
  ], { batch: { name: "n", goal: null, ids: [19], at: ago(25) } }); // the line's stretch holds #19's finish: its count needs it
  p.ok("cleanup");
  assert.deepEqual(p.read().items.filter((one) => one.archived).map((one) => one.id).sort((a, b) => a - b), [30, 31, 32, 33]);
});

test("archiveDays 0 archives nothing more and what is archived stays readable", { timeout: 120000 }, (t) => {
  const p = fixture(t, [story(1), story(2, 1)]);
  p.ok("cleanup");
  assert.ok(p.row(1).archived);
  fs.writeFileSync(path.join(p.main, "trickster.config.json"), minimalConfig({ version: lib("lib", "config.js").FORMAT, work: { profiles: { normal: { archiveDays: 0 } } } }));
  p.patch(2, { doneAt: ago(100), resolution: { kind: "done", by: "claude", at: ago(100) } });
  p.ok("cleanup");
  assert.ok(!p.row(2).archived, "story 2 stays whole");
  has(p.whole(1), marks(1));
});

test("an archived story keeps every text in show, log and its window, keeps its document, and costs one line to read", { timeout: 120000 }, async (t) => {
  const p = fixture(t, [story(1, 20, { details: "DETAILS-1 first sentence. SECOND-1 docs/specs/alpha.md" }), story(2), story(3)]);
  fs.mkdirSync(path.join(p.main, "docs", "specs"), { recursive: true });
  fs.writeFileSync(path.join(p.main, "docs", "specs", "alpha.md"), "# Alpha\n");
  p.ok("cleanup");
  assert.ok(p.row(1).archived);
  has(p.whole(1), marks(1), "in story show");
  has(p.ok("story", "log", "1"), ["LOG-1"], "in story log");

  const { serve, ask, json } = require("../helpers/dashboard-live");
  const dashboard = await serve(t, p.main);
  lib("story", "facts.js").appendFact(lib("story", "store.js").openStore(p.main).factsFile, { story: "1", kind: "spec-agreed", by: "hook", via: "hook", data: { spec: "docs/specs/alpha.md" } }, Date.now());
  assert.equal(json(await ask(dashboard, "/api/state/story/1")).docs.spec, "alpha.md", "the spec still belongs to story 1"); // the listing leaves specs out (#965)
  assert.equal((await ask(dashboard, "/api/reports/spec/alpha.md")).status, 200, "and still opens");
  const window = json(await ask(dashboard, "/api/state/story/2"));
  has(JSON.stringify([window.details, window.steps, window.log]), marks(2), "in the story window");

  const store = lib("story", "store.js").openStore(p.main);
  const item = store.read().items.find((one) => one.id === 3);
  const fds = new Set(), real = { open: fs.openSync, read: fs.readSync, file: fs.readFileSync };
  let bytes = 0;
  const archived = (file) => typeof file === "string" && path.basename(file) === "archive.jsonl";
  t.mock.method(fs, "openSync", (file, ...rest) => { const fd = real.open(file, ...rest); if (archived(file)) fds.add(fd); else fds.delete(fd); return fd; });
  t.mock.method(fs, "readSync", (fd, ...rest) => { const got = real.read(fd, ...rest); if (fds.has(fd)) bytes += got; return got; });
  t.mock.method(fs, "readFileSync", (file, ...rest) => { const got = real.file(file, ...rest); if (archived(file) || fds.has(file)) bytes += Buffer.byteLength(got); return got; });
  const got = store.whole(item);
  t.mock.restoreAll();
  has(JSON.stringify(got), marks(3), "from store.whole");
  assert.equal(bytes, item.archived.bytes, "only that line is read");
});

test("writing to an archived story makes it whole in the same write; reopened, it stays whole", { timeout: 120000 }, (t) => {
  const p = fixture(t, [1, 2, 3, 4, 5, 6].map((id) => story(id)));
  p.ok("cleanup");
  assert.ok(p.read().items.every((one) => one.archived), "all archived");
  p.ok("story", "tick", "1.1", commitFor(p.main, 1)); // the step it names is in the archive
  has(JSON.stringify(p.row(1)), marks(1), "after ticking a step");
  assert.ok(!p.row(1).archived);
  p.ok("story", "set", "2", "--details", "NEW-DETAILS");
  has(p.whole(2), ["NEW-DETAILS", "LOG-2", "STEP-2"], "after new details");
  assert.doesNotMatch(p.whole(2), /DETAILS-2\b.*first|SECOND-2/, "the new details replace the old ones");
  p.ok("story", "reopen", "5", "one more thing");
  has(JSON.stringify(p.row(5)), marks(5), "after reopen");
  // whoever reopened it: any write of the list makes a row that is not done whole
  lib("story", "store.js").openStore(p.main).change((list) => ({ status: 200, list: { ...list, items: list.items.map((one) => {
    if (one.id !== 6) return one;
    const { resolution, ...rest } = one;
    return { ...rest, doneAt: null };
  }) } }));
  has(JSON.stringify(p.row(6)), marks(6), "after another reopen");
  p.ok("cleanup");
  assert.ok(p.row(1).archived && !p.row(5).archived, "story 1 is archived again, the reopened one is not");
  has(p.line(1), marks(1));
});

test("two runs at once write one line and one mark a story, and a note written meanwhile is kept", { timeout: 120000 }, async (t) => {
  const ids = [1, 2, 3, 4, 5, 6, 7, 8];
  const p = fixture(t, ids.map((id) => story(id)));
  const start = (...args) => new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [CLI, ...args], { cwd: p.main, windowsHide: true, stdio: "ignore", timeout: 60000 });
    t.after(() => child.kill());
    child.on("error", reject);
    child.on("close", resolve);
  });
  assert.deepEqual(await Promise.all([start("cleanup"), start("cleanup"), start("story", "note", "8", "NOTE-8")]).then((codes) => codes.slice(2)), [0]);
  const lines = fs.readFileSync(p.archive, "utf8").split("\n").filter(Boolean);
  for (const id of ids) assert.ok(lines.filter((one) => one.includes(`LOG-${id}`)).length <= 1, `two lines for story ${id}`);
  for (const id of ids.slice(0, 7)) assert.ok(p.row(id).archived, `story ${id}`);
  has(p.whole(8), [...marks(8), "NOTE-8"]);
});

// the order the two-runs test can meet by chance: the note makes the row whole, the next run archives it again
test("a note between two runs adds no second line, and both stay readable", { timeout: 120000 }, (t) => {
  const p = fixture(t, [story(8)]);
  p.ok("cleanup");
  p.ok("story", "note", "8", "NOTE-8");
  p.ok("cleanup");
  assert.equal(fs.readFileSync(p.archive, "utf8").split("\n").filter(Boolean).length, 1);
  assert.ok(p.row(8).archived, "archived again");
  has(p.whole(8), [...marks(8), "NOTE-8"]);
});

test("a stop after the append, a torn line and an older version's additions lose no text", { timeout: 120000 }, (t) => {
  const p = fixture(t, [story(1), story(2, 1)]);
  const before = fs.readFileSync(p.file);
  p.ok("cleanup");
  assert.ok(p.row(1).archived);
  fs.writeFileSync(p.file, before); // stopped between the archive's append and the list's write
  has(p.whole(1), marks(1), "before the next run");
  p.ok("cleanup");
  has(p.line(1), marks(1), "after the next run");
  fs.appendFileSync(p.archive, '{"id":2,"details":"torn');
  p.patch(2, { doneAt: ago(20), resolution: { kind: "done", by: "claude", at: ago(20) } });
  p.ok("cleanup");
  assert.ok(p.row(2).archived);
  has(p.line(2), marks(2), "after a torn line");
  has(p.whole(1), marks(1), "after a torn line");
});

test("late additions join after the archived texts, a step id or text once, and the next line holds everything", { timeout: 120000 }, (t) => {
  const p = fixture(t, [story(1)]);
  p.ok("cleanup");
  assert.ok(p.row(1).archived);
  const old = { kind: "note", by: "claude", at: ago(21), text: "LOG-1" };
  p.patch(1, { log: [old, { kind: "note", by: "claude", at: ago(15), text: "LATE-LOG" }], steps: [{ id: 1, type: "task", text: "ROW-STEP", done: true }] });
  const shown = p.whole(1);
  has(shown, ["DETAILS-1", "LOG-1", "LATE-LOG", "ROW-STEP"], "after the join");
  assert.ok(shown.indexOf("LOG-1") < shown.indexOf("LATE-LOG"), "archived texts first");
  assert.equal(times(shown, "LOG-1"), 1, "a text once");
  assert.ok(!shown.includes("STEP-1"), "the row's step 1 wins");
  p.ok("cleanup");
  assert.deepEqual([p.row(1).log || [], p.row(1).steps || []], [[], []]);
  has(p.line(1), ["DETAILS-1", "SECOND-1", "LOG-1", "LATE-LOG", "ROW-STEP"], "from one line");
});

test("a deleted archive is read from its copy; with both gone the story says so, keeps its mark, and such a copy is not restored", { timeout: 120000 }, (t) => {
  const p = fixture(t, [story(1), open(2)]);
  p.ok("cleanup");
  assert.ok(p.row(1).archived);
  fs.rmSync(p.archive);
  has(p.whole(1), marks(1), "with the archive deleted");
  p.ok("story", "note", "2", "a write, so a copy of the archived list is taken");
  const Copies = lib("story", "copies.js");
  const copyName = Copies.listCopies(p.state).map((one) => one.name).filter((name) => !name.startsWith("daily/")).at(-1);
  fs.rmSync(p.copy);
  assert.match(p.whole(1), /archived text not found/i);
  const mark = p.row(1).archived;
  p.run("cleanup");
  assert.deepEqual(p.row(1).archived, mark, "the mark stays");
  assert.ok(!fs.existsSync(p.archive) || !fs.readFileSync(p.archive, "utf8").includes("Story 1"), "no new line");
  const list = fs.readFileSync(p.file, "utf8");
  const restored = p.run("story", "restore", copyName);
  assert.notEqual(restored.status, 0, restored.stdout);
  assert.equal(fs.readFileSync(p.file, "utf8"), list, "the list is unchanged");
});

test("doctor --restore marks a done story with an archive line archived again, and its texts are whole", { timeout: 120000 }, (t) => {
  const p = fixture(t, [story(1)]);
  p.ok("cleanup");
  assert.ok(p.row(1).archived);
  const facts = [["added", { title: "Story 1", details: "DETAILS-1 first sentence." }], ["resolved", { kind: "done" }]];
  fs.writeFileSync(path.join(p.state, "facts.jsonl"), facts.map(([kind, data], n) => `${JSON.stringify({ ts: ago(22 - n), story: "a-1", kind, by: "claude", data })}\n`).join(""));
  fs.rmSync(p.file);
  const prs = path.join(p.dir, "prs.json");
  fs.writeFileSync(prs, "[]");
  const env = { ...process.env, TRICKSTER_GH: path.join(ROOT, "test", "helpers", "fake-gh.js"), FAKE_GH_FILE: prs };
  const done = spawnSync(process.execPath, [CLI, "doctor", "--restore", "--clone", "a"], { cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 60000, env });
  assert.equal(done.status, 0, done.stdout + done.stderr);
  assert.ok(p.row(1).archived, JSON.stringify(p.row(1)));
  assert.equal(p.row(1).details || "", "", "the fact's clipped details do not come back");
  has(p.whole(1), marks(1), "after a restore");
});

test("retro gather reads an archived story's decisions when the period reaches past the archive", { timeout: 120000 }, (t) => {
  const decision = { kind: "decision", by: "you", at: ago(21), text: "Playbook: ARCHIVED-DECISION" };
  const p = fixture(t, [story(1, 20, { log: [decision] })]);
  p.ok("cleanup");
  assert.ok(p.row(1).archived);
  const out = path.join(p.dir, "gathered.json");
  p.ok("story", "retro", "gather", "--since", ago(30).slice(0, 10), "--out", out);
  has(fs.readFileSync(out, "utf8"), ["ARCHIVED-DECISION"], "from the retro");
});
