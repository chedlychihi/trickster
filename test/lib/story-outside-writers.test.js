// early: checks every story writer
// Story truth part 0a, rows a15-a22 (spec story-truth-part0 A4, story #696): the writers of stories.json that do not
// go through store.change (the REPAIRS state steps, the format 2, 4, 5 and 8 state migrations, the update's backup restore)
// each append a baseline line after their last write, so `story check` stays clean after a legit write; and the rule that
// every file under scripts/ writing the list is a known writer. A project per test (spaces, non-ASCII letters); the
// fixtures write the list by hand and its baseline by hand (helpers/outside.js), never through the product's function.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { simplify, migrating, story, AT, ROOT } = require("../helpers/simplify");
const { PIN } = require("../helpers/project");
const O = require("../helpers/outside");

const T = { timeout: 180000 };
const lib = (...names) => require(path.join(ROOT, "scripts", ...names));
const last = (p) => O.baselines(p).at(-1);
const old = (id, fields = {}) => story(id, { stage: "todo", stageLog: [{ stage: "todo", at: AT, by: "you" }], ...fields });
const quiet = (t) => t.mock.method(console, "log", () => {});

/** the list written by hand with its baseline (no tool wrote it), then `fn` runs a legit writer; returns the baseline lines before it */
function legit(t, p, fn) {
  quiet(t);
  O.handBaseline(p);
  const before = O.baselines(p).length;
  fn();
  return before;
}
/** the writer left a baseline line that matches the list and facts on disk, never outside; check says nothing */
function assertBaselined(p, before) {
  const line = last(p);
  assert.ok(O.baselines(p).length > before, "a baseline line after the writer's last write");
  assert.equal(line.wrote, O.sha(O.listBytes(p)));
  assert.equal(line.facts, O.factsCount(p));
  assert.equal(typeof line.cmd, "string");
  assert.equal(Object.hasOwn(line, "outside"), false, "a legit writer is never outside");
  const { done, json } = O.checkJson(p);
  assert.equal(json?.outside, null, `check is clean: ${done.stdout}`);
}

const repairs = () => lib("lib", "migrations.js").REPAIRS.filter((one) => typeof one.state === "function");
const step = (to) => lib("lib", "migrations.js").MIGRATIONS.find((one) => one.to === to && typeof one.state === "function");

test("a15: migrations.js REPAIRS step 'parents became main' leaves a baseline line; check is clean", T, (t) => {
  const p = simplify(t);
  p.seed([story(1), story(2, { parent: 1 })]);
  const before = legit(t, p, () => { for (const one of repairs()) one.state(p.state); });
  assert.equal(p.list().items.find((one) => one.id === 1).level, "main", "the step changed the list");
  assertBaselined(p, before);
});

test("a16: migrations.js REPAIRS step 'cut steps get their whole text' leaves a baseline line; check is clean", T, (t) => {
  const p = simplify(t);
  const text = "x".repeat(120);
  p.seed([story(1, { nextStep: 2, steps: [{ id: 1, type: "task", text, details: `${text} and the rest of it`, done: false, at: AT, addedAt: AT }] })]);
  const before = legit(t, p, () => { for (const one of repairs()) one.state(p.state); });
  assert.ok(p.list().items[0].steps[0].text.endsWith("the rest of it"), "the step changed the list");
  assertBaselined(p, before);
});

test("a16: migrations.js REPAIRS step 'hidden flag gone' (#732) leaves a baseline line; check is clean", T, (t) => {
  const p = simplify(t);
  p.seed([story(1, { inbox: true, hidden: true })]);
  const before = legit(t, p, () => { for (const one of repairs()) one.state(p.state); });
  assert.ok(!("hidden" in p.list().items[0]), "the step changed the list");
  assertBaselined(p, before);
});

test("a17: migrate-steps (MIGRATIONS to 2) leaves a baseline line; check is clean", T, (t) => {
  const p = simplify(t);
  const item = { id: 1, title: "Old", details: "", kind: "feature", stage: "building", needs: null, agent: null, link: null, nextStep: 3, order: 1, addedAt: AT, updatedAt: AT,
    steps: [{ id: 1, text: "Write the page", done: false, at: AT, stage: "building" }, { id: 2, text: "Owner 25-11: ship in May", done: false, at: AT, stage: "building" }] };
  p.seed([item], { version: 1 });
  const before = legit(t, p, () => step(2).state(p.state));
  assert.equal(p.list().version, 2, "the step changed the list");
  assertBaselined(p, before);
});

test("a18: migrate-types (MIGRATIONS to 4) leaves a baseline line after its list and facts writes; check is clean", T, (t) => {
  const p = simplify(t);
  p.seed([old(1, { stage: "building", steps: [{ id: 1, text: "Write it", done: false, at: AT, addedAt: AT, stage: "todo" }], nextStep: 2 })], { version: 2 });
  const before = legit(t, p, () => step(4).state(p.state));
  assert.equal(p.list().version, 3, "the step changed the list");
  assertBaselined(p, before);
});

test("a19: route.js migrateLightCards (MIGRATIONS to 5) leaves a baseline line; check is clean", T, (t) => {
  const p = simplify(t);
  p.seed([story(1)]);
  fs.mkdirSync(path.join(p.state, "cards"), { recursive: true });
  fs.writeFileSync(path.join(p.state, "cards", "1.json"), JSON.stringify({ id: 1, path: "light" }));
  const before = legit(t, p, () => step(5).state(p.state));
  assert.equal(p.list().items[0].route?.path, "tiny", "the step changed the list");
  assertBaselined(p, before);
});

const OLD_LIST = () => [old(1, { stage: "building", title: "Open é" }), old(2, { title: "Second ü" })];

test("a20: migrate-workflow (all parts) leaves exactly one baseline line, after the last part; check is clean", T, (t) => {
  const p = migrating(t, OLD_LIST());
  const original = fs.readFileSync(p.listFile);
  const before = legit(t, p, () => p.migrate());
  assert.ok(!fs.readFileSync(p.listFile).equals(original), "the migration changed the list");
  assert.equal(O.baselines(p).length, before + 1, "one baseline line for the whole migration, not one per part");
  assertBaselined(p, before);
});

test("a20: migrate-workflow rolled back: a baseline line after the rollback; check is clean", T, (t) => {
  const p = migrating(t, OLD_LIST());
  const original = fs.readFileSync(p.listFile);
  const before = legit(t, p, () => {
    const failing = t.mock.method(lib("story", "migrate-stage.js"), "writeStageLog", () => { throw new Error("boom"); });
    try { assert.throws(() => p.migrate(), /boom/); } finally { failing.mock.restore(); }
  });
  assert.ok(fs.readFileSync(p.listFile).equals(original), "the rollback put the list back");
  assert.ok(O.baselines(p).length > before, "a baseline line after the rollback");
  assertBaselined(p, before);
});

test("a21: an update rolled back (backup.js restore): a baseline line (cmd update); no list line, no facts line", T, (t) => {
  const { backUp, restore } = lib("install", "backup.js");
  const p = simplify(t);
  p.ok("set", "1", "--title", "One");
  const config = path.join(p.main, "trickster.config.json");
  const backup = backUp(p.state, config, { from: PIN, to: PIN });
  p.ok("add", "Written by the update");
  const before = O.baselines(p).length;
  restore(p.state, backup, config);
  const line = last(p);
  assert.ok(O.baselines(p).length > before, "a baseline line after the restore");
  assert.equal(line.cmd, "update");
  assert.equal(line.wrote, O.sha(O.listBytes(p)));
  assert.equal(line.facts, O.factsCount(p));
  assert.equal(O.checkJson(p).json?.outside, null);
});

// A4 (and the files that hold the literal but are not writers of an existing list)
const BASELINERS = ["lib/migrations.js", "story/migrate-steps.js", "story/migrate-types.js", "story/route.js", "story/migrate-workflow.js", "story/migrate-hidden.js", "story/placement-migration.js", "story/one-list-migration.js", "story/three-things-migration.js", "story/migrate-planning.js", "install/backup.js"];
const OTHERS = ["story/store.js", "story/copies.js", "import/publish.js", "lib/profile.js", "story/tracks.js", "story/upkeep.js"]; // upkeep.js only checks that the list exists (it writes upkeep.json); the logged writer, the log, an import into an empty state, a reader, the plan.json writers (they only name or read the list)
const WRITES = /\b(writeJson|writeText|writeFileSync|copyFileSync|renameSync|copyTree)\b/;
const scripts = path.join(ROOT, "scripts");
const files = () => fs.readdirSync(scripts, { recursive: true }).filter((name) => name.endsWith(".js")).map((name) => name.split(path.sep).join("/"));

test("a22: every file under scripts/ with the literal stories.json and a write call is a known writer", T, () => {
  const known = new Set([...BASELINERS, ...OTHERS]);
  const found = files().filter((name) => { const text = fs.readFileSync(path.join(scripts, name), "utf8"); return text.includes("stories.json") && WRITES.test(text); });
  assert.deepEqual(found.filter((name) => !known.has(name)), [], "a new writer of the list: add it to A4 and give it a baseline");
});

test("a22: each legit writer outside store.change calls copies.baseline (install/backup.js, which has no file name, by hand)", T, () => {
  for (const name of BASELINERS) assert.match(fs.readFileSync(path.join(scripts, name), "utf8"), /\bbaseline\(/, `${name} calls baseline(`);
  assert.equal(typeof lib("story", "copies.js").baseline, "function");
});

test("a22: a forged baseline line with a forged list prints no line (the accepted limit, pinned)", T, (t) => {
  const p = simplify(t);
  p.ok("set", "1", "--title", "One");
  O.edit(p, "Forged");
  O.handBaseline(p);
  const { done, json } = O.checkJson(p);
  assert.equal(Object.hasOwn(json || {}, "outside"), true, done.stdout);
  assert.equal(json.outside, null);
  assert.equal(O.anyLine(p.run("check")), false);
});
