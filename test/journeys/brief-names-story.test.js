// A start the hook cannot tie to a story is refused (#707, docs/specs/brief-names-story.md, Test plan 1-8 and 10-12, without the `review.reviewers` role; row 9
// and the gatedRoles unit test are in test/phase4-tests-first.test.js). Every start goes through the real agents-status
// hook script in a throwaway project (spaces and non-ASCII letters in its path).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { intake } = require("../helpers/retro-intake");
const { rounding } = require("../helpers/guardrails");

const REVIEWERS = ["card-reviewer", "security-reviewer", "ux-reviewer", "isolation-reviewer"];
const OTHERS = ["spec-reviewer", "test-writer", "builder", "codex"];
const ROLES = [...REVIEWERS, ...OTHERS];
const CARD = (id, branch = "feature/x") => `Job card on story #${id}, branch ${branch}. Read it with: trickster story card show ${id}`;
const LINE = 'start its brief with "Job card on story #<id>, branch <b>"';
const REVIEW = {}; // the project's own reviewer role (`review.reviewers`) is covered by the gatedRoles unit test only

/** a project with `n` open docs stories (#1, #2, …); no own reviewer role (see REVIEW) */
function world(t, { n = 2, config = REVIEW } = {}) {
  const p = intake(t, { story: false, config });
  for (let at = 1; at <= n; at += 1) p.ok("add", `Story ${at} é`, "--kind", "docs");
  return p;
}
const start = (p, role, prompt) => p.hook("agents-status", { hook_event_name: "PreToolUse", tool_name: "Agent", tool_input: { subagent_type: role, description: `job of ${role} é`, prompt } });
const listed = (p, role) => { const file = path.join(p.state, "agents-active.json"); return (fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : []).filter((one) => one.role === role); };
const startedOn = (p, role) => p.facts().filter((one) => one.kind === "agent-started" && one.data?.role === role).map((one) => String(one.story).replace(/^[a-z]-/, ""));
const refused = (p, role) => p.entries().filter((entry) => entry.signal === "brief-refused" && entry.subject === role);
const noStart = (p, role) => { assert.deepEqual(listed(p, role), [], `${role}: no entry`); assert.deepEqual(startedOn(p, role), [], `${role}: no agent-started fact`); };
const contextOf = (run) => { assert.notEqual(run.stdout.trim(), "", `no context line; stderr: ${run.stderr}`); return JSON.parse(run.stdout).hookSpecificOutput.additionalContext; };

test("1: every gated role with a card line on an open story starts (exit 0, agent-started on it)", (t) => {
  const p = world(t);
  for (const role of ROLES) {
    const done = start(p, role, CARD(1));
    assert.equal(done.status, 0, `${role}: ${done.stderr}`);
    assert.deepEqual(startedOn(p, role), ["1"], role);
  }
});

test("2: two story ids and no card line, or two card lines naming different ids: refused naming both, with the line to add", (t) => {
  const p = world(t);
  for (const role of ROLES) {
    const done = start(p, role, "Review #1 and #2 for me.");
    assert.equal(done.status, 2, `${role}: ${done.stderr}`);
    assert.match(done.stderr, new RegExp(`Blocked: a ${role} start names 2 stories \\(#1, #2\\)`));
    assert.ok(done.stderr.includes(LINE), done.stderr);
    noStart(p, role);
    assert.equal(refused(p, role).length, 1, `${role}: one brief-refused signal ${JSON.stringify(p.entries())}`);
    const twice = start(p, role, `${CARD(1)}\n${CARD(2, "feature/y")}`);
    assert.equal(twice.status, 2, `${role} two card lines: ${twice.stderr}`);
    assert.match(twice.stderr, /names 2 stories \(#1, #2\)/);
    noStart(p, role);
  }
});

test("3: a card line wins over other ids in the brief (a parent story, a quoted PR)", (t) => {
  const p = world(t);
  for (const role of ROLES) {
    const done = start(p, role, `${CARD(1)}\nParent story #2, see PR #9.`);
    assert.equal(done.status, 0, `${role}: ${done.stderr}`);
    assert.deepEqual(startedOn(p, role), ["1"], role);
  }
});

test("4: one story id plus a quoted PR number and no card line: refused, both ids named", (t) => {
  const p = world(t, { n: 1 });
  for (const role of ROLES) {
    const done = start(p, role, "Work on #1; the earlier try is PR #5.");
    assert.equal(done.status, 2, `${role}: ${done.stderr}`);
    assert.match(done.stderr, /names 2 stories \(#1, #5\)/);
    noStart(p, role);
  }
});

test("5: no id at all: each gated role refused with `a <role> start names no story`; a builder too with prGate.testsFirst empty", (t) => {
  const p = world(t);
  for (const role of ROLES) {
    const done = start(p, role, "Please do the thing, no story named.");
    assert.equal(done.status, 2, `${role}: ${done.stderr}`);
    assert.match(done.stderr, new RegExp(`^Blocked: a ${role} start names no story`, "m"));
    assert.ok(done.stderr.includes(LINE), done.stderr);
    noStart(p, role);
  }
  const open = world(t, { config: { ...REVIEW, prGate: { testsFirst: [] } } });
  const builder = start(open, "builder", "Build the cart, no story named.");
  assert.equal(builder.status, 2, builder.stderr);
  assert.match(builder.stderr, /^Blocked: a builder start names no story/m);
});

test("6: a Done story refuses a builder, Codex, test-writer and spec-reviewer; a card-reviewer still starts on it", (t) => {
  const p = world(t, { n: 1 });
  p.ok("resolve", "1", "done", "--no-pr", "--reason", "shipped é");
  for (const role of ["test-writer", "builder", "codex", "spec-reviewer"]) {
    const done = start(p, role, CARD(1));
    assert.equal(done.status, 2, `${role}: ${done.stderr}`);
    assert.match(done.stderr, /names #1, which is Done/);
    noStart(p, role);
  }
  const reviewer = start(p, "card-reviewer", CARD(1));
  assert.equal(reviewer.status, 0, reviewer.stderr);
  assert.deepEqual(startedOn(p, "card-reviewer"), ["1"]);
});

test("7: a main story names its sub-stories; an id not on the list is named as such", (t) => {
  const p = intake(t, { story: false, config: REVIEW });
  p.ok("main", "add", "Epic é");
  p.ok("add", "Sub é", "--kind", "docs", "--parent", "1");
  for (const role of ROLES) {
    const main = start(p, role, CARD(1));
    assert.equal(main.status, 2, `${role}: ${main.stderr}`);
    assert.match(main.stderr, /#1 is a main story; use its sub-stories: #2 Sub é/);
    const gone = start(p, role, CARD(9));
    assert.equal(gone.status, 2, `${role}: ${gone.stderr}`);
    assert.match(gone.stderr, /names #9, which is not on the story list/);
    noStart(p, role);
  }
});

test("8: a resumed reviewer keeps the story of its start: agent-resumed and a verdict on it, ids in the message ignored", (t) => {
  const p = rounding(t);
  const stopped = () => p.hook({ hook_event_name: "SubagentStop", agent_type: "trickster:card-reviewer", agent_id: "rev-1", last_assistant_message: `CHANGES: reviewed é\nsrc/a.js:1 a problem\nProcesses left: none\nverdict: CHANGES sha=${p.head()}` });
  assert.equal(p.hook({ hook_event_name: "PreToolUse", tool_name: "Agent", tool_input: { subagent_type: "trickster:card-reviewer", prompt: CARD(1) } }).status, 0);
  assert.equal(stopped().status, 0);
  const resumed = p.hook({ hook_event_name: "PostToolUse", tool_name: "Read", agent_id: "rev-1", agent_type: "trickster:card-reviewer", tool_input: { file_path: "see #7 and #8" } });
  assert.equal(resumed.status, 0, resumed.stderr);
  assert.equal(p.factsOf("agent-resumed", 1).length, 1);
  assert.equal(stopped().status, 0);
  assert.equal(p.verdicts().length, 2, "both stops put their verdict on #1");
});

test("10: a test-writer with a card line plus a parent id still has its fact line recorded at its stop", (t) => {
  const p = intake(t, { story: false });
  p.ok("add", "Cart é", "--kind", "feature");
  p.ok("add", "Parent é", "--kind", "docs");
  require("../helpers/spec-ready").readySpec(p, 1); // #857: a test-writer starts on a ready spec
  assert.equal(start(p, "test-writer", `${CARD(1)}\nParent story #2.`).status, 0);
  const stop = p.hook("agents-status", { hook_event_name: "SubagentStop", agent_type: "trickster:test-writer", agent_id: "tw-1", last_assistant_message: "DONE: 3 tests failing.\nProcesses left: none\nfact: tests-written branch=feature/x commit=abc1234 failing=3" });
  assert.equal(stop.status, 0, stop.stderr);
  const written = p.facts().filter((one) => one.kind === "tests-written");
  assert.deepEqual(written.map((one) => [String(one.story).replace(/^[a-z]-/, ""), one.via]), [["1", "hook"]]);
});

test("11a: a list that does not parse stays in place; the start passes with the unreadable context line", (t) => {
  const p = world(t);
  const list = path.join(p.state, "stories.json");
  fs.writeFileSync(list, "{not json é");
  const aside = start(p, "test-writer", CARD(1));
  assert.equal(aside.status, 0, aside.stderr);
  assert.match(contextOf(aside), /trickster: the story list could not be read \(.+\): this agent's facts will not be recorded; run trickster doctor/);
  assert.equal(fs.readFileSync(list, "utf8"), "{not json \u00e9", "the unreadable state stays byte for byte");
  assert.ok(!fs.readdirSync(p.state).some((name) => name.startsWith("stories.json.corrupt-")), "no aside is created");
});

test("11b: a list that cannot be read (its path is a folder): the start passes, a hook-failed fact, the context line with the error", (t) => {
  const folder = world(t);
  fs.rmSync(path.join(folder.state, "stories.json"));
  fs.mkdirSync(path.join(folder.state, "stories.json"));
  const unread = start(folder, "builder", CARD(1));
  assert.equal(unread.status, 0, unread.stderr);
  assert.match(contextOf(unread), /trickster: the story list could not be read \(.+\): this agent's facts will not be recorded; run trickster doctor/);
  assert.ok(folder.facts().some((one) => one.kind === "hook-failed"), "a hook-failed fact");
});

test("12: a list with no story and no facts: the other gated roles and a builder with testsFirst [] pass; a builder with testsFirst set is still refused", (t) => {
  const p = intake(t, { story: false, config: { prGate: { testsFirst: [] } } });
  for (const role of ROLES) {
    for (const prompt of ["no story named", "compare #1 with #2"]) {
      const done = start(p, role, prompt);
      assert.equal(done.status, 0, `${role}: ${done.stderr}`);
      assert.equal(done.stdout.trim(), "", `${role}: no context line`);
      assert.doesNotMatch(done.stderr, /Blocked/);
    }
  }
  const safe = intake(t, { story: false, config: { prGate: { testsFirst: ["feature"] } } });
  for (const role of ROLES.filter((one) => !["builder", "codex"].includes(one))) { // codex is refused like a builder today (BUILDS): not pinned here
    const done = start(safe, role, "no story named");
    assert.equal(done.status, 0, `${role}: ${done.stderr}`);
    assert.equal(done.stdout.trim(), "", `${role}: no context line`);
  }
  const builder = start(safe, "builder", "Build the cart, no story named.");
  assert.equal(builder.status, 2, builder.stderr);
  assert.match(builder.stderr, /^Blocked: a builder start names no story/m);
});
