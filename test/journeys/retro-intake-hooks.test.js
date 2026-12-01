// Retro intake (#395, docs/specs/retro-intake.md, tests plan 7, 8, 10, 13, 18 for failed commands): a forced fact, the
// agents-status hook, the guided-collab reminder and the known-errors hook leave (or write) what the spec says. Hooks
// run as Claude Code runs them: one event on stdin, in a throwaway project (spaces and non-ASCII letters in its path).
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { intake } = require("../helpers/retro-intake");

const ENTRY = (p, signal) => p.entries().filter((entry) => entry.signal === signal);
const AGENT = (role, extra = {}) => ({ hook_event_name: "PreToolUse", tool_name: "Agent", tool_input: { subagent_type: role, prompt: "Job card on story #1, branch feature/a-1-cart. Read it with: trickster story card show 1" }, ...extra });
const STOP = (role, report) => ({ hook_event_name: "SubagentStop", agent_type: `trickster:${role}`, agent_id: `${role}-1`, last_assistant_message: report });

// ---- 7: forced facts

test("fact --force and set --force leave forced-fact with the reason and the field; story undo leaves none", (t) => {
  const p = intake(t);
  p.ok("fact", "1", "approved", "--data", "{}", "--force", "the hook was down é");
  const byFact = ENTRY(p, "forced-fact");
  assert.equal(byFact.length, 1, JSON.stringify(p.entries()));
  assert.equal(byFact[0].story, 1);
  assert.match(byFact[0].evidence, /the hook was down é/);
  p.ok("set", "1", "--pr", "7", "--force", "owner repair ü");
  const bySet = ENTRY(p, "forced-fact").find((entry) => /owner repair ü/.test(entry.evidence));
  assert.ok(bySet, JSON.stringify(p.entries()));
  assert.match(bySet.subject, /\bpr\b/);
  const before = ENTRY(p, "forced-fact").length;
  p.ok("set", "1", "--done-when", "it works");
  p.ok("set", "1", "--stage", "building", "--branch", "feature/x");
  p.ok("undo", "1");
  assert.equal(ENTRY(p, "forced-fact").length, before, "the undo's forced fact is no problem");
});

// ---- 8: agents-status

test("a bad fact line leaves fact-line: the fact kind, the line", (t) => {
  const p = intake(t);
  assert.equal(p.hook("agents-status", AGENT("test-writer")).status, 0);
  const line = "fact: tests-written branch=feature/a-1-cart failing=three";
  assert.equal(p.hook("agents-status", STOP("test-writer", `DONE: 3 tests.\n${line}`)).status, 0);
  const found = ENTRY(p, "fact-line");
  assert.equal(found.length, 1, JSON.stringify(p.entries()));
  const [entry] = found;
  assert.deepEqual([entry.story, entry.subject], [1, "tests-written"]);
  assert.ok(entry.evidence.includes(line), entry.evidence);
});

test("a builder start the gate refuses leaves brief-refused naming the role and the refusal", (t) => {
  const p = intake(t, { config: { prGate: { testsFirst: ["feature"] } } });
  const refused = p.hook("agents-status", { ...AGENT("builder"), tool_input: { subagent_type: "builder", prompt: "Build the cart, no story named" } });
  assert.equal(refused.status, 2, refused.stderr);
  const found = ENTRY(p, "brief-refused");
  assert.equal(found.length, 1, JSON.stringify(p.entries()));
  const [entry] = found;
  assert.equal(entry.subject, "builder");
  assert.match(entry.evidence, /names no story/);
});

test("a card-reviewer's CHANGES once leaves nothing, twice review-round, three times round-cap", (t) => {
  const p = intake(t);
  const rounds = (n) => {
    assert.equal(p.hook("agents-status", AGENT("card-reviewer")).status, 0);
    assert.equal(p.hook("agents-status", STOP("card-reviewer", `Findings.\nverdict: CHANGES sha=abc123${n}`)).status, 0);
  };
  rounds(1);
  assert.deepEqual(p.entries().filter((entry) => ["review-round", "round-cap"].includes(entry.signal)), [], "the first CHANGES is no problem");
  rounds(2);
  const second = ENTRY(p, "review-round");
  assert.deepEqual(second.map((entry) => [entry.story, entry.subject]), [[1, "card-reviewer"]]);
  assert.deepEqual(ENTRY(p, "round-cap"), []);
  rounds(3);
  assert.deepEqual(ENTRY(p, "round-cap").map((entry) => [entry.story, entry.subject]), [[1, "card-reviewer"]]);
});

// ---- 10: guided-collab

const reminder = (p, prompt) => {
  const run = p.hook("guided-collab", { hook_event_name: "UserPromptSubmit", prompt, session_id: "s1" });
  assert.equal(run.status, 0, run.stderr);
  return run.stdout ? JSON.parse(run.stdout).hookSpecificOutput?.additionalContext || "" : "";
};

test("each correction word or phrase adds the Owner correction reminder, whole words and any case", (t) => {
  const p = intake(t);
  const prompts = ["no, use the other file", "Nope, that file", "wrong file again", "stop that", "that's wrong", "That is wrong, redo it", "this is NOT WHAT I ASKED",
    "I said only your files", "I told you twice", "you should have run the tests", "why did you delete it", "don't do that again", "you forgot the tests", "that's not right"];
  for (const prompt of prompts) assert.match(reminder(p, prompt), /Owner correction\? Log it now: trickster story retro log <id> --signal correction/, prompt);
});

test("a question, a plain request and the words now or know add no reminder", (t) => {
  const p = intake(t);
  for (const prompt of ["What does the retro do?", "Please add a cart feature", "now it works", "I know the answer", "nothing to add", "notes for later", "stopping at noon is fine"]) {
    assert.doesNotMatch(reminder(p, prompt), /Owner correction/, prompt);
  }
});

// ---- 13 and 18: known-errors

const FAILED = (command, error) => ({ hook_event_name: "PostToolUseFailure", session_id: "s1", tool_name: "Bash", tool_input: { command }, error });

test("a failed command matching an entry leaves failed-command with the entry's id, 120 characters of the command and the matched line; its own output is unchanged", (t) => {
  const p = intake(t);
  const command = `npm run ${"abcdefghij".repeat(30)}`;
  const env = { TRICKSTER_KNOWN_ERRORS_STATE: path.join(p.dir, "seen.json") };
  const run = p.hook("known-errors", FAILED(command, "Error: Cannot find module 'left-pad'"), env);
  assert.equal(run.status, 0, run.stderr);
  assert.match(JSON.parse(run.stdout).hookSpecificOutput.additionalContext, /^Known error: /);
  const found = ENTRY(p, "failed-command");
  assert.equal(found.length, 1, JSON.stringify(p.entries()));
  const [entry] = found;
  assert.equal(entry.subject, "missing-module");
  assert.ok(entry.evidence.includes(command.slice(0, 120)) && !entry.evidence.includes(command.slice(0, 121)), entry.evidence);
  assert.match(entry.evidence, /Cannot find module 'left-pad'/);
});

test("a failure no known-errors entry matches leaves no entry and no output", (t) => {
  const p = intake(t);
  const run = p.hook("known-errors", FAILED("grep nothing", "kaboom 42: nobody has seen this"), { TRICKSTER_KNOWN_ERRORS_STATE: path.join(p.dir, "seen.json") });
  assert.equal(run.status, 0);
  assert.equal(run.stdout, "");
  assert.deepEqual(p.entries(), []);
});
