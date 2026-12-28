// Review of the kind and fact extensions: prototype names, a stored kind the config no longer knows, stages after Done
// or On hold, the config repair for an old stage's endsWith, and a story's ext through the facts log.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, PIN, DEV_CHANNEL, project, minimalConfig } = require("../helpers/project");
const { fixture, put } = require("../helpers/import");

const { shipping, openPr, read, put: putFile } = require("../helpers/ship");
const { fixture: codexFixture } = require("../helpers/codex");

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
    const lane = { name: prefix, command: "node test.js", files: ["test/**"] };
    assert.match(errorsOf([], { lanes: [lane] }).join("\n"), /^lanes\[0\]\.name: /m, prefix);
    assert.match(errorsOf([{ kind: "lane", ...lane }]).join("\n"), /^extensions\[0\]\.name: /m, prefix);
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
  store.change((list) => lib("story", "stories.js").addStory(list, { title: "Keep me in checks" }));
  require("../helpers/stage-moves").legacyMove(store, 1, "checks");
  const before = store.read().items[0].stage; // doing: its branch is ahead
  assert.equal(store.record({ story: "1", kind: "constructor", data: {} }).status, 200);
  assert.equal(store.read().items[0].stage, before);
  store.record({ story: "1", kind: "agent-started", data: { role: "constructor" } });
  assert.equal(store.read().items[0].stage, before);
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
  const fixed = REPAIRS.reduce((next, step) => (step.config ? step.config(next) : next), structuredClone(raw));
  assert.deepEqual(errorsOf(fixed.extensions), []);
  assert.deepEqual(fixed.extensions.filter((one) => one.kind === "fact"), [{ kind: "fact", name: "deployed" }]);
  assert.deepEqual(REPAIRS.reduce((next, step) => (step.config ? step.config(next) : next), structuredClone(fixed)), fixed, "a second run changes nothing");
});

test("trickster update repairs an old stage's endsWith in the config and says so", (t) => {
  const p = project(t, { config: minimalConfig({ ...DEV_CHANNEL, branches: { base: "main" }, extensions: [{ kind: "stage", name: "Waiting for deploy", after: "merge", endsWith: "deployed" }] }) });
  const { sourceRepo } = require("../helpers/source");
  const src = sourceRepo(t);
  const done = spawnSync(process.execPath, [CLI, "update", "--source", src.dir], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 120000 });
  assert.equal(done.status, 0, done.stdout + done.stderr);
  const config = JSON.parse(fs.readFileSync(path.join(p.wt, "trickster.config.json"), "utf8"));
  assert.ok(config.extensions.some((one) => one.kind === "fact" && one.name === "deployed"), JSON.stringify(config));
  assert.match(done.stdout, /notice: .*deployed/);
});

const repairCases = [
  { endsWith: "Deployed", expected: "deployed" },
  { endsWith: "sign off", expected: "sign-off" },
  { endsWith: "hook-failed", manual: /endsWith.*story fact|story fact.*endsWith/i },
  { endsWith: "deployed", after: "done", manual: /after.*merge/i },
  { endsWith: "deployed", after: "hold", manual: /after.*merge/i },
];
for (const { endsWith, expected, after = "merge", manual } of repairCases) {
  const raw = { version: 1, trickster: PIN, extensions: [{ kind: "stage", name: "Release sign-off", after, endsWith }] };
  test(`repair: endsWith ${endsWith}, after ${after} gives a valid config or an actionable refusal`, () => {
    const { REPAIRS } = lib("lib", "migrations.js");
    const before = structuredClone(raw);
    const notices = REPAIRS.map((step) => step.notice?.(raw)).filter(Boolean).join("\n");
    const errors = errorsOf(raw.extensions).join("\n");
    assert.match(notices, /Release sign-off/);
    if (manual) {
      assert.match(notices, manual);
      assert.doesNotMatch(errors, /trickster update adds it/);
      assert.match(errors, manual);
      assert.throws(() => REPAIRS.reduce((next, step) => (step.config ? step.config(next) : next), structuredClone(raw)), manual);
    } else {
      assert.match(errors, /trickster update adds it/);
      assert.ok(notices.includes(JSON.stringify(endsWith)) && notices.includes(JSON.stringify(expected)), notices);
      const fixed = REPAIRS.reduce((next, step) => (step.config ? step.config(next) : next), structuredClone(raw));
      assert.deepEqual(errorsOf(fixed.extensions), []);
      assert.equal(fixed.extensions[0].endsWith, expected);
      assert.deepEqual(fixed.extensions.slice(1), [{ kind: "fact", name: expected }]);
      assert.deepEqual(REPAIRS.reduce((next, step) => (step.config ? step.config(next) : next), structuredClone(fixed)), fixed);
      assert.ok(REPAIRS.every((step) => !step.notice?.(fixed)), "no notice on a second run");
    }
    assert.deepEqual(raw, before, "planning and repairing leave the input alone");
  });
  test(`update: endsWith ${endsWith}, after ${after} repairs or refuses without changing the config`, (t) => {
    const p = project(t, { config: minimalConfig({ ...raw, ...DEV_CHANNEL, branches: { base: "main" } }) });
    const src = require("../helpers/source").sourceRepo(t);
    const file = path.join(p.wt, "trickster.config.json"), before = fs.readFileSync(file, "utf8");
    const done = spawnSync(process.execPath, [CLI, "update", "--source", src.dir], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 120000 });
    assert.equal(done.status, manual ? 1 : 0, done.stdout + done.stderr);
    if (manual) {
      assert.match(done.stderr, /Release sign-off/);
      assert.match(done.stderr, manual);
      assert.equal(fs.readFileSync(file, "utf8"), before);
      assert.equal(fs.existsSync(path.join(p.main, ".trickster", "pkg", `v${PIN}.json`)), false);
    } else {
      assert.match(done.stdout, /notice: .*Release sign-off/);
      const fixed = JSON.parse(fs.readFileSync(file, "utf8"));
      assert.equal(fixed.extensions[0].endsWith, expected);
      assert.deepEqual(errorsOf(fixed.extensions), []);
    }
  });
}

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

test("merge: a story of an extension kind the base's config lacks still needs its test first", (t) => {
  const p = shipping(t);
  // the branch adds a kind behaving as fix; the base (the gate's authority) has no such extension yet
  putFile(p.wt, "trickster.config.json", JSON.stringify({ ...read(path.join(p.wt, "trickster.config.json")), extensions: [{ kind: "kind", name: "review", like: "fix" }] }));
  const store = require("../../scripts/story/store").openStore(p.wt);
  store.change((list) => require("../../scripts/story/stories").addStory(list, { title: "Page layout", kind: "review", branch: "feature/x" }, { kinds: store.kinds }));
  p.commit("A/input.txt", "two"); openPr(p);
  const run = p.run("merge", ["1"]); assert.equal(run.status, 1); assert.match(run.stderr, /before its first code commit/);
});

test("collect: a story of an extension kind needs its tests first, also once the config no longer names that kind", (t) => {
  const p = codexFixture(t, true, "dirty", { extensions: [{ kind: "kind", name: "review", like: "feature" }] });
  p.store.change((list) => require("../../scripts/story/stories").setStory(list, "1", { kind: "review" }, { kinds: p.store.kinds }));
  assert.equal(p.run(["run", "1"]).status, 0);
  fs.rmSync(path.join(read(path.join(p.store.dir, "codex/1.json")).worktree, "test", "value.test.js")); // a job with no tests
  assert.match(p.run(["collect", "1", "--yes"]).stderr, /No tests-first patch/);
  const raw = JSON.parse(fs.readFileSync(path.join(p.main, "trickster.config.json"))); delete raw.extensions;
  putFile(p.main, "trickster.config.json", JSON.stringify(raw));
  assert.match(p.run(["collect", "1", "--yes"]).stderr, /No tests-first patch/);
});
