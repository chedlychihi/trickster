// Split of phase4-tests-first.test.js (#634, 260-line limit): phase4-orchestration.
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
  for (const kind of kinds) assert.equal(story(where.main, ["add", `A ${kind} story`, "--kind", kind]).status, 0);
  return { ...where, card: writeFile(where.dir, "card.md", CARD) };
}
const testsWritten = (cwd, id, branch = "feature/x") => story(cwd, ["fact", String(id), "tests-written", "--force", "test setup: no tool wrote it", "--by", "test-writer", "--data", JSON.stringify({ branch, commit: "abc1234", failing: 3 })]);


// ---------- the orchestration check, batch lines, the coordinator

test("orchestration check: merged not moved, ready to ship, work not started, agent silent, stalled; ships first", () => {
  const { leftOut } = lib("story", "orchestrate.js");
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
});

test("batch line: the goal, the count and the line's next open story; nothing without a line", () => {
  const { batchLine } = lib("story", "orchestrate.js");
  const items = [{ id: 1, order: 1, title: "done one", stage: "done", resolution: { kind: "done" }, doneAt: "2026-11-24T10:00:00.000Z" }, { id: 2, order: 2, title: "the cart page with a long title past thirty", stage: "building" }];
  const line = { order: 2.5, goal: "Ship the cart", at: "2026-11-24T00:00:00.000Z" };
  assert.equal(batchLine({ items, line }), "◆ Ship the cart · 1 of 2 · next: #2 the cart page with a long title");
  assert.equal(batchLine({ items, line: { ...line, order: 1.5 } }), "◆ Ship the cart · 1 of 1");
  assert.equal(batchLine({ items }), "");
});

test("line: set with a goal, shown, removed; an unknown story refused; the old batch command says the new one", (t) => {
  const { main } = withStories(t, ["docs", "fix"]);
  assert.equal(story(main, ["line", "after", "9"]).status, 1);
  const set = story(main, ["line", "after", "2", "--goal", "Docs and the fix"]);
  assert.equal(set.status, 0, set.stderr);
  assert.match(story(main, ["line"]).stdout, /Docs and the fix/);
  const old = story(main, ["batch", "clear"]);
  assert.equal(old.status, 1);
  assert.match(old.stderr, /trickster story line/);
  assert.equal(story(main, ["line", "none"]).status, 0);
  assert.doesNotMatch(story(main, ["line"]).stdout, /Docs and the fix/);
});

test("orchestration check CLI: runs without GitHub, says gh was not read, and passes when nothing ships", (t) => {
  const { main } = withStories(t, ["docs"]);
  const fake = writeFile(path.dirname(main), "gh-down.js", "process.stderr.write('gh down'); process.exit(1);\n");
  const done = story(main, ["orchestrate"], { TRICKSTER_GH: fake });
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
  assert.match(promptContext(`# Your mission\n${"Implement the module so it works. ".repeat(12)}`), /Never code from the brief/);
  assert.equal(promptContext("review the cart feature"), null);
  assert.equal(promptContext("This is read-only: build a feature list"), null);
  assert.match(promptContext("sync"), /skill sync/);
  assert.match(promptContext("  tour "), /tour/);
  assert.equal(promptContext("what time is it"), null);
  for (const prompt of ["sync", "tour", "build a feature"]) assert.doesNotMatch(promptContext(prompt), GNG_WORDS);
});

test("guided-collab: an idea or a wish gets the play-back line, before the build request (#1104)", () => {
  const { promptContext } = lib("hooks", "guided-collab.js");
  const idea = /play it back as a table/;
  const long = "the board should show what is stuck and why ".repeat(15);
  for (const prompt of ["new idea : show the age of a card", "idea: a dark mode", "I have an idea", "what if we add dark mode?", "I wish the board loaded faster", "it would be nice to add a feature for tags", "we should show the age", "ok.\nwhat if we drop it", long])
    assert.match(promptContext(prompt), idea, prompt);
  assert.doesNotMatch(promptContext("idea: add a new feature"), /spec Q&A/, "the idea line replaces the build line");
  for (const prompt of ["fix this", "build it", "file it", "continue", "we should be good, merge it", "build a feature", `fix this: ${long}`, `review this ${long}`])
    assert.doesNotMatch(promptContext(prompt) || "", idea, prompt);
  const both = promptContext("what if we add tags? good night");
  assert.match(both, idea);
  assert.match(both, /user is leaving/);
});

test("guided-collab: a wish said as \"X should …\" is an idea too, and its line asks the first questions at once (#1435)", () => {
  const { promptContext } = lib("hooks", "guided-collab.js");
  const idea = /play it back/;
  for (const prompt of ["The helper should review sometimes not only build", "the track section should move better, it is a bit sloppy", "ok, but later we agree. The tool should search for good colours", "one more idea, tags on cards", "also i have an unclear idea about tags"])
    assert.match(promptContext(prompt) || "", idea, prompt);
  for (const prompt of ["it should work now", "that should do", "the tests should be green", "what should we do next", "which one should come first?", "why should the board wait", "fix this, the button should open the panel", "the board should load faster, right?", "i have no idea why it fails", "show me one more time the idea list"])
    assert.doesNotMatch(promptContext(prompt) || "", idea, prompt);
  assert.match(promptContext("can you fix it? the modal should close on escape.") || "", /feature-build/, "an order keeps its own line");
  const long = `Please add an export feature. ${"It writes one file per day. ".repeat(30)}`;
  assert.match(promptContext(long) || "", /feature-build/, "a long order still gets the spec-first line");
  const line = promptContext("what if we add tags?");
  assert.match(line, /an order for a feature or fix goes through skill feature-build, spec first; a bug, an answer or a plain question: ignore this line/, "a wrong match does no harm");
  assert.match(line, /first questions.*same question-tool call/, "the questions come with the play-back");
  assert.match(line, /never only a yes or no/);
  const filler = "It writes one file per day. ".repeat(30);
  for (const prompt of ["Please add an export feature. We should keep the old format too.", `Your mission: add the export. ${filler}We should reuse the table.`, `Please update the export page so it lists every file. ${filler}`])
    assert.match(promptContext(prompt) || "", /skill feature-build/, prompt);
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


// #1179 (docs/specs/understands-the-wish.md, journeys understand-hint and understand-start): the hooks run as children
const NOT_UNDERSTOOD = 'Not understood? Only if it is about your last message: say it another way with one example of the result; two readings: show both, ask which. Start nothing new before the answer. Log it: trickster story retro log <id> --signal correction --subject understanding --cause "<what was misread>" --evidence "<their words>"';
const LOOSE_WISH = "A loose wish: name the concept; if two readings give different results, show both and ask which; give one example of the result. One clear reading or a default settles it: go on, don't ask. Not understood, in any language: say it another way and log it.";
const hookContext = (name, input) => {
  const ran = hook(name, input);
  assert.equal(ran.status, 0, ran.stderr);
  return ran.stdout.trim() ? JSON.parse(ran.stdout).hookSpecificOutput?.additionalContext || "" : "";
};
const times = (text, part) => text.split(part).length - 1;

test("understand-hint: a user who says he was not understood gets the hint once, instead of the correction line", { timeout: 120000 }, (t) => {
  const { main } = project(t);
  const said = (prompt) => hookContext("guided-collab", { hook_event_name: "UserPromptSubmit", cwd: main, prompt });
  const phrases = ["wdym", "what do you mean", "what does that mean", "not what i mean", "not what i meant", "not what i wanted", "did you understand",
    "you misunderstood", "i don’t understand", "i didn’t understand", "i don’t get it", "wym"].map((phrase) => phrase.toUpperCase());
  for (const prompt of [...phrases, "i dont understand", "i didnt understand", "i dont get it"]) assert.equal(times(said(prompt), NOT_UNDERSTOOD), 1, prompt);
  const both = said("no, that's not what i meant");
  assert.equal(times(both, NOT_UNDERSTOOD), 1, both);
  assert.equal(times(both, "story retro log"), 1, "one log request, not the correction line too");
  for (const prompt of ["i don't understand why it fails", "i didn’t understand how it works", "what does this function mean", "<task-notification>\nwdym\n</task-notification>"])
    assert.doesNotMatch(said(prompt), /Not understood\?/, prompt);
});

test("understand-start: a clone without an owner playbook gets the loose-wish sentence at session start", { timeout: 120000 }, (t) => {
  const { main } = project(t);
  assert.ok(!fs.existsSync(path.join(main, "docs", "rules", "owner-playbook.md")));
  const context = hookContext("welcome", { hook_event_name: "SessionStart", cwd: main, source: "startup" });
  assert.ok(context.includes(LOOSE_WISH), context);
});
