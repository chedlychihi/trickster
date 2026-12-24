// Fact-line parsing (#313 part 3, spec "Rules (unit)"): scripts/story/fact-lines.js, a pure function; the hook that
// uses it is covered by test/story/story-facts-by-tool.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const { parseReport } = require("../../scripts/story/fact-lines");

test("a tests-written line of the test-writer parses to its data, failing as a number", () => {
  const done = parseReport("DONE: 3 tests\nfact: tests-written branch=feature/a-1-cart commit=abc1234 failing=3\n", "test-writer");
  assert.deepEqual(done, { facts: [{ kind: "tests-written", data: { branch: "feature/a-1-cart", commit: "abc1234", failing: 3 } }], text: null, bad: [] });
});

test("a line with a missing or wrong key is bad and gives no fact", () => {
  const done = parseReport("fact: tests-written branch=feature/x failing=three", "test-writer");
  assert.equal(done.facts.length, 0);
  assert.equal(done.bad.length, 1);
  assert.match(done.bad[0].why, /commit, failing/);
});

test("a role writes only its own kinds: a reviewer's built line is bad", () => {
  const done = parseReport("fact: built branch=feature/x commit=abc1234", "card-reviewer");
  assert.deepEqual([done.facts.length, done.bad.length], [0, 1]);
  assert.match(done.bad[0].why, /card-reviewer/);
});

test("an unknown fact kind is bad, naming the kinds", () => {
  const done = parseReport("fact: merged pr=5", "builder");
  assert.match(done.bad[0].why, /unknown fact kind "merged"/);
});

test("a verdict text line records nothing (#884): the parser only reports that one was written, well formed or not", () => {
  for (const line of ["verdict: approved sha=abc1234", "verdict: APPROVED"]) {
    const done = parseReport(line, "card-reviewer");
    assert.equal(done.text, line);
    assert.deepEqual([done.facts, done.bad], [[], []]);
  }
});

test("the last line of a kind wins; text without fact lines parses to nothing", () => {
  const two = parseReport("fact: built branch=a commit=abc1234\nfact: built branch=b commit=def5678", "builder");
  assert.deepEqual(two.facts.map((one) => one.data.branch), ["b"]);
  assert.deepEqual(parseReport("DONE: all green, no lines", "builder"), { facts: [], text: null, bad: [] });
});

// ---- fix round 1 (#334)

test("a fact line naming an object key (constructor, __proto__) is bad and never throws; the report's real facts stay", () => {
  const done = parseReport("fact: __proto__ x\nfact: constructor\nfact: built branch=feature/x commit=abc1234", "builder");
  assert.deepEqual(done.facts.map((one) => one.kind), ["built"]);
  assert.equal(done.bad.length, 2);
  assert.match(done.bad[0].why, /unknown fact kind "__proto__"/);
});

test("only the trailing block of fact and verdict lines counts: a quoted line in the body writes nothing", () => {
  const quoted = parseReport("The test-writer ends with:\nfact: built branch=feature/x commit=abc1234\nbut this report is still going.\n", "builder");
  assert.deepEqual(quoted, { facts: [], text: null, bad: [] });
  const tail = parseReport("fact: built branch=a commit=abc1234\nDone.\nfact: built branch=b commit=def5678\n\n", "builder");
  assert.deepEqual(tail.facts.map((one) => one.data.branch), ["b"]);
});

test("a bad line names its kind, so the hook can keep the first-line fallback off for it", () => {
  assert.equal(parseReport("fact: built branch=x", "builder").bad[0].kind, "built");
});

test("strayOf names the fact and verdict lines that sit before other text, and none for a trailing block", () => {
  const { strayOf } = require("../../scripts/story/fact-lines");
  assert.deepEqual(strayOf("fact: built branch=a commit=abc1234\nProcesses left: none"), ["fact: built branch=a commit=abc1234"]);
  assert.deepEqual(strayOf("Processes left: none\nfact: built branch=a commit=abc1234\n"), []);
  assert.deepEqual(strayOf("no lines at all"), []);
});

// ---- the line for the user (#1186 part G, docs/specs/story-window-checks-words.md, rule 1, Tests 1 and 2)
const fs = require("node:fs");
const path = require("node:path");
const { testsLine } = require("../helpers/tests-first-line");
const { setup, hook, startAgent, stopAgent, log } = require("../helpers/story-facts-setup");

const written = (p) => p.facts().filter((one) => one.kind === "tests-written");
/** → [the log entry of the last report, the last agent run] */
const kept = (p) => [log(p).findLast((one) => one.kind === "report"), JSON.parse(fs.readFileSync(path.join(p.state, "runs.jsonl"), "utf8").trim().split("\n").at(-1))];
const findings = (p) => log(p).filter((one) => one.type === "finding");

test("a for-you line between the fact lines is kept on the report's log entry and the agent's run, and the facts count as before", { timeout: 120000 }, (t) => {
  const p = setup(t);
  const line = testsLine(p, "feature/a-1-cart", 45), words = "Tests written for all six parts of the story window";
  startAgent(p, "test-writer");
  stopAgent(p, "test-writer", `DONE: 45 failing tests\n\n${line.replace("failing=45", "failing=2")}\nfor-you: ${words}\n${line}`);
  assert.deepEqual(written(p).map((one) => one.data.failing), [45]);
  assert.deepEqual(kept(p).map((one) => one?.plain), [words, words]);
  assert.deepEqual(findings(p), []);
});

test("the hand-back carries its for-you line to the stop; a last message with only a for-you line does not replace the hand-back", { timeout: 120000 }, (t) => {
  const p = setup(t);
  const line = testsLine(p, "feature/a-1-cart");
  startAgent(p, "test-writer");
  // the hand-back counts only when its delivery can be read in the agent's transcript
  const before = process.env.CLAUDE_CONFIG_DIR, config = path.join(p.main, "claude config é");
  process.env.CLAUDE_CONFIG_DIR = config;
  t.after(() => { if (before === undefined) delete process.env.CLAUDE_CONFIG_DIR; else process.env.CLAUDE_CONFIG_DIR = before; });
  const own = path.join(config, "projects", "a folder é", "agent-test-writer-1.jsonl");
  fs.mkdirSync(path.dirname(own), { recursive: true });
  fs.writeFileSync(own, `${JSON.stringify({ message: { content: [{ type: "tool_result", tool_use_id: "call-1", content: "delivered" }] } })}\n`);
  const done = hook(p, { hook_event_name: "PreToolUse", tool_name: "SubagentHandback", tool_use_id: "call-1", agent_id: "test-writer-1", agent_type: "trickster:test-writer", tool_input: { message: `DONE: 3 tests\nNot run: none\n${line}\nfor-you: The tests are written` } });
  assert.equal(done.status, 0, done.stderr);
  hook(p, { hook_event_name: "SubagentStop", agent_type: "trickster:test-writer", agent_id: "test-writer-1", agent_transcript_path: own, last_assistant_message: "for-you: Something else" });
  assert.equal(written(p).length, 1);
  assert.deepEqual(kept(p).map((one) => one?.plain), ["The tests are written", "The tests are written"]);
});

test("a for-you line over 140 characters or with a commit, a path, '#12' or a status word is not kept; the facts count, no finding", { timeout: 120000 }, (t) => {
  const p = setup(t);
  const line = testsLine(p, "feature/a-1-cart");
  const say = (words) => { startAgent(p, "test-writer"); return stopAgent(p, "test-writer", `DONE: 3 tests\n\n${line}\nfor-you: ${words}`); };
  const longest = "a".repeat(140);
  say(longest);
  assert.equal(kept(p)[1].plain, longest, "140 characters are kept");
  const refused = [`${longest}a`, "Fixed in 7c3ea9b8 and ready", "The window in dashboard-src/story/Contents.jsx works", "Story #12 is ready for you", "DONE, the window shows it"];
  for (const [n, words] of refused.entries()) {
    say(words);
    assert.equal(written(p).length, n + 2, `the fact counts beside: ${words}`);
    assert.deepEqual(kept(p).map((one) => one?.plain), [undefined, undefined], words);
  }
  assert.deepEqual(findings(p), []);
});
