// #438 config format 8 (docs/specs/workflow-simplify.md "Build parts inside the one PR", workflow-simplify-part2.md Fix 5
// "Migration"): one MIGRATIONS step `to: 8`: `config(raw)` turns a lane whose `command` and `files` list the test paths of one
// folder into a `testGlob` lane (any other lane is left and a notice names it); `state(dir)` runs the parts of Fixes 1, 2, 3
// and 7 in that order, one backup per part (stories.json.before-<part>.bak). This repo's own config has migrated. Pure
// functions and one temp project; no process.
// Choices of these tests (not fixed by the spec): the backup names of the Fix 2 and Fix 3 parts are before-steps and
// before-findings, as before-parts and before-state are named in the spec.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT } = require("./helpers/project");
const { migrating, story, AT } = require("./helpers/simplify");
const { MIGRATIONS } = require("../scripts/lib/migrations");

const T = { timeout: 120000 };
const step8 = () => { const step = MIGRATIONS.find((one) => one.to === 8); assert.ok(step, "MIGRATIONS has no step `to: 8`"); return step; };
const RAW = () => ({ version: 7, trickster: "0.1.4", lanes: [
  { name: "unit", command: "node --test --test-timeout=300000 test/a.test.js test/b.test.js", files: ["scripts/**", "test/a.test.js", "test/b.test.js", "test/helpers/**"], cache: true },
  { name: "mixed", command: "node --test --test-timeout=300000 test/a.test.js test/journeys/c.test.js", files: ["lib/**", "test/a.test.js", "test/journeys/c.test.js"] },
  { name: "build", command: "npm run build", files: ["src/**"] }] });

test("config format 8: the config format is 8 and MIGRATIONS has one `to: 8` step with config and state", () => {
  assert.equal(require("../scripts/lib/config").FORMAT, 8);
  assert.equal(MIGRATIONS.filter((one) => one.to === 8).length, 1);
  assert.equal(typeof step8().config, "function");
  assert.equal(typeof step8().state, "function");
});

test("config(raw): a lane listing one folder's test files becomes a testGlob lane, its command the head only", () => {
  const lane = step8().config(RAW()).lanes.find((one) => one.name === "unit");
  assert.ok(lane.testGlob, "a testGlob");
  const globs = [].concat(lane.testGlob);
  assert.ok(globs.every((glob) => glob.startsWith("test/") && !glob.includes("..")), JSON.stringify(globs));
  assert.equal(lane.command, "node --test --test-timeout=300000");
  assert.ok(globs.every((glob) => lane.files.includes(glob)), "the lane's files include the glob");
  assert.equal(lane.files.some((file) => /^test\/[ab]\.test\.js$/.test(file)), false, "the explicit test files are gone from files");
  assert.deepEqual(lane.files.filter((file) => !file.startsWith("test/")), ["scripts/**"]);
  assert.equal(lane.cache, true, "other keys are kept");
});

test("config(raw): a lane over two folders or with no test files is left as it is, and a notice names it", () => {
  const raw = RAW();
  const next = step8().config(structuredClone(raw));
  for (const name of ["mixed", "build"]) assert.deepEqual(next.lanes.find((one) => one.name === name), raw.lanes.find((one) => one.name === name), name);
  const notice = typeof step8().notice === "function" ? step8().notice(raw) : step8().notice;
  assert.match(String(notice), /mixed/);
});

test("config(raw): a second run changes nothing", () => {
  const once = step8().config(RAW());
  assert.deepEqual(step8().config(structuredClone(once)), once);
});

test("this repo's own config is at format 8 and no lane keeps an explicit test file list", () => {
  const config = JSON.parse(fs.readFileSync(path.join(ROOT, "trickster.config.json"), "utf8"));
  assert.equal(config.version, 8);
  for (const lane of config.lanes) {
    assert.ok(lane.testGlob, `${lane.name} has a testGlob`);
    assert.doesNotMatch(lane.command, /\btest\/\S+\.js/, `${lane.name}: no test files in its command`);
    assert.deepEqual(lane.files.filter((file) => /^test\/[^*]+\.js$/.test(file)), [], `${lane.name}: no test files in its files`);
  }
});

test("state(dir): the four parts run in order, each with its own backup holding the list as that part found it", T, (t) => {
  const open = story(1, { stage: "todo", stageLog: [], doneWhen: ["it works"], steps: [{ id: 1, type: "todo", text: "Do it", done: false, at: AT, addedAt: AT, stage: "todo" }], nextStep: 2 });
  const cart = story(2, { stage: "building", stageLog: [], parts: 2, mergedPrs: [10], link: { pr: 12, branch: "feature/cart", part: true }, doneWhen: ["both ship"] });
  const done = story(3, { stage: "done", stageLog: [], resolution: { kind: "done", by: "you", at: AT }, steps: [{ id: 1, type: "todo", text: "Left over é", done: false, at: AT, addedAt: AT, stage: "todo" }], nextStep: 2 });
  const idea = story(4, { stage: "inbox", stageLog: [], doneWhen: [] });
  const p = migrating(t, [open, cart, done, idea]);
  const original = p.raw();
  p.migrate();
  const bak = (part) => fs.readFileSync(path.join(p.state, `stories.json.before-${part}.bak`), "utf8");
  assert.deepEqual(p.baks().filter((name) => /before-(parts|steps|findings|state)/.test(name)).length, 4, p.baks().join(", "));
  assert.equal(bak("parts"), original, "parts runs first, on the list as it was");
  const afterParts = JSON.parse(bak("steps"));
  assert.equal(afterParts.items.some((one) => "parts" in one || "mergedPrs" in one), false, "steps runs on the list parts left");
  assert.equal(JSON.parse(bak("steps")).items.find((one) => one.id === 1).steps[0].type, "todo", "steps has not run yet");
  assert.equal(JSON.parse(bak("findings")).items.find((one) => one.id === 1).steps[0].type, "task", "findings runs after steps");
  assert.ok(JSON.parse(bak("state")).items.find((one) => one.id === 4).expiresAt, "state runs after findings gave the idea its expiry");
  assert.equal("stage" in JSON.parse(bak("state")).items.find((one) => one.id === 1), true, "state runs last: stages still stored before it");
  assert.equal("stage" in p.list().items.find((one) => one.id === 1), false);
});
