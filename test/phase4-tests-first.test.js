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
  for (const kind of kinds) assert.equal(story(where.main, ["add", `A ${kind} story`, "--kind", kind]).status, 0);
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
  const { main, card } = withStories(t, ["feature"]);
  startChain(main);
  const saved = story(main, ["card", "save", "1", card]);
  assert.equal(saved.status, 1, saved.stdout);
  assert.match(saved.stderr, /tests-written/);
  assert.equal(story(main, ["card", "show", "1"]).status, 1, "no card was saved");
  const brief = story(main, ["card", "brief", "1"]);
  assert.equal(brief.status, 1);
  assert.match(brief.stderr, /#1 has no tests-written fact/);
  assert.equal(testsWritten(main, 1).status, 0);
  assert.equal(story(main, ["card", "save", "1", card]).status, 0);
  assert.match(story(main, ["card", "show", "1"]).stdout, /## Problem\nThe cart page is missing\./);
  const ok = story(main, ["card", "brief", "1"]);
  assert.equal(ok.status, 0, ok.stderr);
  assert.equal(ok.stdout.trim(), "Job card on story #1, branch feature/x. Read it with: trickster story card show 1\nChain: spec-reviewer, test-writer, builder, card-reviewer"); // the chain that started
});

test("tests first: the branch kinds come from prGate.testsFirst; a docs story's card needs no fact", (t) => {
  const { main, card } = withStories(t, ["docs", "fix", "feature"], minimalConfig({ prGate: { testsFirst: ["feature"] } }));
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
  for (const text of [builder.stdout, codex.stdout]) assert.doesNotMatch(text, GNG_WORDS);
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
  // its stop: the entry off, agent-stopped and (a DONE report) built
  assert.equal(hook("agents-status", { hook_event_name: "SubagentStop", cwd: main, agent_type: "builder", agent_id: "ag1", last_assistant_message: "DONE: built on feature/x, 4/4 tests" }).status, 0);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(state, "agents-active.json"), "utf8")), []);
  const after = fs.readFileSync(path.join(state, "facts.jsonl"), "utf8");
  assert.match(after, /"kind":"agent-stopped"/);
  assert.match(after, /"kind":"built"/);
});

test("agents-status: a reviewer needs no fact; bad input and a reviewer's prompt naming no story never block", (t) => {
  const { main } = withStories(t, ["feature"]);
  assert.equal(hook("agents-status", { hook_event_name: "PreToolUse", tool_name: "Agent", cwd: main, tool_input: { subagent_type: "card-reviewer", prompt: "review #1" } }).status, 0);
  assert.equal(hook("agents-status", { hook_event_name: "PreToolUse", tool_name: "Agent", cwd: main, tool_input: { subagent_type: "card-reviewer", prompt: "review the thing" } }).status, 0);
  const garbage = spawnSync(process.execPath, [path.join(ROOT, "scripts", "hooks", "agents-status.js")], { input: "{not json", cwd: main, encoding: "utf8", windowsHide: true });
  assert.equal(garbage.status, 0);
});

// ---------- the orchestration check, batch lines, the coordinator

test("orchestration check: merged not moved, ready to ship, work not started, agent silent, stalled; ships first", () => {
  const { leftOut, batchDoneRefusal } = lib("story", "orchestrate.js");
  const iso = (ms) => new Date(ms).toISOString();
  const stories = [
    { id: 1, title: "merged", stage: "checks", link: { pr: 10, branch: "feature/a" }, steps: [] },
    { id: 2, title: "built", stage: "checks", link: { branch: "feature/b" }, steps: [] },
    { id: 3, title: "not started", stage: "todo", link: { branch: "fix/c" }, steps: [] },
    { id: 4, title: "silent", stage: "building", agent: "builder", agentAt: iso(NOW - 5 * HOUR), steps: [] },
    { id: 5, title: "stalled", stage: "tests", stageAt: iso(NOW - 20 * HOUR), updatedAt: iso(NOW - 20 * HOUR), steps: [] },
    { id: 6, title: "working", stage: "building", agent: "builder", agentAt: iso(NOW - HOUR), steps: [] },
    { id: 7, title: "waiting on the user", stage: "tests", needs: "pick one", stageAt: iso(NOW - 20 * HOUR), updatedAt: iso(NOW - 20 * HOUR), steps: [] },
  ];
  const found = leftOut({
    stories, now: NOW,
    branches: [{ name: "feature/b", ahead: 2 }, { name: "fix/c", ahead: 1 }],
    prs: [{ number: 10, state: "MERGED", headRefName: "feature/a" }],
    built: new Set([2]),
  });
  assert.deepEqual(found.map((one) => [one.kind, one.id]), [["ready-to-ship", 2], ["merged-not-moved", 1], ["agent-silent", 4], ["work-not-started", 3], ["stalled", 5]]);
  assert.ok(found.every((one) => one.fix && !GNG_WORDS.test(one.fix)), "each line says its fix, in trickster's commands");
  assert.match(batchDoneRefusal(found), /Batch done waits: #2/);
  assert.equal(batchDoneRefusal(found.filter((one) => one.kind !== "ready-to-ship")), null);
});

test("batch line: the goal and the batch's next open story; nothing without a batch", () => {
  const { batchLine } = lib("story", "orchestrate.js");
  const list = { items: [{ id: 1, title: "done one", stage: "done" }, { id: 2, title: "the cart page with a long title past thirty", stage: "building" }], batch: { name: "24-11", goal: "Ship the cart", ids: [1, 2] } };
  assert.equal(batchLine(list), "◆ Ship the cart · next: #2 the cart page with a long title");
  assert.equal(batchLine({ ...list, batch: { ...list.batch, ids: [1] } }), "◆ Ship the cart");
  assert.equal(batchLine({ items: [] }), "");
});

test("batch: set with a goal, the line printed, cleared; an unknown story refused", (t) => {
  const { main } = withStories(t, ["docs", "fix"]);
  const set = story(main, ["batch", "set", "24-11", "1", "2", "--goal", "Docs and the fix"]);
  assert.equal(set.status, 0, set.stderr);
  assert.equal(story(main, ["batch", "line"]).stdout.trim(), "◆ Docs and the fix · next: #1 A docs story");
  assert.equal(story(main, ["batch", "set", "x", "9"]).status, 1);
  assert.equal(story(main, ["batch", "clear"]).status, 1, "clear is Batch done now (#438 Fix 8): refused while a batch story is neither Done nor waiting on the owner");
  for (const id of ["1", "2"]) assert.equal(story(main, ["done", id]).status, 0);
  assert.equal(story(main, ["batch", "clear"]).status, 0);
  assert.equal(story(main, ["batch", "line"]).stdout.trim(), "");
});

test("orchestration check CLI: runs without GitHub, says gh was not read, and passes --batch-done when nothing ships", (t) => {
  const { main } = withStories(t, ["docs"]);
  const fake = writeFile(path.dirname(main), "gh-down.js", "process.stderr.write('gh down'); process.exit(1);\n");
  const done = story(main, ["orchestrate", "--batch-done"], { TRICKSTER_GH: fake });
  assert.equal(done.status, 0, done.stderr);
  assert.match(done.stdout, /gh couldn't be read/);
  assert.match(done.stdout, /Nothing left out/);
});

test("coordinator: one per clone; a second refused while the first lives, a dead one's lock removed", (t) => {
  const { acquireCoordinator } = lib("lib", "coordinator.js");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster-coord-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, "coordinator.json");
  const release = acquireCoordinator(file, { pid: 111, isAlive: () => true });
  assert.throws(() => acquireCoordinator(file, { pid: 222, isAlive: () => true }), /Another coordinator \(pid 111\)/);
  const second = acquireCoordinator(file, { pid: 222, isAlive: (pid) => pid !== 111 });
  assert.equal(JSON.parse(fs.readFileSync(file, "utf8")).pid, 222);
  release(); // the first's release never removes another's lock
  assert.ok(fs.existsSync(file));
  second();
  assert.equal(fs.existsSync(file), false);
});

// ---------- the hooks guided-collab, welcome, pr-format

test("guided-collab: a pasted brief or a build request gets the spec-first context; a review or read-only ask none", () => {
  const { promptContext } = lib("hooks", "guided-collab.js");
  assert.match(promptContext("Please build a new feature for the cart"), /spec Q&A/);
  assert.match(promptContext(`# Your mission\n${"Implement the module so it works. ".repeat(20)}`), /Never code from the brief/);
  assert.equal(promptContext("review the cart feature"), null);
  assert.equal(promptContext("This is read-only: build a feature list"), null);
  assert.match(promptContext("sync"), /skill sync/);
  assert.match(promptContext("  tour "), /tour/);
  assert.equal(promptContext("what time is it"), null);
  for (const prompt of ["sync", "tour", "build a feature"]) assert.doesNotMatch(promptContext(prompt), GNG_WORDS);
});

test("welcome: a non-owner gets the how-we-work lines once with the tour offer; the owner's playbook only on the owner's clone", () => {
  const { sessionContext } = lib("hooks", "welcome.js");
  const playbook = { team: "docs/rules/team-playbook.md", owner: "docs/rules/owner-playbook.md" };
  const guest = sessionContext({ names: ["sam"], owner: "alex", seen: [], playbook });
  assert.match(guest.additionalContext, /how we work/i);
  assert.match(guest.additionalContext, /tour/);
  assert.match(guest.additionalContext, /team-playbook\.md/);
  assert.doesNotMatch(guest.additionalContext, /owner-playbook/);
  assert.equal(guest.markSeen, "sam");
  assert.doesNotMatch(sessionContext({ names: ["sam"], owner: "alex", seen: ["SAM"], playbook }).additionalContext, /tour/);
  const owner = sessionContext({ names: ["Alex"], owner: "alex", playbook });
  assert.match(owner.additionalContext, /owner-playbook\.md/);
  assert.doesNotMatch(owner.additionalContext, /how we work/i);
  const overrides = sessionContext({ names: ["alex"], owner: "alex", playbook, overrides: { active: [{ kind: "skill", name: "orchestrate", file: ".claude/skills/orchestrate/SKILL.md" }], refused: [{ replaces: "rule:tests-first", why: "a safety gate" }] } });
  assert.match(overrides.additionalContext, /skill orchestrate: use \.claude\/skills\/orchestrate\/SKILL\.md, not trickster's/);
  assert.match(overrides.additionalContext, /rule:tests-first refused: a safety gate/);
  assert.doesNotMatch(owner.additionalContext, GNG_WORDS);
});

test("pr-format: gh pr create with the template's text left or a heading missing is refused; a filled body passes", (t) => {
  const { main } = project(t);
  writeFile(main, ".github/pull_request_template.md", "## What changed\n- what changed, in one line each\n\n## How it was tested\n- the commands and their counts\n");
  const body = (text) => writeFile(main, "body.md", text);
  const create = (command) => hook("pr-format", { hook_event_name: "PreToolUse", tool_name: "Bash", cwd: main, tool_input: { command } });
  body("## What changed\n- what changed, in one line each\n\n## How it was tested\n- npm test: 12/12\n");
  const left = create('gh pr create --title "Cart" --body-file body.md');
  assert.equal(left.status, 2);
  assert.match(left.stderr, /template text left/);
  body("## What changed\n- the cart total\n");
  assert.match(create('gh pr create --title "Cart" --body-file body.md').stderr, /missing "## How it was tested"/);
  body("## What changed\n- the cart total\n\n## How it was tested\n- npm test: 12/12\n");
  assert.equal(create('gh pr create --title "Cart" --body-file body.md').status, 0);
  assert.equal(create("gh pr edit 4 --add-label x").status, 0, "an edit that sets no body is not checked");
  assert.equal(create('echo "gh pr create --body x"').status, 0, "text, not a gh command");
  const mangled = create('gh pr create --title "/cart page" --body-file body.md');
  assert.equal(mangled.status, 2);
  assert.match(mangled.stderr, /MSYS_NO_PATHCONV=1/);
});

test("pr-format: a project without a PR template checks nothing but the Git Bash title", (t) => {
  const { main } = project(t);
  writeFile(main, "body.md", "anything\n");
  const ran = hook("pr-format", { hook_event_name: "PreToolUse", tool_name: "Bash", cwd: main, tool_input: { command: "gh pr create --title Cart --body-file body.md" } });
  assert.equal(ran.status, 0, ran.stderr);
});

// ---------- the audits

test("doc sizes: a doc may not grow past its baseline plus slack, a new doc is capped, the baseline only goes down", () => {
  const { docSize, docProblems, nextDocBaseline, NEW_DOC_MAX } = lib("audit", "doc-sizes.js");
  assert.equal(docSize("a\r\nb"), 3);
  assert.deepEqual(docProblems({ "docs/a.md": 1200 }, { "docs/a.md": 1000 }), []);
  assert.match(docProblems({ "docs/a.md": 1500 }, { "docs/a.md": 1000 })[0].text, /500 bytes over its baseline 1000/);
  assert.match(docProblems({ "docs/new.md": NEW_DOC_MAX + 1 }, {})[0].text, /new doc over/);
  assert.match(docProblems({ "CLAUDE.md": 9000 }, { "CLAUDE.md": 9000 })[0].text, /read by every session/);
  assert.deepEqual(nextDocBaseline({ "docs/a.md": 900, "docs/b.md": 50 }, { "docs/a.md": 1000, "docs/gone.md": 5 }), { "docs/a.md": 900, "docs/b.md": 50 });
  assert.deepEqual(nextDocBaseline({ "docs/a.md": 1100 }, { "docs/a.md": 1000 }), { "docs/a.md": 1000 });
});

test("doc templates: a marked doc has its template's headings in order; the project's own templates count", () => {
  const { templateProblems } = lib("audit", "doc-templates.js");
  const templates = { spec: ["Spec values", "Test plan", "Status"], "module-note": ["What it does", "Tests"] };
  assert.deepEqual(templateProblems({ "docs/specs/a.md": "<!-- template: spec -->\n## Spec values\n## Test plan\n## Status\n" }, templates), []);
  assert.match(templateProblems({ "docs/specs/b.md": "<!-- template: spec -->\n## Test plan\n## Spec values\n## Status\n" }, templates)[0].text, /"## Test plan" is out of order/);
  assert.match(templateProblems({ "docs/c.md": "<!-- template: module-note -->\n## What it does\n" }, templates)[0].text, /"## Tests" is missing/);
  assert.match(templateProblems({ "docs/d.md": "<!-- template: nope -->\n" }, templates)[0].text, /unknown template "nope"/);
  assert.deepEqual(templateProblems({ "docs/e.md": "## Anything\n" }, templates), []);
});

test("near copies: a function of 15+ lines matching one in another file is named; the same file is left alone", () => {
  const { findNearCopies, describe } = lib("audit", "near-copies.js");
  const body = (name, word) => `function ${name}(items) {\n${Array.from({ length: 16 }, (_, at) => `  const ${word}${at} = items[${at}] + ${at};`).join("\n")}\n  return items;\n}\n`;
  const copies = findNearCopies([{ file: "src/a.js", text: body("total", "x") }, { file: "src/b.js", text: body("sum", "y") }]);
  assert.equal(copies.length, 1);
  assert.match(describe(copies[0]), /sum \(line 1\) is a near copy of src\/a\.js:total/);
  assert.deepEqual(findNearCopies([{ file: "src/a.js", text: body("total", "x") + body("sum", "y") }]), []);
});

test("baseline + doctor --audit: problems named and exit 1; --update-baseline records the sizes, then it is clean", (t) => {
  const { main } = project(t, { config: minimalConfig({ runtime: { scanRoots: ["src"] } }) });
  writeFile(main, "docs/rules/a.md", "x".repeat(100));
  writeFile(main, "docs/specs/s.md", "<!-- template: spec -->\n## Status\n");
  const first = run(main, ["doctor", "--audit"]);
  assert.equal(first.status, 1, first.stdout);
  assert.match(first.stdout, /docs\/specs\/s\.md: template spec: section "## Spec values" is missing/);
  writeFile(main, "docs/specs/s.md", "<!-- template: spec -->\n## Spec values\n## Test plan\n## Status\n");
  assert.equal(run(main, ["doctor", "--audit", "--update-baseline"]).status, 0);
  const { read } = lib("audit", "baseline.js");
  assert.equal(read("docSizes", main)["docs/rules/a.md"], 100);
  writeFile(main, "docs/rules/a.md", "x".repeat(2000));
  const grown = run(main, ["doctor", "--audit"]);
  assert.equal(grown.status, 1);
  assert.match(grown.stdout, /docs\/rules\/a\.md: 1900 bytes over its baseline 100/);
});

// ---------- the doc line limit (docs/specs/ship-merge.md, Spec values "Doc line limit")

const docLines = (count, end = "\n") => `${Array.from({ length: count }, (_, at) => `line ${at}`).join(end)}${end}`;
const tracked = (p, files) => { for (const [name, text] of Object.entries(files)) writeFile(p.main, name, text); p.git("add", "-A"); p.git("commit", "-qm", "docs"); };

test("doc line limit: a tracked doc over 800 lines (CRLF or LF) is a finding naming file and count; 800 is clean; unmeasured places are left alone", (t) => {
  const p = project(t, { config: minimalConfig() });
  tracked(p, { "docs/specs/lf.md": docLines(801), "docs/specs/crlf.md": docLines(801, "\r\n"), "docs/specs/edge.md": docLines(800),
    "skills/x/SKILL.md": docLines(801), "src/big.md": docLines(801), "CHANGELOG.md": docLines(801) });
  writeFile(p.main, "docs/specs/untracked.md", docLines(801)); // not in git ls-files
  const done = run(p.main, ["doctor", "--audit"]);
  assert.match(done.stdout, /docs\/specs\/lf\.md: 801 lines, over the 800-line limit: move a section to its own file and leave a one-line pointer/);
  assert.match(done.stdout, /docs\/specs\/crlf\.md: 801 lines, over the 800-line limit/, "a CRLF counts as one end");
  assert.match(done.stdout, /skills\/x\/SKILL\.md: 801 lines/);
  for (const name of ["edge.md", "untracked.md", "src/big.md", "CHANGELOG.md"]) assert.doesNotMatch(done.stdout, new RegExp(`${name.replace(".", "\\.")}: \\d+ lines`), name);
});

test("doc line limit: a path in audit.longDocsExempt is not measured, another long doc still is", (t) => {
  const p = project(t, { config: minimalConfig({ audit: { longDocsExempt: ["docs/specs/exempt.md"] } }) });
  tracked(p, { "docs/specs/exempt.md": docLines(801), "docs/specs/other.md": docLines(801) });
  const done = run(p.main, ["doctor", "--audit"]);
  assert.match(done.stdout, /docs\/specs\/other\.md: 801 lines/);
  assert.doesNotMatch(done.stdout, /exempt\.md: \d+ lines/);
});

test("doc line limit: audit.longDocsExempt must be a list of strings, the refusal naming the key; the list is accepted", () => {
  const { validateConfig } = lib("lib", "config.js");
  const config = (exempt) => ({ version: 1, trickster: PIN, audit: { longDocsExempt: exempt } });
  assert.deepEqual(validateConfig(config(["CHANGELOG.md", "docs/a.md"])), []);
  assert.match(validateConfig(config("CHANGELOG.md")).join("\n"), /audit\.longDocsExempt/);
  assert.match(validateConfig(config(["a.md", 7])).join("\n"), /audit\.longDocsExempt\[1\]/);
});

test("doc line limit: no migration step rewrites a config that lacks the key (the default applies)", () => {
  const { MIGRATIONS, REPAIRS } = lib("lib", "migrations.js");
  const raw = { version: 1, trickster: PIN, lanes: [{ name: "a", command: "x", files: ["**"] }] };
  for (const step of [...MIGRATIONS, ...REPAIRS]) if (step.config) { const { heavySlots, ...rest } = step.config(structuredClone(raw)); assert.deepEqual(rest, raw); } // the `to: 8` step adds `heavySlots` beside lanes (#438 Fix 9a), never the audit key
});

test("doc line limit: this repository's measured docs are all at most 800 lines", () => {
  const listed = require("node:child_process").execFileSync("git", ["ls-files", "-z"], { cwd: ROOT, encoding: "utf8" }).split("\0").filter(Boolean);
  const measured = listed.filter((file) => /\.md$/.test(file) && /^(docs|skills|rules|agents)\/|^(README|CLAUDE|AGENTS)\.md$/.test(file) && file !== "CHANGELOG.md");
  const long = measured.map((file) => [file, fs.readFileSync(path.join(ROOT, file), "utf8").split(/\r?\n/).length - 1]).filter(([, count]) => count > 800);
  assert.deepEqual(long, []);
});

// ---------- overrides (Spec values, "Overrides"; the Rules unit test)

test("overrides: a project agent, skill or rule with a core name wins; a safety gate, an unknown name or a missing file refused, named", (t) => {
  const { loadOverrides, resolve, GATES } = lib("lib", "overrides.js");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster ovr é "));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const core = path.join(dir, "core");
  writeFile(core, "agents/builder.md", "core builder");
  writeFile(core, "skills/hotfix/SKILL.md", "core hotfix");
  writeFile(core, "rules/no-shortcuts.md", "core rule");
  const root = path.join(dir, "project");
  for (const file of [".claude/agents/builder.md", ".claude/skills/hotfix/SKILL.md", "docs/rules/no-shortcuts.md", "docs/rules/tests-first.md"]) writeFile(root, file, "project's");
  const extensions = [
    { kind: "override", replaces: "agent:builder", file: ".claude/agents/builder.md" },
    { kind: "override", replaces: "skill:hotfix", file: ".claude/skills/hotfix/SKILL.md" },
    { kind: "override", replaces: "rule:no-shortcuts", file: "docs/rules/no-shortcuts.md" },
    { kind: "override", replaces: "rule:tests-first", file: "docs/rules/tests-first.md" },
    { kind: "override", replaces: "skill:nothing", file: ".claude/skills/hotfix/SKILL.md" },
    { kind: "override", replaces: "agent:builder", file: ".claude/agents/builder.md" },
    { kind: "override", replaces: "rule:no-shortcuts", file: "docs/rules/gone.md" },
  ];
  const loaded = loadOverrides(root, { extensions }, { coreRoot: core });
  assert.deepEqual(loaded.active.map((one) => `${one.kind}:${one.name}`), ["agent:builder", "skill:hotfix", "rule:no-shortcuts"]);
  assert.ok(GATES.includes("tests-first") && GATES.includes("merge-gate") && GATES.includes("protected-branches"));
  assert.deepEqual(loaded.refused.map((one) => one.replaces), ["rule:tests-first", "skill:nothing", "agent:builder", "rule:no-shortcuts"]);
  assert.match(loaded.refused[0].why, /safety gate/);
  assert.match(loaded.refused[1].why, /no core skill nothing/);
  assert.match(loaded.refused[2].why, /twice/);
  assert.match(loaded.refused[3].why, /no file/);
  assert.equal(resolve(root, { extensions }, "skill", "hotfix", { coreRoot: core }), path.join(root, ".claude/skills/hotfix/SKILL.md"));
  assert.equal(resolve(root, { extensions: [] }, "skill", "hotfix", { coreRoot: core }), path.join(core, "skills/hotfix/SKILL.md"));
  assert.equal(resolve(root, { extensions }, "rule", "tests-first", { coreRoot: core }), null, "no core rule of that name, and the override refused");
});

test("overrides: doctor lists each with the core version it replaced; an override of a safety gate is named and the core gate still runs", (t) => {
  const config = minimalConfig({ extensions: [
    { kind: "override", replaces: "skill:orchestrate", file: ".claude/skills/orchestrate/SKILL.md" },
    { kind: "override", replaces: "rule:tests-first", file: "docs/rules/tests-first.md" },
  ] });
  const { main, card } = withStories(t, ["feature"], config);
  startChain(main);
  writeFile(main, ".claude/skills/orchestrate/SKILL.md", "---\nname: orchestrate\ndescription: our own\n---\nOurs.\n");
  writeFile(main, "docs/rules/tests-first.md", "Tests whenever.\n");
  const doctor = run(main, ["doctor"]);
  assert.equal(doctor.status, 1, "a refused override is a problem");
  assert.match(doctor.stdout, new RegExp(`override skill:orchestrate: \\.claude/skills/orchestrate/SKILL\\.md replaces trickster ${PIN.replace(/\./g, "\\.")} skills/orchestrate/SKILL\\.md \\(sha256 [0-9a-f]{12}\\)`));
  assert.match(doctor.stdout, /problem: override rule:tests-first refused: tests-first is a safety gate/);
  assert.equal(story(main, ["card", "save", "1", card]).status, 1, "the core tests-first gate still refuses the card");
});

test("trickster rule: the project's override when one is active, else the core rule; an unknown rule named", (t) => {
  const config = minimalConfig({ extensions: [{ kind: "override", replaces: "skill:orchestrate", file: ".claude/skills/o/SKILL.md" }] });
  const { main } = project(t, { config });
  writeFile(main, ".claude/skills/o/SKILL.md", "Our orchestrate.\n");
  const shown = run(main, ["rule", "skill:orchestrate"]);
  assert.equal(shown.status, 0, shown.stderr);
  assert.equal(shown.stdout.trim(), "Our orchestrate.");
  const core = run(main, ["rule", "skill:orchestrate/job-card"]);
  assert.equal(core.status, 0, core.stderr);
  assert.match(core.stdout, /## Rules for this job/);
  assert.match(run(main, ["rule", "rule:nothing"]).stderr, /no core rule nothing/);
});

// ---------- review fixes (phase 4 review, 24-11)

test("review: a plugin agent's name (trickster:builder) is its role: the gate blocks, built recorded, a bare APPROVED approves nothing", (t) => {
  const { main } = withStories(t, ["feature"]);
  startChain(main);
  const start = (role) => hook("agents-status", { hook_event_name: "PreToolUse", tool_name: "Agent", cwd: main, tool_input: { subagent_type: role, prompt: "Job card on story #1, branch feature/x. Read it with: trickster story card show 1" } });
  const blocked = start("trickster:builder");
  assert.equal(blocked.status, 2);
  assert.match(blocked.stderr, /#1 has no tests-written fact/);
  testsWritten(main, 1);
  assert.equal(start("trickster:builder").status, 0);
  hook("agents-status", { hook_event_name: "SubagentStop", cwd: main, agent_type: "trickster:builder", agent_id: "b1", last_assistant_message: "DONE: built" });
  lib("ship", "status.js").save({ trust: lib("lib", "main-checkout.js").trustDir(main) }, gitIn(main, "rev-parse", "feature/x").trim(), []); // #420 Part 1: a reviewer starts on a green light check
  assert.equal(start("trickster:card-reviewer").status, 0);
  hook("agents-status", { hook_event_name: "SubagentStop", cwd: main, agent_type: "trickster:card-reviewer", agent_id: "r1", last_assistant_message: "APPROVED: spec and quality" });
  const facts = fs.readFileSync(path.join(main, ".trickster", "facts.jsonl"), "utf8");
  assert.match(facts, /"kind":"built"/);
  // #84 Part 0 (fail closed): the bare APPROVED first line approves nothing; the stop is a CHANGES verdict fact
  assert.doesNotMatch(facts, /"kind":"approved"/);
  assert.match(facts, /"kind":"verdict".*"role":"card-reviewer".*"verdict":"CHANGES"/);
  // #276: the stop report lands in the story's log, never as a step
  const item = JSON.parse(fs.readFileSync(path.join(main, ".trickster", "stories.json"), "utf8")).items.find((one) => one.id === 1);
  assert.ok(item.log.some((entry) => entry.kind === "report" && entry.text === "builder: DONE: built"), JSON.stringify(item.log));
  assert.ok(!item.steps.some((step) => /DONE: built|APPROVED/.test(step.text)), "no report became a step");
});

test("review: a builder start naming no story is refused while prGate.testsFirst is set; none set: it passes", (t) => {
  const { main } = withStories(t, ["feature"]);
  const start = (cwd) => hook("agents-status", { hook_event_name: "PreToolUse", tool_name: "Agent", cwd, tool_input: { subagent_type: "builder", prompt: "build the thing" } });
  const refused = start(main);
  assert.equal(refused.status, 2);
  assert.match(refused.stderr, /names no story/);
  const open = withStories(t, ["feature"], minimalConfig({ prGate: { testsFirst: [] } }));
  assert.equal(start(open.main).status, 0);
});

test("review: a lock file still empty (its writer between open and write) is held; an old empty one is removed", (t) => {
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
  const release = acquireCoordinator(file, { pid: 5, isAlive: () => true });
  assert.equal(JSON.parse(fs.readFileSync(file, "utf8")).pid, 5);
  release();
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

// ---------- the tiny route (#300, docs/specs/work-router.md, replacing the light path of #76; Test plan "Test files")

/** A project with one story per [kind, size] (1, 2, …) on branch feature/x, the card files in its folder */
function withSized(t, stories, config) {
  const where = project(t, config ? { config } : undefined);
  for (const [kind, size] of stories) {
    const added = story(where.main, ["add", `A ${kind} story`, "--kind", kind, "--size", size, "--branch", "feature/x"]);
    assert.equal(added.status, 0, added.stderr);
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
  assert.match(plain.stderr, /#1 has no tests-written fact/);
  assert.match(story(main, ["card", "brief", "1"]).stderr, /#1 has no tests-written fact/);
  const saved = story(main, ["card", "save", "1", writeFile(dir, "tiny.md", TINY_CARD)]);
  assert.equal(saved.status, 0, saved.stderr);
  assert.match(saved.stdout, /#1 route tiny: 5 lines/);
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
    assert.match(saved.stderr, new RegExp(`#${id} has no tests-written fact`), `#${id}: risky is never tiny`);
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
  assert.match(saved.stderr, /#1 has no tests-written fact/);
  assert.equal(story(main, ["card", "show", "1"]).status, 1, "nothing saved");
  assert.equal(testsWritten(main, 1).status, 0);
  const after = story(main, ["card", "save", "1", visual]);
  assert.equal(after.status, 0, after.stderr);
  assert.match(after.stdout, /#1 route normal\b/);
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
  const { main, card } = withStories(t, []);
  assert.equal(story(main, ["add", "A part two", "--kind", "feature", "--branch", "fix/new"]).status, 0);
  assert.equal(testsWritten(main, 1, "fix/old").status, 0);
  const saved = story(main, ["card", "save", "1", card]);
  assert.equal(saved.status, 1, "a fact of fix/old does not open the card of fix/new");
  assert.match(saved.stderr, /#1 has no tests-written fact/);
  assert.match(story(main, ["card", "brief", "1"]).stderr, /#1 has no tests-written fact/);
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
