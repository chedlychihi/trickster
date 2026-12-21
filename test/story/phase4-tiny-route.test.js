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

const CARD = `## Problem
The cart page is missing.

## Files
- \`src/cart.js\`

## Build
- The cart total in \`src/cart.js\`

## Tests
- \`test/cart.test.js\`: the total of two items

## Spec values
- \`docs/specs/cart.md\`: "Total" in bold

## Don't touch
- \`src/core/\`

## Done
- \`test/cart.test.js\` passes

## You'd accept when
- the total shows
`;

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


// ---------- the tiny route (#300, docs/specs/work-router.md, replacing the light path of #76; Test plan "Test files")

/** A project with one story per [kind, size] (1, 2, …) on branch feature/x, the card files in its folder */
function withSized(t, stories, config) {
  const where = project(t, config ? { config } : undefined);
  for (const [at, [kind, size]] of stories.entries()) {
    const added = story(where.main, ["add", `A ${kind} story`, "--kind", kind, "--size", size, "--branch", "feature/x"]);
    assert.equal(added.status, 0, added.stderr);
    if (["feature", "fix"].includes(kind)) commitSpec(where, at + 1, { branch: "feature/x", file: `probe-${at + 1}.md` }); // a feature card needs its spec on the story's branch (#675); every tests-first story a ready one (#857)
  }
  return { ...where, card: writeFile(where.dir, "card.md", CARD) };
}
// a card the route rule makes tiny: its Build expects at most tinyMaxLines changed lines
const TINY_CARD = CARD.replace("- The cart total in `src/cart.js`", "- The cart total in `src/cart.js` (about 5 changed lines)");

test("tiny route: a fix whose card routes tiny is saved; its card, brief and builder need no tests-written fact; a normal card refused as today", (t) => {
  const { main, dir, card } = withSized(t, [["fix", "S"]]);
  startChain(main);
  const plain = story(main, ["card", "save", "1", card]);
  assert.equal(plain.status, 1, "a normal card: the tests-first gate as today");
  assert.match(plain.stderr, /[^\n]*\(#1\) has no tests-written fact/);
  assert.match(story(main, ["card", "brief", "1"]).stderr, /[^\n]*\(#1\) has no tests-written fact/);
  const saved = story(main, ["card", "save", "1", writeFile(dir, "tiny.md", TINY_CARD)]);
  assert.equal(saved.status, 0, saved.stderr);
  assert.match(saved.stdout, /[^\n]*\(#1\) route tiny: 5 lines/);
  const brief = story(main, ["card", "brief", "1"]);
  assert.equal(brief.status, 0, brief.stderr);
  assert.match(brief.stdout.trim(), /^Job card on story #1, branch \S+\. Read it with: trickster story card show 1$/);
  const start = hook("agents-status", { hook_event_name: "PreToolUse", tool_name: "Agent", cwd: main, tool_input: { subagent_type: "trickster:builder", prompt: brief.stdout.trim() } });
  assert.equal(start.status, 0, start.stderr);
});

test("tiny route: a safety gate's file or a runtime.protected path routes risky and keeps the tests-first gate; nothing saved", (t) => {
  const config = minimalConfig({ runtime: { protected: ["src/core/"] } });
  const { main, dir } = withSized(t, [["fix", "S"], ["fix", "S"]], config);
  const firstRun = "\n## First real run\n- a fresh temp project\n";
  const gate = writeFile(dir, "gate.md", `${TINY_CARD.replace(/`src\/cart\.js`/g, "`scripts/checks/feature-tests.js`")}${firstRun}`);
  const guarded = writeFile(dir, "guarded.md", `${TINY_CARD.replace(/`src\/cart\.js`/g, "`src/core/store.js`")}\n## Failure modes\n${failureModesOk()}\n${firstRun}`);
  for (const [id, file] of [[1, gate], [2, guarded]]) {
    const saved = story(main, ["card", "save", String(id), file]);
    assert.equal(saved.status, 1, `#${id}: ${saved.stdout}`);
    assert.match(saved.stderr, new RegExp(`[^\\n]*\\(#${id}\\) has no tests-written fact`), `#${id}: risky is never tiny`);
    assert.equal(story(main, ["card", "show", String(id)]).status, 1, `#${id}: nothing saved`);
  }
});

function failureModesOk() {
  return lib("story", "cards.js").FAILURE_MODES.map((mode) => `- ${mode}: n/a: read only`).join("\n");
}

test("tiny route: a visual-only fix (Files only .css and .png) over tinyMaxLines is normal: the tests-first gate as today", (t) => {
  const { main, dir } = withSized(t, [["fix", "S"]]);
  startChain(main);
  const visual = writeFile(dir, "visual.md", CARD
    .replace("- `src/cart.js`", "- `web/cart.css`\n- `docs/targets/cart.png`")
    .replace("- The cart total in `src/cart.js`", "- The total's colour in `web/cart.css` (about 40 changed lines)"));
  const saved = story(main, ["card", "save", "1", visual]);
  assert.equal(saved.status, 1, saved.stdout);
  assert.match(saved.stderr, /[^\n]*\(#1\) has no tests-written fact/);
  assert.equal(story(main, ["card", "show", "1"]).status, 1, "nothing saved");
  assert.equal(testsWritten(main, 1).status, 0);
  const after = story(main, ["card", "save", "1", visual]);
  assert.equal(after.status, 0, after.stderr);
  assert.match(after.stdout, /[^\n]*\(#1\) route normal\b/);
});

test("tiny route order: the builder's Tests first commit, its fact and the fix pass check-tests and the merge gate", (t) => {
  const { main, wt, dir } = withSized(t, [["fix", "S"]], minimalConfig({ branches: { base: "main" } }));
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

// #353 (docs/specs/tests-fact-per-branch.md): a story linked to a branch reads the tests-written fact of that branch only
test("tests first: a fact written for another branch never opens this branch's card or brief; the newest fact of this branch does", (t) => {
  const { main, card, dir } = withStories(t, []);
  assert.equal(story(main, ["add", "A part two", "--kind", "feature", "--branch", "fix/new"]).status, 0);
  commitSpec({ dir, main }, 1, { branch: "fix/new" }); // its spec, on its branch (#675)
  assert.equal(testsWritten(main, 1, "fix/old").status, 0);
  const saved = story(main, ["card", "save", "1", card]);
  assert.equal(saved.status, 1, "a fact of fix/old does not open the card of fix/new");
  assert.match(saved.stderr, /[^\n]*\(#1\) has no tests-written fact/);
  assert.match(story(main, ["card", "brief", "1"]).stderr, /[^\n]*\(#1\) has no tests-written fact/);
  assert.equal(testsWritten(main, 1, "fix/new").status, 0);
  assert.equal(story(main, ["card", "save", "1", card]).status, 0);
  assert.equal(testsWritten(main, 1, "fix/old").status, 0, "a newer fact of the old branch");
  const brief = story(main, ["card", "brief", "1"]);
  assert.equal(brief.status, 0, brief.stderr);
  assert.match(brief.stdout, /branch fix\/new\./);
});

// ---------- spec template v2 (docs/specs/one-away-mode.md Part 2, values 9, 14, 15; #444). The order below is the spec's.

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
