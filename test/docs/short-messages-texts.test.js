// #339 (docs/specs/short-messages.md, Test plan "Journey short-messages-texts"): the rule `chat-messages` prints and holds
// values 1 to 5 with two examples in 25 lines; workflow.md holds the core under its size; notice.md, SKILL.md and
// session-end name the rule and keep no limit of their own (the start view's 12 lines stay). Read-only tests of this
// checkout's files; the only child is `trickster rule`, which ends before its test does. Each assertion is a stable word or
// number, never a sentence.
// Choices (the spec leaves them open): the core in workflow.md names `chat-messages`, news, table and question; "two
// examples" is the word "example" at least twice; the exceptions are named by explain, warning, failure and Away.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT } = require("../helpers/project");

const read = (...parts) => fs.readFileSync(path.join(ROOT, ...parts), "utf8").replace(/\r\n/g, "\n");
const flat = (text) => text.replace(/\s+/g, " ");
const RULE = ["rules", "chat-messages.md"];

test("rule chat-messages exists, prints through trickster rule and stays within 25 lines", { timeout: 120000 }, () => {
  assert.ok(fs.existsSync(path.join(ROOT, ...RULE)), "rules/chat-messages.md exists");
  const run = spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "rule", "rule:chat-messages"], { cwd: ROOT, encoding: "utf8", windowsHide: true, timeout: 120000 });
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.match(run.stdout, /news/i);
  const size = read(...RULE).trimEnd().split("\n").length;
  assert.ok(size <= 25, `${size} lines`);
});

test("rule chat-messages holds values 1 to 5: news, form, question last, words, and the limits' own exceptions", { timeout: 120000 }, () => {
  const text = flat(read(...RULE));
  assert.match(text, /news/i, "1: what is news");
  assert.match(text, /12 words/, "1: one short line where the app wants a closing line");
  assert.match(text, /No news: only "\."/, "1: no news is a dot, never a repeated line (#990)");
  assert.match(text, /table/i, "2: a table for several things");
  assert.match(text, /Story \| What changed \| Needs you/, "2: the table's head");
  assert.match(text, /\b6 rows\b/, "2: at most 6 rows");
  assert.match(text, /and n more/, "2: the rest as a count");
  assert.match(text, /messageLines/, "2: the limit is the profile's number");
  assert.match(text, /question/i, "3: the question");
  assert.match(text, /\blast\b/i, "3: stands last");
  assert.match(text, /Ask it again, in full, only when/, "3: a changed question is asked again (#1398)");
  assert.match(text, /cannot be undone, a changed number counts/, "3: a yes to 3 is never taken for 7 (#1398)");
  assert.match(text, /commit/i, "4: no commit numbers");
  assert.match(text, /file names/i, "4: no file names");
  assert.match(text, /login form \(#12\)/, "4: a story as title (#id)");
});

test("rule chat-messages names the exceptions: explain, a warning, a yes before the irreversible, a failure, Away's report, the hand-off", { timeout: 120000 }, () => {
  const text = flat(read(...RULE));
  for (const word of [/explain/i, /warning/i, /cannot be undone|irreversible/i, /failure|failed/i, /\bAway\b/, /hand-off/i]) assert.match(text, word, String(word));
});

test("rule chat-messages carries two examples", { timeout: 120000 }, () => {
  const examples = read(...RULE).match(/\bexample\b/gi) || [];
  assert.ok(examples.length >= 2, `${examples.length} example marks`);
});

test("workflow.md holds the core (the rule's name, news, table, question) and stays under 1,100 bytes", { timeout: 120000 }, () => {
  const text = read("rules", "workflow.md");
  assert.match(text, /chat-messages/);
  assert.match(text, /news/i);
  assert.match(text, /table/i);
  assert.match(text, /question/i);
  assert.ok(Buffer.byteLength(text) < 1100, `${Buffer.byteLength(text)} bytes`);
});

test("notice.md step 5 names the rule and no longer holds its own 5 lines or its bold-state shape", { timeout: 120000 }, () => {
  const text = read("skills", "orchestrate", "notice.md");
  const step = text.slice(text.indexOf("\n5. "), text.indexOf("\n   A blocker in a report"));
  assert.ok(step.length > 10, "step 5 is still there");
  assert.match(step, /chat-messages/);
  assert.doesNotMatch(step, /at most 5 lines/);
  assert.doesNotMatch(step, /Merged, Needs you, Running, Red, Approved/);
});

test("SKILL.md names the rule, drops its 5 lines and keeps the start view's 12 lines", { timeout: 120000 }, () => {
  const text = flat(read("skills", "orchestrate", "SKILL.md"));
  assert.match(text, /chat-messages/);
  assert.doesNotMatch(text, /at most 5 lines/);
  assert.match(text, /at most 12 lines/, "the start view keeps its own limit");
});

test("session-end names the rule and holds no limit of its own", { timeout: 120000 }, () => {
  const text = read("skills", "session-end", "SKILL.md");
  assert.match(text, /chat-messages/);
  assert.doesNotMatch(text, /at most \d+ lines/);
});

// #1179 (docs/specs/understands-the-wish.md, journey understand-texts): the 25 lines and 1,100 bytes are checked above
test("understand-texts: rule chat-messages names a loose concept, shows two readings, never shortens a rewording and holds the log command", { timeout: 120000 }, () => {
  const text = read(...RULE);
  assert.match(flat(text), /once per concept/i, "1: the proper name, once per concept");
  assert.match(flat(text), /two readings/i, "2: two readings");
  assert.match(flat(text), /different results/i, "2: only when the results differ");
  assert.match(text.split("\n").find((line) => line.startsWith("5. ")) || "", /not understood/i, "7: the rewording is never shortened");
  assert.match(flat(text), /trickster story retro log <id> --signal correction --subject understanding/, "4: the log command");
});

test("understand-texts: an idea's play-back shows the finished result and asks in one question-tool call", { timeout: 120000 }, () => {
  const text = flat(read("skills", "orchestrate", "idea.md"));
  assert.match(text, /When it is finished/, "3: the example row");
  assert.match(text, /(one|same) question-tool call/i, "6: the readings and spec now or save together");
  assert.match(text, /first questions.*same question-tool call/i, "#1435: the first questions come with the play-back");
  assert.match(text, /never only a yes or no/i);
});
