// Review of the kind and fact extensions: prototype names, a stored kind the config no longer knows, stages after Done
// or On hold, the config repair for an old stage's endsWith, and a story's ext through the facts log.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, PIN, project, minimalConfig } = require("./helpers/project");
const { fixture, put } = require("./helpers/import");

const lib = (...parts) => require(path.join(ROOT, "scripts", ...parts));
const CLI = path.join(ROOT, "bin", "trickster.js");
const KIND = { kind: "kind", name: "review", like: "fix" };
const errorsOf = (extensions, extra = {}) => lib("lib", "config.js").validateConfig({ version: 1, trickster: PIN, extensions, ...extra });
const story = (cwd, ...args) => spawnSync(process.execPath, [CLI, "story", ...args], { cwd, encoding: "utf8", windowsHide: true });

// ---------- Prototype names

test("config: a name or prefix that is an Object.prototype key is refused; an extension kind of one is named, never thrown", () => {
  assert.match(errorsOf([{ kind: "kind", name: "constructor", like: "fix" }]).join("\n"), /^extensions\[0\]\.name: /m);
  assert.match(errorsOf([{ kind: "fact", name: "constructor" }]).join("\n"), /^extensions\[0\]\.name: /m);
  assert.match(errorsOf([{ kind: "stage", name: "constructor", after: "merge", endsWith: "merged" }]).join("\n"), /^extensions\[0\]\.name: /m);
  for (const prefix of ["constructor", "toString", "hasOwnProperty"]) {
    assert.match(errorsOf([], { branches: { prefixes: ["feature", prefix] } }).join("\n"), /^branches\.prefixes\[1\]: /m, prefix);
  }
  assert.match(errorsOf([{ kind: "constructor" }]).join("\n"), /^extensions\[0\]\.kind: must be one of/m);
});

test("lookup tables keyed by a kind ignore prototype keys: nextStage, the facts' stages, the agents' stages", (t) => {
  const { nextStage } = lib("story", "stages.js");
  assert.equal(nextStage("todo", "constructor"), "spec");
  assert.equal(nextStage("todo", "x", [{ name: "x", like: "constructor" }]), "spec");
  const p = project(t);
  const { withDefaults } = lib("lib", "config.js");
  // an unvalidated config (openStore takes one as given) naming a prototype key
  const store = lib("story", "store.js").openStore(p.main, { config: withDefaults({ trickster: PIN, extensions: [{ kind: "fact", name: "constructor" }] }) });
  store.change((list) => lib("story", "stories.js").addStory(list, { title: "Keep me in checks", stage: "checks" }));
  assert.equal(store.record({ story: "1", kind: "constructor", data: {} }).status, 200);
  assert.equal(store.read().items[0].stage, "checks");
  store.record({ story: "1", kind: "agent-started", data: { role: "constructor" } });
  assert.equal(store.read().items[0].stage, "checks");
});

test("problemOf: a core kind is checked as core even when an unvalidated extension uses its name", () => {
  const { problemOf } = lib("story", "facts.js");
  assert.match(problemOf({ kind: "pr", data: {} }, [{ kind: "fact", name: "pr" }]), /needs data pr/);
});

// ---------- A stored kind the config does not know

test("a stored extension kind is kept when the store opens without its extension, and the tests-first gate fails closed", (t) => {
  const p = project(t, { config: minimalConfig({ extensions: [KIND] }) });
  assert.equal(story(p.main, "add", "Draw the page", "--kind", "review").status, 0);
  const { withDefaults } = lib("lib", "config.js");
  const bare = withDefaults({ trickster: PIN }); // e.g. the base branch's config, which has no kind extension yet
  const store = lib("story", "store.js").openStore(p.main, { config: bare });
  assert.equal(store.read().items[0].kind, "review");
  store.change((list) => lib("story", "stories.js").setStory(list, "1", { title: "Draw the shop page" }));
  assert.equal(JSON.parse(fs.readFileSync(store.file, "utf8")).items[0].kind, "review", "never written back as a guess");
  const { needsTests } = lib("story", "cards.js");
  assert.equal(needsTests({ kind: "review" }, bare), true, "an unknown kind is gated");
  assert.equal(needsTests({ kind: "review" }, withDefaults({ trickster: PIN, extensions: [{ ...KIND, like: "chore" }] })), false);
});

// ---------- Stages after Done or On hold

test("a stage extension after Done or On hold is refused by the config and the registry; import refuses an unmapped stage", (t) => {
  for (const after of ["done", "Done", "hold", "On hold"]) {
    assert.match(errorsOf([{ kind: "stage", name: "Later", after, endsWith: "merged" }]).join("\n"), /^extensions\[0\]\.after: /m, after);
  }
  const { stagesOf } = lib("story", "stages.js");
  assert.equal(lib("dashboard", "registry.js").stagesOf, stagesOf, "the registry uses the story stages' stagesOf");
  const { stages, problems } = stagesOf([{ kind: "stage", name: "Later", after: "done", endsWith: "merged" }]);
  assert.ok(!stages.some((one) => one.label === "Later"));
  assert.match(problems.join("\n"), /Later/);
  const p = fixture(t);
  const config = lib("lib", "config.js").withDefaults({ trickster: PIN, prGate: { status: "earlier checks" }, extensions: [{ kind: "stage", name: "Later", after: "hold", endsWith: "merged" }] });
  p.data.stories[1].stage = "Later";
  assert.throws(() => lib("import", "shape.js").validate(p.data, config), /story 42: unknown kind or stage/);
});

// ---------- The old configs' endsWith

test("a config whose stage ends with an unknown fact names the fix; the repair adds the fact extension", () => {
  const raw = { version: 1, trickster: PIN, extensions: [{ kind: "stage", name: "Waiting for deploy", after: "merge", endsWith: "deployed" }] };
  assert.throws(() => lib("lib", "config.js").parseConfig(JSON.stringify(raw)), /endsWith: deployed .*trickster update/);
  const { REPAIRS } = lib("lib", "migrations.js");
  const fixed = REPAIRS.reduce((next, step) => step.config(next), structuredClone(raw));
  assert.deepEqual(errorsOf(fixed.extensions), []);
  assert.deepEqual(fixed.extensions.filter((one) => one.kind === "fact"), [{ kind: "fact", name: "deployed" }]);
  assert.deepEqual(REPAIRS.reduce((next, step) => step.config(next), structuredClone(fixed)), fixed, "a second run changes nothing");
});

test("trickster update repairs an old stage's endsWith in the config and says so", (t) => {
  const p = project(t, { config: minimalConfig({ branches: { base: "main" }, extensions: [{ kind: "stage", name: "Waiting for deploy", after: "merge", endsWith: "deployed" }] }) });
  const { sourceRepo } = require("./helpers/source");
  const src = sourceRepo(t);
  const done = spawnSync(process.execPath, [CLI, "update", "--source", src.dir], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 120000 });
  assert.equal(done.status, 0, done.stdout + done.stderr);
  const config = JSON.parse(fs.readFileSync(path.join(p.wt, "trickster.config.json"), "utf8"));
  assert.ok(config.extensions.some((one) => one.kind === "fact" && one.name === "deployed"), JSON.stringify(config));
  assert.match(done.stdout, /notice: .*deployed/);
});

// ---------- ext

const withExt = (p, ext) => { const data = structuredClone(p.data); data.stories[0].ext = ext; return data; };

test("import: ext is at most 2048 bytes of JSON (exactly 2048 accepted, 2049 refused); not JSON is named", (t) => {
  const { validate } = lib("import", "shape.js");
  const p = fixture(t);
  const config = lib("lib", "config.js").loadConfig(p.main);
  assert.doesNotThrow(() => validate(withExt(p, { a: "x".repeat(2040) }), config)); // {"a":"…"} = 8 + 2040 bytes
  assert.throws(() => validate(withExt(p, { a: "x".repeat(2041) }), config), /story 7: ext is 2048 bytes of JSON at most/);
  assert.throws(() => validate(withExt(p, { n: 1n }), config), /story 7: ext must be JSON/);
  const circular = {}; circular.self = circular;
  assert.throws(() => validate(withExt(p, circular), config), /story 7: ext must be JSON/);
});

test("import puts a story's ext in its added fact, so doctor --restore brings it back", (t) => {
  const p = fixture(t);
  p.data.stories[1].ext = { project: { area: "shop" } };
  put(path.join(p.old, "state.json"), p.data);
  const ran = p.import();
  assert.equal(ran.status, 0, ran.stderr);
  const store = lib("story", "store.js").openStore(p.main);
  const added = lib("story", "facts.js").readFacts(store.factsFile).facts.find((one) => one.kind === "added" && one.story === "42");
  assert.deepEqual(added.data.ext, { project: { area: "shop" } });
  fs.rmSync(store.file);
  const gh = path.join(p.dir, "gh.json");
  fs.writeFileSync(gh, "[]");
  const env = { ...process.env, TRICKSTER_GH: path.join(ROOT, "test", "helpers", "fake-gh.js"), FAKE_GH_FILE: gh };
  const restored = lib("story", "restore.js").restore(p.main, { env });
  assert.equal(restored.status, 200, restored.error);
  assert.deepEqual(lib("story", "store.js").openStore(p.main).read().items.find((one) => one.id === 42).ext, { project: { area: "shop" } });
});
