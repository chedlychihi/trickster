// Split of phase4-tests-first.test.js (#634, 260-line limit): phase4-tiny-route.
// Phase 4a (docs/specs/trickster.md, Order 4): the job card and its tests-first gate (a card or brief refused without
// the story's tests-written fact), the coordinator, the orchestration check, batch lines, the hooks agents-status,
// guided-collab, welcome and pr-format, the audits (doc sizes, doc templates, near copies, baseline) and overrides of
// core agents, skills and rules (Spec values, "Overrides"; the Rules unit test). Pure rules are tested on values, the
// CLI and the hooks on a throwaway git project in a folder with spaces and non-ASCII letters.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, PIN, project, minimalConfig, gitIn } = require("../helpers/project");
const { commitSpec } = require("../helpers/probe-spec");

const lib = (...parts) => require(path.join(ROOT, "scripts", ...parts)); // inside each test: one missing module fails its tests only
const CLI = path.join(ROOT, "bin", "trickster.js");
const run = (cwd, args, env = {}) => spawnSync(process.execPath, [CLI, ...args], { cwd, encoding: "utf8", windowsHide: true, env: { ...process.env, ...env } });
const story = (cwd, args, env) => run(cwd, ["story", ...args], env);
const hook = (name, input, env = {}) => spawnSync(process.execPath, [path.join(ROOT, "scripts", "hooks", `${name}.js`)], { input: JSON.stringify(input), cwd: input.cwd, encoding: "utf8", windowsHide: true, env: { ...process.env, CLAUDE_PROJECT_DIR: input.cwd, ...env } });
const NOW = Date.parse("2026-11-24T10:00:00.000Z");
const HOUR = 3600000;
// The first project's words and its owner's folders, spelled in pieces (test/unit/phase1-hooks.test.js does the same)
const GNG_WORDS = new RegExp([["\\bg", "ng\\b"], ["dis", "cord"], ["\\bw", "ow\\b"], ["gui", "ld"], ["chi", "hi"], ["desk", "top[\\\\/]"], ["\\bra", "id\\b"], ["myth", "ic"]].map((parts) => parts.join("")).join("|"), "i");

const { riskTable } = require("../helpers/card");
const CARD = require("../helpers/card").smallCard({ change: "The cart total in `total()`", know: [["Spec", "`docs/specs/cart.md`: \"Total\" in bold"]] });

function writeFile(dir, name, text) {
  const file = path.join(dir, name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
  return file;
}

/** The full chain has started on every story of the project (a test-writer ran): the tests-first gate holds a card then (#438 Fix 6: the small route is the default) */
function startChain(main) {
  for (let id = 1; id < 20; id += 1) {
    const done = story(main, ["fact", String(id), "agent-started", "--force", "test setup: the full chain has started", "--by", "test-writer", "--data", JSON.stringify({ role: "test-writer" })]);
    if (done.status !== 0) break;
  }
}

/** A project with one story of each kind given (1, 2, …) and a card file in its folder */
function withStories(t, kinds, config) {
  const where = project(t, config ? { config } : undefined);
  for (const [at, kind] of kinds.entries()) {
    assert.equal(story(where.main, ["add", `A ${kind} story`, "--kind", kind]).status, 0);
    if (["feature", "fix"].includes(kind)) commitSpec(where, at + 1, { file: `probe-${at + 1}.md` }); // a feature card needs its spec on the story's branch (#675); every tests-first story a ready one (#857)
  }
  return { ...where, card: writeFile(where.dir, "card.md", CARD) };
}
const testsWritten = (cwd, id, branch = "feature/x") => story(cwd, ["fact", String(id), "tests-written", "--force", "test setup: no tool wrote it", "--by", "test-writer", "--data", JSON.stringify({ branch, commit: "abc1234", failing: 3 })]);


// ---------- the tiny route (#300, docs/features/reviews-and-building.md, replacing the light path of #76; Test plan "Test files")

/** A project with one story per [kind] (1, 2, …), story 1 on branch feature/x, a later one on its own (#1225), the card files in its folder */
function withSized(t, stories, config) {
  const where = project(t, config ? { config } : undefined);
  for (const [at, [kind]] of stories.entries()) {
    const branch = at ? `feature/x${at + 1}` : "feature/x";
    const added = story(where.main, ["add", `A ${kind} story`, "--kind", kind, "--branch", branch]);
    assert.equal(added.status, 0, added.stderr);
    if (["feature", "fix"].includes(kind)) commitSpec(where, at + 1, { branch, file: `probe-${at + 1}.md` }); // a feature card needs its spec on the story's branch (#675); every tests-first story a ready one (#857)
  }
  return { ...where, card: writeFile(where.dir, "card.md", CARD) };
}
// a card the route rule makes tiny: its Change cell expects at most tinyMaxLines changed lines
const TINY_CARD = CARD.replace("in `total()`", "in `total()` (about 5 changed lines)");

test("tiny route: a fix whose card routes tiny is saved; its card, brief and builder need no tests-written fact", (t) => {
  const { main, dir, card } = withSized(t, [["fix"]]);
  startChain(main);
  const saved = story(main, ["card", "save", "1", writeFile(dir, "tiny.md", TINY_CARD)]);
  assert.equal(saved.status, 0, saved.stderr);
  assert.match(saved.stdout, /[^\n]*\(#1\) route tiny: 5 lines/);
  const brief = story(main, ["card", "brief", "1"]);
  assert.equal(brief.status, 0, brief.stderr);
  assert.match(brief.stdout.trim(), /^Job card on story #1, branch \S+\. Read it with: trickster story card show 1\nRoute: tiny \(at most 20 lines\)$/);
  const start = hook("agents-status", { hook_event_name: "PreToolUse", tool_name: "Agent", cwd: main, tool_input: { subagent_type: "trickster:builder", prompt: brief.stdout.trim() } });
  assert.equal(start.status, 0, start.stderr);
});

function failureModesOk() {
  return lib("story", "cards.js").FAILURE_MODES.map((mode) => [mode, "none: read only"]);
}

test("no card refusal: a normal card of a fix is saved and briefed, and its builder starts, with no tests-written fact", (t) => {
  const { main, card } = withSized(t, [["fix"]]);
  startChain(main);
  const saved = story(main, ["card", "save", "1", card]);
  assert.equal(saved.status, 0, saved.stderr);
  const brief = story(main, ["card", "brief", "1"]);
  assert.equal(brief.status, 0, brief.stderr);
  const start = hook("agents-status", { hook_event_name: "PreToolUse", tool_name: "Agent", cwd: main, tool_input: { subagent_type: "trickster:builder", prompt: brief.stdout.trim() } });
  assert.equal(start.status, 0, start.stderr);
});

test("tiny route order: the builder's Tests first commit, its fact and the fix pass check-tests and the merge gate", (t) => {
  const { main, wt, dir } = withSized(t, [["fix"]], minimalConfig({ branches: { base: "main" } }));
  assert.equal(story(main, ["card", "save", "1", writeFile(dir, "tiny.md", TINY_CARD)]).status, 0, "the tiny card");
  const commit = (message) => { gitIn(wt, "add", "-A"); gitIn(wt, "commit", "-qm", message); return gitIn(wt, "rev-parse", "HEAD").trim(); };
  writeFile(wt, "test/cart.test.js", "// failing test\n");
  const tests = commit("Tests first: cart (failing)");
  const fact = story(wt, ["fact", "1", "tests-written", "--force", "test setup: no tool wrote it", "--by", "builder", "--data", JSON.stringify({ branch: "feature/x", commit: tests, failing: 1 })]);
  assert.equal(fact.status, 0, fact.stderr);
  writeFile(wt, "src/cart.js", "module.exports = 1;\n");
  commit("Fix cart");
  const checked = story(wt, ["check-tests", "1"]);
  assert.equal(checked.status, 0, checked.stdout + checked.stderr);
  const store = lib("story", "store.js").openStore(wt);
  const item = store.read().items.find((one) => one.id === 1);
  assert.deepEqual(lib("checks", "feature-tests.js").inspectFeatureTests(wt, store, item), []);
});

test("tiny route order: the builder's fact changes nothing else: the fix first, or a Tests first commit of a .css only, refused as today", () => {
  const { checkFeatureTests } = lib("checks", "feature-tests.js");
  const config = lib("lib", "config.js").withDefaults({ version: 1, trickster: PIN });
  const tests = { hash: "b", subject: "Tests first: cart (failing)", files: ["test/cart.test.js"] };
  const fix = { hash: "c", subject: "Fix cart", files: ["src/cart.js"] };
  const run_ = (commits) => checkFeatureTests({ story: { id: 1, kind: "fix" }, config, commits, fact: { by: "builder", data: { commit: "b" } }, factCommit: "b" });
  assert.deepEqual(run_([tests, fix]), []);
  assert.ok(run_([fix, tests]).length, "the fix before its test");
  assert.ok(run_([{ ...tests, files: ["web/cart.css"] }, fix]).length, "a visual fix needs its target test file");
});

// #353 (docs/features/reviews-and-building.md): a story linked to a branch reads the tests-written fact of that branch only

// ---------- spec template v2 (spec one-away-mode Part 2, values 9, 14, 15; #444). The order below is the spec's.

const V2_HEADINGS = ["Spec values", "Touches", "Alternatives and non-goals", "Rollout", "Contract", "Test plan", "Status"];
const specDoc = (marker, headings) => `<!-- template: ${marker} -->\n${headings.map((one) => `## ${one}\n\ntext\n`).join("\n")}`;

test("spec template v2: a marked spec lacking Touches, Alternatives and non-goals, Rollout or Contract is a finding; a complete one is clean", () => {
  const { templateProblems } = lib("audit", "doc-templates.js");
  assert.deepEqual(templateProblems({ "docs/specs/ok.md": specDoc("spec v2", V2_HEADINGS) }), []);
  for (const missing of ["Touches", "Alternatives and non-goals", "Rollout", "Contract"]) {
    const found = templateProblems({ "docs/specs/s.md": specDoc("spec v2", V2_HEADINGS.filter((one) => one !== missing)) });
    assert.equal(found.length, 1, `${missing}: ${JSON.stringify(found)}`);
    assert.match(found[0].text, new RegExp(`section "## ${missing}" is missing`));
  }
});

test("spec template v2: a v1 spec (marker `spec`, the old three headings) is not flagged", () => {
  const { templateProblems } = lib("audit", "doc-templates.js");
  assert.deepEqual(templateProblems({ "docs/specs/old.md": specDoc("spec", ["Spec values", "Test plan", "Status"]) }), []);
});
