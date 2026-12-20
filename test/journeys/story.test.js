const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { shipping, read } = require("../helpers/ship");
const { gitIn } = require("../helpers/project");
const { commitSpec } = require("../helpers/probe-spec");
const { openStore } = require("../../scripts/story/store");
const { addStory, setStory, stepStory } = require("../../scripts/story/stories");
const Facts = require("../../scripts/story/facts");

test("story: spec, failing tests fact, build, review, local status, PR, merge gate, watcher; retained facts", (t) => {
  const p = shipping(t); const store = openStore(p.wt); store.setClone("a");
  store.change((list) => addStory(list, { title: "Lane feature", kind: "feature" }));
  require("../helpers/spec-ready").readySpec(p, 1, { branch: "feature/a-1-spec", file: "lane.md" }); // #857: the spec is ready, so the tests-first gate speaks
  store.record({ story: "a-1", kind: "agent-started", by: "test-writer", via: "hook", data: { role: "test-writer" } }); // the full chain has started: the card waits for the tests-written fact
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
  store.change((list) => addStory(list, { title: "UI feature", kind: "feature", doneWhen: ["the UI works"] }));
  const tests = p.commit("test/ui.test.js", "// ui\n", "Tests first: UI feature (failing)"); // merge counts tests-first again (#671)
  p.commit("A/input.txt", "implemented"); assert.equal(p.run("ship", p.args).status, 0);
  store.change((list) => setStory(list, 1, { pr: 1, branch: "feature/x" }));
  let run = p.run("merge", ["1"]); assert.equal(run.status, 1); assert.match(run.stderr, /tests-written/);
  store.record({ story: "1", kind: "tests-written", by: "test-writer", data: { commit: tests, branch: "feature/x", failing: 1 } });
  run = p.run("merge", ["1"]); assert.equal(run.status, 1); assert.match(run.stderr, /Look OK/);
  store.change((list) => stepStory(list, 1, { add: "Look OK", type: "task", serves: 1, done: true }));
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
  commitSpec({ dir, main }, 1, { branch: "feature/a-1-board" }); // the fact below names this branch: a feature card needs its spec there (#675)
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

test("card save (#326, #742: under planner.overlap=warn, the old default): a card's Files that another open branch also changes warn on stderr; the save still exits 0", { timeout: 120000 }, (t) => {
  const p = specProject(t, { overlap: "warn" });
  const file = path.join(p.dir, "card é.md");
  fs.writeFileSync(file, p.cardText("rules/stories.md", "README.md"));
  const done = p.run("card", "save", "227", file);
  assert.equal(done.status, 0, done.stderr);
  const warnings = done.stderr.split("\n").filter((line) => /declares /.test(line));
  assert.equal(warnings.length, 1, done.stderr);
  assert.match(warnings[0], /\(#313\) declares rules\/stories\.md/,"README.md is shared; #300's branch is found by name");
  assert.match(done.stdout, /Card saved on .*\(#227\)/);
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
