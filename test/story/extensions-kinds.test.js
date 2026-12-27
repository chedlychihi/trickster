// A project's own story kinds and fact kinds (spec "Spec values", "Kind and fact extensions"): a `kind` extension
// { name, like } is a story kind that behaves as its `like` for the branch prefix, the skipped stages and the
// tests-first gate; a `fact` extension { name, requires } is a fact kind `story fact` records and a stage extension
// may end with. Import accepts both, plus a per-story `ext` object kept as supplied.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, PIN, project, minimalConfig } = require("../helpers/project");
const { fixture, put, read } = require("../helpers/import");

const lib = (...parts) => require(path.join(ROOT, "scripts", ...parts));
const CLI = path.join(ROOT, "bin", "trickster.js");
const KIND = { kind: "kind", name: "screens", like: "fix" };
const FACT = { kind: "fact", name: "feature-done", requires: ["pr"] };
const STAGE = { kind: "stage", name: "Waiting for sign-off", after: "merge", endsWith: "feature-done" };
const errorsOf = (extensions, extra = {}) => lib("lib", "config.js").validateConfig({ version: 1, trickster: PIN, extensions, ...extra });

function setup(t, extensions = [KIND, FACT, STAGE], extra = {}) {
  const p = project(t, { config: minimalConfig({ extensions, ...extra }) });
  p.story = (...args) => spawnSync(process.execPath, [CLI, "story", ...args], { cwd: p.wt, encoding: "utf8", windowsHide: true });
  p.ok = (...args) => { const done = p.story(...args); assert.equal(done.status, 0, `${args.join(" ")}: ${done.stderr}`); return done.stdout; };
  return p;
}

// ---------- Config

test("config: kind and fact extensions are valid extension kinds", () => {
  assert.deepEqual(errorsOf([KIND, FACT, STAGE]), []);
  assert.deepEqual(errorsOf([{ kind: "fact", name: "deployed" }]), [], "requires is optional");
});

test("config: a kind extension's name never collides with a core kind or another extension; like is a core or branch kind", () => {
  assert.match(errorsOf([{ kind: "kind", name: "fix", like: "feature" }]).join("\n"), /^extensions\[0\]\.name: .*core/m);
  assert.match(errorsOf([KIND, { ...KIND, like: "chore" }]).join("\n"), /^extensions\[1\]\.name: .*screens/m);
  assert.match(errorsOf([{ ...KIND, like: "nothing" }]).join("\n"), /^extensions\[0\]\.like: /m);
  assert.deepEqual(errorsOf([{ ...KIND, like: "hotfix" }], { branches: { prefixes: ["feature", "hotfix"] } }), [], "a branch prefix is a kind to behave as");
  assert.match(errorsOf([{ kind: "kind", name: "screens" }]).join("\n"), /^extensions\[0\]\.like: missing/m);
});

test("config: a fact extension cannot redefine a core fact kind, nor come twice", () => {
  assert.match(errorsOf([{ kind: "fact", name: "merged" }]).join("\n"), /^extensions\[0\]\.name: .*core/m);
  assert.match(errorsOf([{ kind: "fact", name: "hook-failed" }]).join("\n"), /^extensions\[0\]\.name: .*core/m);
  assert.match(errorsOf([FACT, { kind: "fact", name: "feature-done" }]).join("\n"), /^extensions\[1\]\.name: .*feature-done/m);
  assert.match(errorsOf([{ ...FACT, requires: "pr" }]).join("\n"), /^extensions\[0\]\.requires: must be a list/m);
});

test("config: a stage's endsWith is a core fact kind or a fact extension", () => {
  assert.deepEqual(errorsOf([{ ...STAGE, endsWith: "merged" }]), []);
  assert.deepEqual(errorsOf([FACT, STAGE]), []);
  assert.match(errorsOf([STAGE]).join("\n"), /^extensions\[0\]\.endsWith: .*feature-done/m);
});

// ---------- Story kinds

test("story add/set: an extension kind is accepted and kept; an unknown kind is refused as before", (t) => {
  const p = setup(t);
  assert.match(p.ok("add", "Draw the shop page", "--kind", "screens"), /Added Draw the shop page \(#1\)/);
  assert.match(p.ok("show", "1"), /Screens/);
  p.ok("add", "Another page");
  p.ok("set", "2", "--kind", "screens");
  const store = lib("story", "store.js").openStore(p.main);
  assert.deepEqual(store.read().items.map((item) => item.kind), ["screens", "screens"]);
  const refused = p.story("add", "Bad kind", "--kind", "bogus");
  assert.equal(refused.status, 1);
  assert.match(refused.stderr, /A kind is one of: feature, fix, docs, chore, other, screens/);
  assert.equal(p.story("set", "1", "--kind", "bogus").status, 1);
});

test("an extension kind behaves as its like: the branch prefix and the skipped stages", (t) => {
  const p = setup(t, [KIND, { kind: "kind", name: "copy", like: "docs" }]);
  p.ok("add", "Draw the shop page", "--kind", "screens", "--done-when", "Page drawn");
  p.ok("add", "Word the shop page", "--kind", "copy");
  assert.match(p.ok("pr-name", "1"), /^fix\/1-draw-the-shop-page/);
  assert.match(p.ok("pr-name", "2"), /^docs\/2-word-the-shop-page/);
  const { nextStage } = lib("story", "stages.js");
  assert.equal(nextStage("todo", "screens", [KIND]), "tests", "like fix: no Spec");
  assert.equal(nextStage("todo", "copy", [KIND, { kind: "kind", name: "copy", like: "docs" }]), "building", "like docs: no Spec, no Tests");
  const { branchName } = lib("story", "clone.js");
  assert.equal(branchName({ id: 3, kind: "screens", title: "X" }, "a", ["feature", "screens"], [KIND]), "screens/a-3-x", "a prefix named like the kind wins");
});

test("tests-first gate: an extension kind is gated when its like or the kind itself is in prGate.testsFirst", () => {
  const { needsTests } = lib("story", "cards.js");
  const config = (extensions, testsFirst = ["feature", "fix"]) => ({ extensions, prGate: { testsFirst } });
  assert.equal(needsTests({ kind: "screens" }, config([KIND])), true);
  assert.equal(needsTests({ kind: "screens" }, config([{ ...KIND, like: "chore" }])), false);
  assert.equal(needsTests({ kind: "screens" }, config([{ ...KIND, like: "chore" }], ["feature", "screens"])), true);
  assert.equal(needsTests({ kind: "chore" }, config([KIND])), false, "core kinds unchanged");
  assert.equal(needsTests({ kind: "fix" }, config([KIND])), true);
});

test("story card: an extension kind like fix waits for its tests-written fact", (t) => {
  const p = setup(t);
  p.ok("add", "Draw the shop page", "--kind", "screens", "--done-when", "Page drawn");
  require("../helpers/spec-ready").readySpec(p, 1); // #857: the spec is ready, so the tests-first gate speaks
  p.ok("fact", "1", "agent-started", "--force", "test setup: the full chain has started", "--by", "test-writer", "--data", '{"role":"test-writer"}');
  const brief = p.story("card", "brief", "1");
  assert.notEqual(brief.status, 0);
  assert.match(brief.stderr, /no tests-written fact: a screens story/);
});

// ---------- Fact kinds

test("story fact: a fact extension is recorded, its requires checked; an unknown kind is still refused", (t) => {
  const p = setup(t);
  p.ok("add", "Ship the page", "--kind", "screens");
  const missing = p.story("fact", "1", "feature-done");
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /a feature-done fact needs data pr \(missing: pr\)/);
  assert.match(p.ok("fact", "1", "feature-done", "--data", '{"pr":12}'), /Fact feature-done recorded/);
  const refused = p.story("fact", "1", "deployed");
  assert.equal(refused.status, 1);
  assert.match(refused.stderr, /unknown fact kind "deployed"/);
  const { facts } = lib("story", "facts.js").readFacts(lib("story", "store.js").openStore(p.main).factsFile);
  assert.deepEqual(facts.filter((one) => one.kind === "feature-done").map((one) => one.data), [{ pr: 12 }]);
});

test("problemOf: configured fact kinds are accepted, core kinds unchanged", () => {
  const { problemOf } = lib("story", "facts.js");
  assert.match(problemOf({ kind: "feature-done", data: {} }), /unknown fact kind/);
  assert.match(problemOf({ kind: "feature-done", data: {} }, [FACT]), /needs data pr/);
  assert.equal(problemOf({ kind: "feature-done", data: { pr: 3 } }, [FACT]), null);
  assert.match(problemOf({ kind: "pr", data: {} }, [FACT]), /needs data pr/);
});

test("a stage extension ending with a fact extension: recording that fact ends the stage", (t) => {
  const p = setup(t);
  p.ok("add", "Ship the page", "--kind", "screens");
  p.ok("end", "1", "answered", "--why", "built é");
  const store = lib("story", "store.js").openStore(p.main);
  const { loadRegistry, waitingIn } = lib("dashboard", "registry.js");
  const { stages, problems } = loadRegistry(p.main, store.config);
  assert.deepEqual(problems, []);
  const kindsOf = () => new Set(lib("story", "facts.js").readFacts(store.factsFile).facts.map((one) => one.kind));
  assert.equal(waitingIn(store.read().items[0], stages, kindsOf())?.label, "Waiting for sign-off");
  p.ok("fact", "1", "feature-done", "--data", '{"pr":5}');
  assert.equal(waitingIn(store.read().items[0], stages, kindsOf()), null);
});

// ---------- Import

const importer = { kind: "importer", name: "old-workflow", module: "tools/import/old-workflow.js" };
const DESIGN = { kind: "stage", name: "Design review", after: "todo", endsWith: "design-ok" };
const imported = (t) => fixture(t, { extensions: [importer, { ...KIND, like: "feature" }, FACT, { kind: "fact", name: "design-ok" }, DESIGN] });

test("import: extension kinds, stages and facts are accepted; ext is kept as supplied", (t) => {
  const p = imported(t);
  Object.assign(p.data.stories[1], { kind: "screens", stage: "Design review", ext: { project: { area: "shop", ids: [1, 2] } } });
  p.data.facts.push({ ts: "2026-11-23T10:04:00.000Z", story: "7", kind: "feature-done", by: "claude", data: { pr: 19 } });
  put(path.join(p.old, "state.json"), p.data);
  const ran = p.import();
  assert.equal(ran.status, 0, ran.stderr);
  const store = lib("story", "store.js").openStore(p.main);
  const story = store.read().items.find((item) => item.id === 42);
  assert.equal(story.kind, "screens");
  assert.equal(story.stage, "todo", "the stage is derived from the branch and the PR: a story with neither is To do");
  assert.equal(lib("import", "shape.js").validate(p.data, lib("lib", "config.js").loadConfig(p.main)).stories.find((one) => one.id === 42).stage, "spec", "an extension stage is read as the core stage it waits in");
  assert.deepEqual(story.ext, { project: { area: "shop", ids: [1, 2] } });
  assert.deepEqual(read(store.file).items.find((item) => item.id === 42).ext, { project: { area: "shop", ids: [1, 2] } });
  assert.ok(lib("story", "facts.js").readFacts(store.factsFile).facts.some((one) => one.kind === "feature-done"));
  // the core leaves ext alone on a change
  const set = spawnSync(process.execPath, [CLI, "story", "set", "42", "--title", "Renamed"], { cwd: p.main, encoding: "utf8", windowsHide: true });
  assert.equal(set.status, 0, set.stderr);
  assert.deepEqual(lib("story", "store.js").openStore(p.main).read().items.find((item) => item.id === 42).ext, { project: { area: "shop", ids: [1, 2] } });
});

test("import: a kind, stage or fact kind neither core nor configured is refused as before", (t) => {
  const { validate } = lib("import", "shape.js");
  const config = (p) => lib("lib", "config.js").loadConfig(p.main);
  const p = imported(t);
  for (const [field, value] of [["kind", "bogus"], ["stage", "Nowhere"]]) {
    const data = structuredClone(p.data);
    data.stories[1][field] = value;
    assert.throws(() => validate(data, config(p)), /story 42: unknown kind or stage/);
  }
  const data = structuredClone(p.data);
  data.facts.push({ ts: "2026-11-23T10:04:00.000Z", story: "7", kind: "deployed", by: "claude", data: {} });
  assert.throws(() => validate(data, config(p)), /unknown fact kind "deployed"/);
});

test("import: ext is an object of at most 2 KB, refused (never clipped) past that", (t) => {
  const { validate } = lib("import", "shape.js");
  const p = imported(t);
  const config = lib("lib", "config.js").loadConfig(p.main);
  const withExt = (ext) => { const data = structuredClone(p.data); data.stories[0].ext = ext; return data; };
  assert.doesNotThrow(() => validate(withExt({ a: "x".repeat(1500) }), config));
  assert.throws(() => validate(withExt({ a: "x".repeat(1500), b: "y".repeat(1500) }), config), /story 7: ext .*2048 bytes/);
  assert.throws(() => validate(withExt(["a"]), config), /story 7: ext must be an object/);
  assert.throws(() => validate(withExt("text"), config), /story 7: ext must be an object/);
});
