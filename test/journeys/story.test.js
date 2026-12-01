const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { shipping, read } = require("../helpers/ship");
const { gitIn } = require("../helpers/project");
const { openStore } = require("../../scripts/story/store");
const { addStory, setStory, stepStory } = require("../../scripts/story/stories");
const Facts = require("../../scripts/story/facts");

test("story: spec, failing tests fact, build, review, local status, PR, merge gate, watcher; retained facts", (t) => {
  const p = shipping(t); const store = openStore(p.wt); store.setClone("a");
  store.change((list) => addStory(list, { title: "Lane feature", kind: "feature", stage: "spec" }));
  assert.match(p.run("story", ["card", "brief", "1"]).stderr, /tests-written/);
  gitIn(p.wt, "branch", "-m", "feature/a-1-lane");
  const tests = p.commit("test/feature.test.js", `require('node:test')('feature', () => {
    require('node:assert/strict').equal(require('node:fs').readFileSync('A/input.txt', 'utf8'), 'implemented');
  });`, "Tests first: feature");
  const testEnv = { ...process.env }; delete testEnv.NODE_TEST_CONTEXT;
  const testRun = () => spawnSync(process.execPath, ["--test", "test/feature.test.js"], { cwd: p.wt, env: testEnv, encoding: "utf8", shell: false, windowsHide: true });
  const failing = testRun(); assert.equal(failing.status, 1, failing.stdout + failing.stderr); assert.match(failing.stdout, /fail 1/);
  store.record({ story: "a-1", kind: "tests-written", by: "test-writer", data: { commit: tests, branch: "feature/a-1-lane", failing: 1 } });
  p.commit("A/input.txt", "implemented");
  assert.equal(testRun().status, 0);
  store.record({ story: "a-1", kind: "built", by: "builder" }); store.record({ story: "a-1", kind: "approved", by: "reviewer" });
  const run = p.run("ship", [...p.args, "--story", "a-1"]);
  assert.equal(run.status, 0, run.stderr); assert.match(read(p.file)[0].title, /^a-1:/);
  const fact = Facts.readFacts(store.factsFile).facts.find((one) => one.kind === "pr");
  assert.equal(fact.story, "a-1"); assert.equal(fact.data.pr, 1); assert.equal(store.read().items[0].link.pr, 1);
  assert.equal(Facts.readFacts(store.factsFile).facts.some((one) => one.kind === "merged"), false);
  assert.equal(p.run("merge", ["1"]).status, 0);
  const watch = p.run("story", ["watch", "--once"]); assert.equal(watch.status, 0, watch.stderr);
  assert.equal(store.read().items[0].stage, "done");
  assert.equal(Facts.readFacts(store.factsFile).facts.filter((one) => one.kind === "merged").length, 1);
  assert.equal(p.run("story", ["watch", "--once"]).status, 0);
  assert.equal(Facts.readFacts(store.factsFile).facts.filter((one) => one.kind === "merged").length, 1);
  const facts = fs.readFileSync(store.factsFile, "utf8");
  p.git("merge", "--ff-only", "feature/a-1-lane");
  p.git("worktree", "remove", p.wt); p.git("branch", "-d", "feature/a-1-lane");
  assert.equal(fs.existsSync(p.wt), false); assert.equal(p.git("branch", "--list", "feature/a-1-lane").trim(), "");
  fs.appendFileSync(path.join(p.state, "runs.jsonl"), `${JSON.stringify({ kind: "check", at: "2000-01-01T00:00:00.000Z" })}\n`);
  assert.equal(p.run("check", ["--light"], { cwd: p.main }).status, 0);
  assert.equal(fs.readFileSync(store.factsFile, "utf8"), facts); assert.equal(store.read().items[0].stage, "done");
  assert.equal(fs.readFileSync(path.join(p.state, "runs.jsonl"), "utf8").includes("2000-01-01"), false);
});

test("story: merge refuses missing tests fact and UI Look OK; a missing linked story fails closed", (t) => {
  const p = shipping(t, { ui: { lookStep: true } }); const store = openStore(p.wt);
  store.change((list) => addStory(list, { title: "UI feature", kind: "feature" }));
  p.commit("A/input.txt", "implemented"); assert.equal(p.run("ship", p.args).status, 0);
  store.change((list) => setStory(list, 1, { pr: 1, branch: "feature/x" }));
  let run = p.run("merge", ["1"]); assert.equal(run.status, 1); assert.match(run.stderr, /tests-written/);
  store.record({ story: "1", kind: "tests-written", by: "test-writer", data: { commit: "abc1234", branch: "feature/x", failing: 1 } });
  run = p.run("merge", ["1"]); assert.equal(run.status, 1); assert.match(run.stderr, /Look OK/);
  store.change((list) => stepStory(list, 1, { add: "Look OK", done: true }));
  run = p.run("merge", ["1"]); assert.equal(run.status, 1, "a step text is no proof of the user's look"); assert.match(run.stderr, /Look OK/);
  store.record({ story: "1", kind: "look-ok", by: "you", data: { pr: 1 } });
  assert.equal(p.run("merge", ["1"]).status, 0);
  const prs = read(p.file); prs[0].state = "OPEN"; prs[0].title = "z-99: foreign feature"; prs[0].headRefName = "feature/z-99-missing";
  fs.writeFileSync(p.file, JSON.stringify(prs));
  store.change((list) => ({ list: { ...list, items: [] }, status: 200 }));
  run = p.run("merge", ["1"]); assert.equal(run.status, 1); assert.match(run.stderr, /story|clone/i);
});

// ---------- target compare (docs/specs/target-compare.md): a screen change's brief needs owner-confirmed targets

const { project, minimalConfig } = require("../helpers/project");
const CLI = path.join(__dirname, "..", "..", "bin", "trickster.js");
const SCREEN_CARD = ["## Problem", "The board card is off.", "## Files", "- `web/board.css`", "## Build", "- The card in `web/board.css`",
  "## Tests", "- `test/board.test.js`", "## Spec values", "- `docs/specs/board.md`: the card title #1f2328", "## Don't touch", "- `src/core/`",
  "## Done", "- `test/board.test.js` passes", "## You'd accept when", "- the card matches the target"].join("\n\n");
const COMPARE = "- card title colour: today #000000, target #1f2328 → #1f2328 (owner 26-11)";

/** A project with a UI, story #1 with its tests-written fact and a screen card naming docs/specs/board.md as its spec */
function screenStory(t, spec, card = SCREEN_CARD) {
  const { main, dir } = project(t, { config: minimalConfig({ ui: { lookStep: false } }) });
  const story = (...args) => spawnSync(process.execPath, [CLI, "story", ...args], { cwd: main, encoding: "utf8", windowsHide: true, timeout: 60000 });
  const put = (file, bytes) => { fs.mkdirSync(path.dirname(path.join(main, file)), { recursive: true }); fs.writeFileSync(path.join(main, file), bytes); };
  put("docs/specs/pictures/board-1.png", Buffer.from("the target"));
  const sha = gitIn(main, "hash-object", "docs/specs/pictures/board-1.png").trim().slice(0, 7);
  put("docs/specs/board.md", spec(`Targets: \`docs/specs/pictures/board-1.png@${sha}\` (owner confirmed)`));
  fs.writeFileSync(path.join(dir, "card.md"), `${card}\n`);
  assert.equal(story("add", "Board card", "--kind", "feature").status, 0);
  assert.equal(story("fact", "1", "tests-written", "--force", "test setup: no tool wrote it", "--by", "test-writer", "--data", JSON.stringify({ branch: "feature/a-1-board", commit: "abc1234", failing: 2 })).status, 0);
  const saved = story("card", "save", "1", path.join(dir, "card.md")); assert.equal(saved.status, 0, saved.stderr);
  return { brief: () => story("card", "brief", "1") };
}

test("story: a screen card whose spec has no confirmed Targets → card brief exits 1 with the refusal, no brief", (t) => {
  const { brief } = screenStory(t, () => "# Board\n\nFeature: the board card.\n");
  const run = brief();
  assert.equal(run.status, 1, run.stdout);
  assert.match(run.stderr, /screen change without an owner-confirmed target picture: docs\/specs\/board\.md/);
  assert.match(run.stderr, /no Targets line/); assert.match(run.stderr, /web\/board\.css/);
  assert.equal(run.stdout, "", "no brief written");
});

test("story: a screen card whose spec has confirmed Targets → the brief carries its ## Compare list word for word", (t) => {
  const { brief } = screenStory(t, (targets) => `# Board\n\n${targets}\n\n## Spec values\n\n- title #1f2328\n\n## Compare list\n\n${COMPARE}\n\n## Test plan\n\n- x\n`);
  const run = brief();
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /Job card on story #1, branch feature\/a-1-board/);
  assert.ok(run.stdout.includes(COMPARE), run.stdout);
});

test("story: confirmed Targets but no ## Compare list → the brief with the 'compare first was skipped' warning", (t) => {
  const { brief } = screenStory(t, (targets) => `# Board\n\n${targets}\n\n## Spec values\n\n- title #1f2328\n`);
  const run = brief();
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /Job card on story #1/);
  assert.match(run.stdout, /no compare list: compare first was skipped/);
});

test("story: a card with no screen file whose spec has an unconfirmed Targets line → the brief as usual, no refusal", (t) => {
  const card = SCREEN_CARD.replace(/`web\/board\.css`/g, "`src/store.js`");
  const { brief } = screenStory(t, () => "# Board\n\nTargets: `docs/specs/pictures/board-1.png@0000000` (owner confirmed)\n", card);
  const run = brief();
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /^Job card on story #1, branch feature\/a-1-board\. Read it with: trickster story card show 1/);
  assert.doesNotMatch(run.stdout + run.stderr, /target picture/);
});

// docs/specs/spec-aware-planner.md, Flow 7 (story #326): the card-save overlap warning, stderr only, never a refusal.
const { specProject } = require("../helpers/planner-specs");

test("card save (#326): a card's Files that another open branch also changes warn on stderr; the save still exits 0", { timeout: 120000 }, (t) => {
  const p = specProject(t);
  const file = path.join(p.dir, "card é.md");
  fs.writeFileSync(file, p.cardText("rules/stories.md", "README.md"));
  const done = p.run("card", "save", "227", file);
  assert.equal(done.status, 0, done.stderr);
  const warnings = done.stderr.split("\n").filter((line) => line.startsWith("Warning:"));
  assert.deepEqual(warnings, ["Warning: #313 (Self-maintaining stories) on feature/a-313-part2-types also changes rules/stories.md"], "README.md is shared; #300's branch is found by name");
  assert.match(done.stdout, /Card saved on #227/);
  assert.ok(fs.existsSync(path.join(p.state, "cards", "227.json")));
});

test("card save (#326): a card with no overlapping file saves with no warning", { timeout: 120000 }, (t) => {
  const p = specProject(t);
  const file = path.join(p.dir, "card two.md");
  fs.writeFileSync(file, p.cardText("lib/unrelated.js"));
  const done = p.run("card", "save", "227", file);
  assert.equal(done.status, 0, done.stderr);
  assert.doesNotMatch(done.stderr, /Warning:/);
});

// ---------- story picture --label (docs/specs/screen-targets-values.md, Test plan "Story CLI"; part 1a; security T9, T10, T12)

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47]), Buffer.alloc(12)]);
function labelled(t) {
  const p = project(t); p.items = () => JSON.parse(fs.readFileSync(path.join(p.main, ".trickster", "stories.json"), "utf8")).items;
  p.story = (...args) => spawnSync(process.execPath, [CLI, "story", ...args], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 60000 });
  p.png = (name = "shot é.png") => { const file = path.join(p.dir, name); fs.writeFileSync(file, PNG); return file; };
  p.pictures = (id = 0) => (p.items()[id]?.pictures || []);
  assert.equal(p.story("add", "Board").status, 0);
  return p;
}
const storeFiles = (p) => { const dir = path.join(p.main, ".trickster", "pictures"); return fs.existsSync(dir) ? fs.readdirSync(dir) : []; };

test("story picture --label stores the label and story show prints it", (t) => {
  const p = labelled(t);
  const done = p.story("picture", "1", p.png(), "--label", "Board 1440: final");
  assert.equal(done.status, 0, done.stderr);
  assert.equal(p.pictures().length, 1);
  assert.equal(p.pictures()[0].label, "Board 1440: final");
  assert.ok(p.story("show", "1").stdout.includes(`Board 1440: final: ${p.pictures()[0].path}`));
});

test("story picture --label with two files → `one file per --label`, nothing stored; --replace without --label → refused", (t) => {
  const p = labelled(t);
  const two = p.story("picture", "1", p.png("a.png"), p.png("b.png"), "--label", "Board 1440: final");
  assert.equal(two.status, 1); assert.match(two.stderr, /one file per --label/);
  const bare = p.story("picture", "1", p.png(), "--replace");
  assert.equal(bare.status, 1); assert.match(bare.stderr, /--replace/); assert.doesNotMatch(bare.stderr, /No file/);
  assert.deepEqual([p.pictures().length, storeFiles(p).length], [0, 0]);
});

test("story picture --replace unlists the older picture with that label and deletes its file; another label stays", (t) => {
  const p = labelled(t);
  for (const label of ["Board 1440: final", "Rail 1440: final"]) assert.equal(p.story("picture", "1", p.png(), "--label", label).status, 0);
  const [old, other] = p.pictures().map((one) => one.path);
  const done = p.story("picture", "1", p.png(), "--label", "Board 1440: final", "--replace");
  assert.equal(done.status, 0, done.stderr);
  assert.deepEqual(p.pictures().map((one) => one.label).sort(), ["Board 1440: final", "Rail 1440: final"]);
  assert.equal(fs.existsSync(old), false, "the replaced file is deleted");
  assert.ok(fs.existsSync(other), "the other label's file stays");
  assert.equal(storeFiles(p).length, 2);
});

test("race: two --replace runs of one label at once leave exactly one picture with it and no orphan file", async (t) => {
  const p = labelled(t);
  assert.equal(p.story("picture", "1", p.png(), "--label", "Board 1440: final").status, 0);
  const run = () => new Promise((resolve) => {
    const child = require("node:child_process").spawn(process.execPath, [CLI, "story", "picture", "1", p.png(), "--label", "Board 1440: final", "--replace"], { cwd: p.wt, windowsHide: true, stdio: "ignore" });
    t.after(() => { if (child.exitCode === null) child.kill(); });
    child.on("close", resolve); child.on("error", resolve);
  });
  assert.deepEqual(await Promise.all([run(), run()]), [0, 0]);
  assert.equal(p.pictures().filter((one) => one.label === "Board 1440: final").length, 1);
  assert.equal(storeFiles(p).length, 1, storeFiles(p).join(", "));
});

test("story merge keeps the labels of the merged story's pictures", (t) => {
  const p = labelled(t);
  assert.equal(p.story("add", "Second").status, 0);
  assert.equal(p.story("picture", "2", p.png(), "--label", "Rail 1440: final").status, 0);
  assert.equal(p.story("merge", "2", "1").status, 0);
  assert.deepEqual(p.pictures().map((one) => one.label), ["Rail 1440: final"]);
});

test("T10 a label with a control character or a double quote, empty or over 120 characters is refused; 120 is stored", (t) => {
  const p = labelled(t);
  const ok = p.story("picture", "1", p.png(), "--label", "a".repeat(120));
  assert.equal(ok.status, 0, ok.stderr);
  for (const bad of ["x\x1b[31mred", "a\rb", "a\tb", "a\u2028b", 'say "x"', "", "a".repeat(121)]) {
    const run = p.story("picture", "1", p.png(), "--label", bad);
    assert.equal(run.status, 1, JSON.stringify(bad));
    assert.match(run.stderr, /label/i, JSON.stringify(bad)); assert.doesNotMatch(run.stderr, /No file/);
  }
  assert.equal(p.pictures().length, 1);
});

test("T9 --replace deletes only inside the real <state>/pictures/: a `..` path, an outside path and a path through a junction are only unlisted", (t) => {
  const p = labelled(t);
  const state = path.join(p.main, ".trickster");
  assert.equal(p.story("picture", "1", p.png(), "--label", "Board 1440: final").status, 0);
  const outside = path.join(p.dir, "victim é.txt"); fs.writeFileSync(outside, "keep");
  const sibling = path.join(state, "keep.txt"); fs.writeFileSync(sibling, "keep");
  const away = path.join(p.dir, "away"); fs.mkdirSync(away); fs.writeFileSync(path.join(away, "far.png"), "keep");
  fs.symlinkSync(away, path.join(state, "pictures", "link"), "junction");
  const file = path.join(state, "stories.json"); const list = JSON.parse(fs.readFileSync(file, "utf8"));
  list.items[0].pictures.push(...[path.join(state, "pictures", "..", "keep.txt"), outside, path.join(state, "pictures", "link", "far.png")].map((one) => ({ path: one, label: "Board 1440: final" })));
  fs.writeFileSync(file, JSON.stringify(list));
  const done = p.story("picture", "1", p.png(), "--label", "Board 1440: final", "--replace");
  assert.equal(done.status, 0, done.stderr);
  assert.equal(p.pictures().filter((one) => one.label === "Board 1440: final").length, 1, "all the older ones are unlisted");
  for (const kept of [sibling, outside, path.join(away, "far.png")]) assert.equal(fs.readFileSync(kept, "utf8"), "keep", kept);
});

test("T12 story picture copies and never deletes its source; a source that is a link is refused", (t) => {
  const p = labelled(t);
  const source = p.png();
  assert.equal(p.story("picture", "1", source, "--label", "Board 1440: final").status, 0);
  assert.ok(fs.existsSync(source), "the source stays");
  const link = path.join(p.dir, "link.png");
  try { fs.symlinkSync(source, link); } catch (error) { if (error.code === "EPERM" || error.code === "EACCES") return; throw error; } // no symlink right on this PC: nothing to check
  const run = p.story("picture", "1", link, "--label", "Rail 1440: final");
  assert.equal(run.status, 1); assert.doesNotMatch(run.stderr, /No file/);
  assert.equal(p.pictures().length, 1);
});
