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
const { ROOT, PIN, project, minimalConfig, gitIn } = require("./helpers/project");
const { commitSpec } = require("./helpers/probe-spec");

const lib = (...parts) => require(path.join(ROOT, "scripts", ...parts)); // inside each test: one missing module fails its tests only
const CLI = path.join(ROOT, "bin", "trickster.js");
const run = (cwd, args, env = {}) => spawnSync(process.execPath, [CLI, ...args], { cwd, encoding: "utf8", windowsHide: true, env: { ...process.env, ...env } });
const story = (cwd, args, env) => run(cwd, ["story", ...args], env);
const hook = (name, input, env = {}) => spawnSync(process.execPath, [path.join(ROOT, "scripts", "hooks", `${name}.js`)], { input: JSON.stringify(input), cwd: input.cwd, encoding: "utf8", windowsHide: true, env: { ...process.env, CLAUDE_PROJECT_DIR: input.cwd, ...env } });
const NOW = Date.parse("2026-11-24T10:00:00.000Z");
const HOUR = 3600000;
// The first project's words and its owner's folders, spelled in pieces (test/phase1-hooks.test.js does the same)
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


// ---------- the job card

test("card check: every section with text, in the card's own words; a missing or empty one named", () => {
  const { check, SECTIONS } = lib("story", "cards.js");
  assert.deepEqual(SECTIONS, ["Problem", "Files", "Build", "Tests", "Spec values", "Don't touch", "Done", "You'd accept when"]);
  assert.deepEqual(check(CARD), { ok: true, missing: [] });
  const lacking = check(CARD.replace(/## Spec values\n[^\n]+\n/, "## Spec values\n\n").replace("## Done", "## Notes"));
  assert.equal(lacking.ok, false);
  assert.deepEqual(lacking.missing, ["Spec values", "Done"]);
});

test("card check: a Files path under runtime.protected needs ## Failure modes, each mode with its test or n/a", () => {
  const { check, FAILURE_MODES } = lib("story", "cards.js");
  const guarded = { runtime: { protected: ["src/core/"] } };
  const card = CARD.replace("- `src/cart.js`", "- `src/core/store.js`");
  assert.equal(check(card).ok, true, "no protected paths configured: no failure modes asked");
  const refused = check(card, guarded);
  assert.equal(refused.ok, false);
  assert.ok(refused.missing.includes("Failure modes"));
  const modes = FAILURE_MODES.map((mode) => `- ${mode}: n/a: read only`).join("\n");
  assert.equal(check(`${card}\n## Failure modes\n${modes}\n`, guarded).ok, true);
});

test("tests first: a card or a brief for a feature story is refused without its tests-written fact, nothing saved", (t) => {
  const { main, card, dir } = withStories(t, ["feature"]);
  startChain(main);
  const saved = story(main, ["card", "save", "1", card]);
  assert.equal(saved.status, 1, saved.stdout);
  assert.match(saved.stderr, /tests-written/);
  assert.equal(story(main, ["card", "show", "1"]).status, 1, "no card was saved");
  const brief = story(main, ["card", "brief", "1"]);
  assert.equal(brief.status, 1);
  assert.match(brief.stderr, /[^\n]*\(#1\) has no tests-written fact/);
  assert.equal(testsWritten(main, 1).status, 0);
  commitSpec({ dir, main }, 1, { branch: "feature/x" }); // the fact names feature/x: the card's spec is read there (#675)
  assert.equal(story(main, ["card", "save", "1", card]).status, 0);
  assert.match(story(main, ["card", "show", "1"]).stdout, /## Problem\nThe cart page is missing\./);
  const ok = story(main, ["card", "brief", "1"]);
  assert.equal(ok.status, 0, ok.stderr);
  assert.equal(ok.stdout.trim(), "Job card on story #1, branch feature/x. Read it with: trickster story card show 1\nChain: spec-reviewer, test-writer, builder, card-reviewer"); // the chain that started
});

test("tests first: the branch kinds come from prGate.testsFirst; a docs story's card needs no fact", (t) => {
  const { main, card } = withStories(t, ["docs", "fix", "feature"], minimalConfig({ prGate: { testsFirst: ["feature"] }, planner: { overlap: "warn" } })); // #742: the three stories share one file; this test is about tests first
  startChain(main);
  assert.equal(story(main, ["card", "save", "1", card]).status, 0, "docs: never tests first");
  assert.equal(story(main, ["card", "save", "2", card]).status, 0, "fix: not in this project's testsFirst");
  assert.equal(story(main, ["card", "save", "3", card]).status, 1, "feature: tests first");
});

test("card save: an incomplete card is refused naming its missing sections", (t) => {
  const { main, dir } = withStories(t, ["docs"]);
  const thin = writeFile(dir, "thin.md", "## Problem\nx\n");
  const saved = story(main, ["card", "save", "1", thin]);
  assert.equal(saved.status, 1);
  assert.match(saved.stderr, /Card is missing: Files, Build, Tests, Spec values, Don't touch, Done, You'd accept when/);
});

test("card review: unmet Build and Tests bullets, files outside the card or in Don't touch", () => {
  const { review, formatReview } = lib("story", "cards.js");
  const clean = review(CARD, " src/cart.js       | 10 +\n test/cart.test.js |  8 +\n 2 files changed\n");
  assert.equal(clean.ok, true, formatReview(clean));
  const bad = review(CARD, " src/core/db.js | 3 +\n README.md | 1 +\n");
  assert.equal(bad.ok, false);
  assert.deepEqual(bad.forbidden, ["src/core/db.js"]);
  assert.deepEqual(bad.outside, ["src/core/db.js", "README.md"]);
  assert.equal(bad.unmet.length, 2);
  assert.match(formatReview(bad), /In Don't touch: src\/core\/db\.js/);
});

test("card review: the 'Tests first:' commit touches a test file and comes before any code", () => {
  const { testsFirst } = lib("story", "cards.js");
  assert.deepEqual(testsFirst([{ subject: "Tests first: cart (failing)", files: ["test/cart.test.js"] }, { subject: "Cart", files: ["src/cart.js"] }]), { ok: true });
  assert.match(testsFirst([{ subject: "Cart", files: ["src/cart.js"] }, { subject: "Tests first: cart", files: ["test/cart.test.js"] }]).problem, /changes code before/);
  assert.match(testsFirst([{ subject: "Tests first: cart", files: ["src/cart.js"] }]).problem, /touches no test file/);
  assert.match(testsFirst([{ subject: "Cart", files: ["src/cart.js"] }]).problem, /no "Tests first:" commit/);
  // a Python project's tests count too (tests-first is the same rule in any language)
  assert.deepEqual(testsFirst([{ subject: "Tests first: totals", files: ["tests/test_totals.py"] }, { subject: "Totals", files: ["lib/totals.py"] }]), { ok: true });
});

test("card rules: the project bits come from project.brief and codex.worktreeRoot, nothing of another project", (t) => {
  const config = minimalConfig({ project: { name: "shop-web", brief: "A web shop: an Express API and a React front end." }, codex: { worktreeRoot: "D:/codex-wt" } });
  const { main } = project(t, { config });
  const builder = story(main, ["card", "rules", "builder", "--scratchpad", "D:/scratch"]);
  assert.equal(builder.status, 0, builder.stderr);
  assert.match(builder.stdout, /A web shop: an Express API and a React front end\./);
  assert.match(builder.stdout, /D:\/scratch\/<short-name>/);
  assert.doesNotMatch(builder.stdout, /\[codex\]|\{\{/);
  const codex = story(main, ["card", "rules", "codex"]);
  assert.match(codex.stdout, /D:\/codex-wt/);
  assert.doesNotMatch(codex.stdout, /\[builder\]/);
  // the temp project's own path can hold the machine user's name: it is not a word of the card rules
  const own = [main, fs.realpathSync.native(main)].flatMap((p) => [p, p.replaceAll("\\", "/")]);
  for (const text of [builder.stdout, codex.stdout]) assert.doesNotMatch(own.reduce((all, p) => all.replaceAll(p, ""), text), GNG_WORDS);
  assert.match(story(main, ["card", "rules", "nobody"]).stderr, /builder\|codex\|either/);
});

// ---------- the agents-status hook (the running agents, their facts, the builder's gate)

test("agents-status: a builder started on a tests-first story without tests-written is blocked (exit 2)", (t) => {
  const { main } = withStories(t, ["feature"]);
  startChain(main);
  const start = { hook_event_name: "PreToolUse", tool_name: "Agent", cwd: main, tool_input: { subagent_type: "builder", description: "build", prompt: "Job card on story #1, branch feature/x. Read it with: trickster story card show 1" } };
  const blocked = hook("agents-status", start);
  assert.equal(blocked.status, 2);
  assert.match(blocked.stderr, /#1 has no tests-written fact/);
  testsWritten(main, 1);
  assert.equal(hook("agents-status", start).status, 0);
  const shown = story(main, ["show", "1"]).stdout;
  assert.match(shown, /builder/);
  const state = path.join(main, ".trickster");
  const agents = JSON.parse(fs.readFileSync(path.join(state, "agents-active.json"), "utf8"));
  assert.deepEqual(agents.map((one) => [one.role, one.job.startsWith("#1")]), [["builder", true]]);
  const facts = fs.readFileSync(path.join(state, "facts.jsonl"), "utf8");
  assert.match(facts, /"kind":"agent-started".*"role":"builder".*"branch":"feature\/x"/);
  // its stop: the entry off, agent-stopped and (a DONE report) built; #904: built needs the builder's green end check at the branch head
  fs.appendFileSync(path.join(state, "runs.jsonl"), `${JSON.stringify({ kind: "check", branch: "feature/x", sha: gitIn(main, "rev-parse", "feature/x").trim(), lanes: [], status: "green", story: "1", seconds: 1, at: new Date().toISOString() })}\n`);
  assert.equal(hook("agents-status", { hook_event_name: "SubagentStop", cwd: main, agent_type: "builder", agent_id: "ag1", last_assistant_message: "DONE: built on feature/x, 4/4 tests" }).status, 0);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(state, "agents-active.json"), "utf8")), []);
  const after = fs.readFileSync(path.join(state, "facts.jsonl"), "utf8");
  assert.match(after, /"kind":"agent-stopped"/);
  assert.match(after, /"kind":"built"/);
});

test("agents-status: a reviewer needs no fact; bad input and a reviewer's prompt naming no story never block", (t) => {
  const { main } = withStories(t, ["feature"]);
  assert.equal(hook("agents-status", { hook_event_name: "PreToolUse", tool_name: "Agent", cwd: main, tool_input: { subagent_type: "card-reviewer", prompt: "review #1" } }).status, 0);
  assert.equal(hook("agents-status", { hook_event_name: "PreToolUse", tool_name: "Agent", cwd: main, tool_input: { subagent_type: "card-reviewer", prompt: "review the thing" } }).status, 2); // #707: a gated start naming no story is refused once the list holds a story
  const garbage = spawnSync(process.execPath, [path.join(ROOT, "scripts", "hooks", "agents-status.js")], { input: "{not json", cwd: main, encoding: "utf8", windowsHide: true });
  assert.equal(garbage.status, 0);
});


// ---------- #707: which roles the hook gates (docs/specs/brief-names-story.md)

test("gatedRoles: the reviewers of reviewersOf plus spec-reviewer, test-writer, builder and codex; a non-string entry dropped", () => {
  const { gatedRoles, reviewersOf } = lib("hooks", "agent-gates.js");
  const config = { review: { reviewers: ["perf-reviewer", 7, null, { a: 1 }] } };
  const all = ["card-reviewer", "security-reviewer", "ux-reviewer", "isolation-reviewer", "perf-reviewer", "spec-reviewer", "test-writer", "builder", "codex"];
  assert.deepEqual(gatedRoles(config).slice().sort(), all.slice().sort());
  assert.deepEqual(gatedRoles({}).slice().sort(), all.filter((role) => role !== "perf-reviewer").sort());
  for (const role of reviewersOf(config)) assert.ok(gatedRoles(config).includes(role), role);
});

test("agents-status: a role that is not gated starts with no story, or with two, and is listed by its description", (t) => {
  const { main } = withStories(t, ["docs", "docs"]);
  for (const role of ["explore-cheap", undefined, "module-reviewer"]) {
    for (const prompt of ["look around", "compare #1 with #2"]) {
      const done = hook("agents-status", { hook_event_name: "PreToolUse", tool_name: "Agent", cwd: main, tool_input: { ...(role ? { subagent_type: role } : {}), description: "scan é", prompt } });
      assert.equal(done.status, 0, `${role}: ${done.stderr}`);
    }
  }
  const agents = JSON.parse(fs.readFileSync(path.join(main, ".trickster", "agents-active.json"), "utf8"));
  assert.equal(agents.length, 6, "each listed by its description");
});
