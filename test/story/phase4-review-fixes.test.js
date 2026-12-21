// Split of phase4-tests-first.test.js (#634, 260-line limit): phase4-review-fixes.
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
  for (const kind of kinds) assert.equal(story(where.main, ["add", `A ${kind} story`, "--kind", kind]).status, 0);
  return { ...where, card: writeFile(where.dir, "card.md", CARD) };
}
const testsWritten = (cwd, id, branch = "feature/x") => story(cwd, ["fact", String(id), "tests-written", "--force", "test setup: no tool wrote it", "--by", "test-writer", "--data", JSON.stringify({ branch, commit: "abc1234", failing: 3 })]);


// ---------- review fixes (phase 4 review, 24-11)

test("review: a plugin agent's name (trickster:builder) is its role: the gate blocks, built recorded, a bare APPROVED approves nothing", (t) => {
  const { main, dir } = withStories(t, ["feature"]);
  startChain(main);
  require("../helpers/spec-ready").readySpec({ main, dir }, 1); // #857: the spec is ready, so the tests-first gate speaks
  const start = (role) => hook("agents-status", { hook_event_name: "PreToolUse", tool_name: "Agent", cwd: main, tool_input: { subagent_type: role, prompt: "Job card on story #1, branch feature/x. Read it with: trickster story card show 1" } });
  const blocked = start("trickster:builder");
  assert.equal(blocked.status, 2);
  assert.match(blocked.stderr, /#1 has no tests-written fact/);
  testsWritten(main, 1);
  assert.equal(start("trickster:builder").status, 0);
  fs.appendFileSync(path.join(main, ".trickster", "runs.jsonl"), `${JSON.stringify({ kind: "check", branch: "feature/x", sha: gitIn(main, "rev-parse", "feature/x").trim(), lanes: [], status: "green", story: "1", seconds: 1, at: new Date().toISOString() })}\n`); // #904: built needs the builder's green end check
  hook("agents-status", { hook_event_name: "SubagentStop", cwd: main, agent_type: "trickster:builder", agent_id: "b1", last_assistant_message: "DONE: built" });
  lib("ship", "status.js").save({ trust: lib("lib", "main-checkout.js").trustDir(main) }, gitIn(main, "rev-parse", "feature/x").trim(), []); // #420 Part 1: a reviewer starts on a green light check
  assert.equal(start("trickster:card-reviewer").status, 0);
  hook("agents-status", { hook_event_name: "SubagentStop", cwd: main, agent_type: "trickster:card-reviewer", agent_id: "r1", last_assistant_message: "APPROVED: spec and quality" });
  const facts = fs.readFileSync(path.join(main, ".trickster", "facts.jsonl"), "utf8");
  assert.match(facts, /"kind":"built"/);
  // #84 Part 0, #876: the bare APPROVED first line approves nothing; with no verdict line at all it is no CHANGES fact either
  assert.doesNotMatch(facts, /"kind":"approved"/);
  assert.doesNotMatch(facts, /"kind":"verdict"/);
  // #276: the stop report lands in the story's log, never as a step
  const item = JSON.parse(fs.readFileSync(path.join(main, ".trickster", "stories.json"), "utf8")).items.find((one) => one.id === 1);
  assert.ok(item.log.some((entry) => entry.kind === "report" && entry.text === "builder: DONE: built"), JSON.stringify(item.log));
  assert.ok(!item.steps.some((step) => /DONE: built|APPROVED/.test(step.text)), "no report became a step");
});

test("review: with a story on the list a builder start naming no story is refused, testsFirst set or not (#707)", (t) => {
  const { main } = withStories(t, ["feature"]);
  const start = (cwd) => hook("agents-status", { hook_event_name: "PreToolUse", tool_name: "Agent", cwd, tool_input: { subagent_type: "builder", prompt: "build the thing" } });
  const refused = start(main);
  assert.equal(refused.status, 2);
  assert.match(refused.stderr, /names no story/);
  const open = withStories(t, ["feature"], minimalConfig({ prGate: { testsFirst: [] } }));
  assert.equal(start(open.main).status, 2); // #707: with a story on the list the gate no longer depends on testsFirst
});

test("review: an unreadable coordinator lock stays held even when old", (t) => {
  const { acquireCoordinator } = lib("lib", "coordinator.js");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster-coord-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, "coordinator.json");
  fs.writeFileSync(file, "");
  assert.throws(() => acquireCoordinator(file, { pid: 5, isAlive: () => true }), /Another coordinator/);
  assert.equal(fs.readFileSync(file, "utf8"), "", "never moved aside or rewritten");
  assert.deepEqual(fs.readdirSync(dir), ["coordinator.json"]);
  const old = new Date(Date.now() - 10000);
  fs.utimesSync(file, old, old);
  assert.throws(() => acquireCoordinator(file, { pid: 5, isAlive: () => true }), /Another coordinator/);
  assert.equal(fs.readFileSync(file, "utf8"), "", "age never permits taking over unreadable state");
});

test("review: pr-format: a checklist line of the template is left as is only while its box is unticked", () => {
  const { checkBody } = lib("hooks", "pr-format.js");
  const template = "## Checks\n- [ ] I ran the tests\n";
  assert.deepEqual(checkBody("## Checks\n- [x] I ran the tests\n", template), { ok: true, errors: [] });
  assert.deepEqual(checkBody("## Checks\n- [X] I ran the tests\n", template), { ok: true, errors: [] });
  assert.match(checkBody("## Checks\n- [ ] I ran the tests\n", template).errors[0], /template text left/);
});

test("review: trickster rule refuses a name with a path in it; nothing outside the package is printed", (t) => {
  const { main } = project(t);
  for (const name of ["agent:../../package", "rule:../README", "skill:a/../../b", "rule:a b"]) {
    const ran = run(main, ["rule", name]);
    assert.equal(ran.status, 1, name);
    assert.equal(ran.stdout, "", name);
  }
  const { resolve, coreFile } = lib("lib", "overrides.js");
  assert.equal(resolve(main, { extensions: [] }, "agent", "../../package"), null);
  assert.throws(() => coreFile("rule", "../x"), /not a name/);
});

test("review: a story's kind is fixed once it has a card or an agent started on it (the gate can't be dodged)", (t) => {
  const { main, card } = withStories(t, ["feature", "feature", "docs"]);
  assert.equal(story(main, ["set", "1", "--kind", "docs"]).status, 0, "no card, no agent yet: a kind may still change");
  assert.equal(story(main, ["set", "1", "--kind", "feature"]).status, 0);
  story(main, ["card", "save", "3", card]);
  const carded = story(main, ["set", "3", "--kind", "feature"]);
  assert.equal(carded.status, 1);
  assert.match(carded.stderr, /kind is fixed/);
  testsWritten(main, 2);
  hook("agents-status", { hook_event_name: "PreToolUse", tool_name: "Agent", cwd: main, tool_input: { subagent_type: "builder", prompt: "Job card on story #2, branch feature/x." } });
  assert.equal(story(main, ["set", "2", "--kind", "docs"]).status, 1, "an agent started on it");
});

test("review: an override naming a safety gate in another case is refused too", (t) => {
  const { loadOverrides } = lib("lib", "overrides.js");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster-ovr-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  writeFile(dir, "x.md", "x");
  const loaded = loadOverrides(dir, { extensions: [{ kind: "override", replaces: "rule:Tests-First", file: "x.md" }] });
  assert.equal(loaded.active.length, 0);
  assert.match(loaded.refused[0].why, /safety gate/);
});

test("review: batch line: a title past 32 characters is cut there, the goal past 40 at 40", () => {
  const { batchLine } = lib("story", "orchestrate.js");
  const line = batchLine({ items: [{ id: 3, title: "x".repeat(50), stage: "todo" }], batch: { name: "n", goal: "g".repeat(60), ids: [3] } });
  assert.equal(line, `◆ ${"g".repeat(40)} · next: #3 ${"x".repeat(32)}`);
});

