// #339 (docs/specs/short-messages.md, Test plan "Journey short-messages-hooks"): the real guided-collab hook adds one
// line to an agent's report, never to the user's own message, with the profile's number; `messageLines: 0` and an
// unreadable config give none; the start text after a compaction holds the core. Hooks run as Claude Code runs them: one
// event on stdin, in a throwaway project (spaces and non-ASCII letters in its path), every child ends before its test.
// Choices (the spec leaves them open): the line is found by its first words "News for the user?" (the spec quotes them);
// the number is read as "at most <n> lines"; the clone's profile is chosen as `trickster work` stores it (git config
// trickster.work); the three frames are the ones of scripts/lib/not-the-user.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, project, minimalConfig, dashboardStartOff } = require("../helpers/project");

const LINE = /News for the user\?/g;
const FRAMES = {
  "a relayed session message": 'Another Claude session sent a message:\n<agent-message from="builder">DONE: the cart is built.</agent-message>',
  "a task notification": "<task-notification>\n<task-id>abc</task-id>\nThe job ended.\n</task-notification>",
  "an agent message": '<agent-message from="test-writer">DONE: 5 tests written.</agent-message>',
};
const owned = (t, work) => project(t, { config: minimalConfig({ project: { name: "x", owner: "t" }, branches: { base: "main" }, ...(work ? { work } : {}) }) });
const run = (script, p, input) => spawnSync(process.execPath, [path.join(ROOT, "scripts", "hooks", `${script}.js`)], {
  cwd: p.main, input: JSON.stringify(input), encoding: "utf8", windowsHide: true, timeout: 120000,
  env: { ...process.env, CLAUDE_PROJECT_DIR: p.main, TRICKSTER_LOAD_FACTOR: "3" },
});
const contextOf = (done) => { assert.equal(done.status, 0, done.stderr); return done.stdout ? JSON.parse(done.stdout).hookSpecificOutput?.additionalContext || "" : ""; };
const prompt = (p, text) => contextOf(run("guided-collab", p, { hook_event_name: "UserPromptSubmit", prompt: text, session_id: "s1" }));
const lineOf = (context) => context.split("\n").find((one) => /News for the user\?/.test(one)) || "";
const count = (context) => (context.match(LINE) || []).length;

test("each frame gets the line once, with the profile's number and the words for a failure, a warning and a question", { timeout: 120000 }, (t) => {
  const p = owned(t, { profiles: { normal: { messageLines: 4 } } });
  for (const [kind, text] of Object.entries(FRAMES)) {
    const context = prompt(p, text);
    assert.equal(count(context), 1, `${kind}: ${context}`);
    const line = lineOf(context);
    assert.match(line, /at most 4 lines/, kind);
    assert.match(line, /No news: reply with only "\."/, `${kind}: a dot, never a repeated line (#990)`);
    for (const word of [/failure/, /warning/, /question/]) assert.match(line, word, `${kind}: ${word}`);
  }
});

test("the default is 6 lines, and a clone on another profile gets that profile's number", { timeout: 120000 }, (t) => {
  const p = owned(t, { profiles: { light: { messageLines: 9 } } });
  assert.match(lineOf(prompt(p, FRAMES["a task notification"])), /at most 6 lines/);
  p.git("config", "--local", "trickster.work", "light");
  assert.match(lineOf(prompt(p, FRAMES["a task notification"])), /at most 9 lines/);
});

test("a report that says BLOCKED gets the same line", { timeout: 120000 }, (t) => {
  const p = owned(t);
  const context = prompt(p, '<agent-message from="builder">BLOCKED: which of the two carts do you want?</agent-message>');
  assert.equal(count(context), 1, context);
  assert.match(lineOf(context), /at most 6 lines/);
});

test("the user's own message gets none, nor one that quotes a frame in its middle", { timeout: 120000 }, (t) => {
  const p = owned(t);
  for (const text of ["what is left?", "ok", 'look at this <task-notification> in the log, why is it empty?', 'I saw <agent-message from="x"> and "Another Claude session sent a message:" in the output']) {
    assert.equal(count(prompt(p, text)), 0, text);
  }
});

test("a message of the user that asks for a feature keeps the guided line and gets no news line", { timeout: 120000 }, (t) => {
  const p = owned(t);
  const context = prompt(p, "Please add a search feature to the cart");
  assert.match(context, /GUIDED COLLABORATION/);
  assert.equal(count(context), 0);
});

test("messageLines 0 gives none, for every frame, and the others still do", { timeout: 120000 }, (t) => {
  const p = owned(t, { profiles: { normal: { messageLines: 0 }, light: { messageLines: 3 } } });
  for (const [kind, text] of Object.entries(FRAMES)) assert.equal(count(prompt(p, text)), 0, kind);
  p.git("config", "--local", "trickster.work", "light");
  assert.equal(count(prompt(p, FRAMES["a task notification"])), 1, "the other profile still adds it");
});

test("an unreadable config gives none and blocks nothing", { timeout: 120000 }, (t) => {
  const p = owned(t);
  assert.equal(count(prompt(p, FRAMES["a task notification"])), 1, "the line is there with a good config");
  fs.writeFileSync(path.join(p.main, "trickster.config.json"), "{ this is not json");
  const done = run("guided-collab", p, { hook_event_name: "UserPromptSubmit", prompt: FRAMES["a task notification"], session_id: "s1" });
  assert.equal(done.status, 0, done.stderr);
  assert.equal(count(done.stdout), 0, done.stdout);
});

test("the start text after a compaction holds the core of the form", { timeout: 120000 }, (t) => {
  const p = owned(t);
  dashboardStartOff(p.main); // the welcome hook would start a real dashboard (#259)
  const context = contextOf(run("welcome", p, { hook_event_name: "SessionStart", source: "compact" }));
  assert.match(context, /chat-messages/);
  assert.match(context, /news/i);
  assert.match(context, /table/i);
  assert.match(context, /question/i);
});

// #1314 (docs/specs/hotfix-suggestion.md, part 2): a fix request may get the hotfix question instead of the spec Q&A
test("a fix request allows the hotfix question first", { timeout: 120000 }, (t) => {
  const context = prompt(owned(t), "Please fix the cart total, it is wrong");
  assert.match(context, /GUIDED COLLABORATION/);
  assert.match(context, /hotfix/i);
});

test("a fix request says that unattended takes the full way", { timeout: 120000 }, (t) => {
  assert.match(prompt(owned(t), "Please fix the cart total, it is wrong"), /unattended[^.\n]*full way/i);
});
