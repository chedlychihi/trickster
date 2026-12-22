// #988 (docs/specs/chat-titles.md, Test plan "Journey chat-titles"): at the end of a turn the Stop hook prints one titles
// line under a reply that names a story or a story's PR without its title; code, links and "(title)" forms are left out;
// the knob off, an unreadable list or config and an agent's turn print nothing.
// Choices (the spec leaves them open): the reply is the Stop input's `last_assistant_message`; the knob is a profile knob
// (work.profiles.<name>.chatTitles, "on" or "off") like messageLines.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { titlesProject, reply, LONG } = require("../helpers/chat-titles");
const { shortOf } = require("../../scripts/story/short");

test("a reply that names a story and a PR bare gets one titles line, and nothing else is asked of the turn", { timeout: 120000 }, (t) => {
  const p = titlesProject(t);
  assert.deepEqual(reply(p, "#1 is built and PR 34 is merged."), { systemMessage: "#1 login form · PR 34 start page" });
});

test("each number appears once, and `PR #34` is a PR", { timeout: 120000 }, (t) => {
  const p = titlesProject(t);
  assert.deepEqual(reply(p, "#1 is built, #1 is live. PR #34 is open; PR 34 waits."), { systemMessage: "#1 login form · PR 34 start page" });
});

test("a story without a short title is shown by its cut title", { timeout: 120000 }, (t) => {
  const p = titlesProject(t);
  assert.deepEqual(reply(p, "Next is #3."), { systemMessage: `#3 ${shortOf({ title: LONG })}` });
});

test("a mention that already carries its title is left out", { timeout: 120000 }, (t) => {
  const p = titlesProject(t);
  assert.deepEqual(reply(p, "#1 (login form) and PR 34 (start page) are done."), {});
  assert.deepEqual(reply(p, "PR #34 (start page) is in; #1 (login form) too; #2 is next."), { systemMessage: "#2 start page" });
});

test("numbers in code blocks, inline code, links and URLs are left out", { timeout: 120000 }, (t) => {
  const p = titlesProject(t);
  const skipped = ["Run `story show #1` or:", "```", "trickster merge PR 34 # closes #1", "```", "See [PR 34 notes](https://example.com/x) and https://example.com/page#1 or www.example.com/#1."].join("\n");
  assert.deepEqual(reply(p, skipped), {});
  assert.deepEqual(reply(p, `${skipped}\n#3 is next.`), { systemMessage: `#3 ${shortOf({ title: LONG })}` });
});

test("a number that is no story and a PR that no story records print nothing", { timeout: 120000 }, (t) => {
  const p = titlesProject(t);
  assert.deepEqual(reply(p, "Issue #99, PR 1 and PR #77 are elsewhere; 2 of 3 done."), {});
  assert.deepEqual(reply(p, "PR 1 and #2."), { systemMessage: "#2 start page" });
});

test("an agent's turn is not checked", { timeout: 120000 }, (t) => {
  const p = titlesProject(t);
  assert.deepEqual(reply(p, "#1 is built.", { agent_id: "a1", agent_type: "trickster:builder" }), {});
});

test("each clone reads its own story list, from a worktree too", { timeout: 120000 }, (t) => {
  const p = titlesProject(t);
  const other = titlesProject(t, { stories: [{ title: "Search the cart", short: "cart search" }] });
  assert.deepEqual(reply(p, "#1 is built.", {}, { dir: p.wt }), { systemMessage: "#1 login form" });
  assert.deepEqual(reply(other, "#1 is built."), { systemMessage: "#1 cart search" });
});

test("the knob off prints nothing; a clone on a profile with it on gets the line", { timeout: 120000 }, (t) => {
  const p = titlesProject(t, { work: { profiles: { normal: { chatTitles: "off" }, light: { chatTitles: "on" } } } });
  assert.deepEqual(reply(p, "#1 is built."), {});
  p.git("config", "--local", "trickster.work", "light");
  assert.deepEqual(reply(p, "#1 is built."), { systemMessage: "#1 login form" });
});

test("with the default (no knob) nothing is printed (#1139)", { timeout: 120000 }, (t) => {
  const p = titlesProject(t, { work: null });
  assert.deepEqual(reply(p, "#1 is built."), {});
});

test("an unreadable story list prints nothing", { timeout: 120000 }, (t) => {
  const p = titlesProject(t);
  assert.deepEqual(reply(p, "#1 is built."), { systemMessage: "#1 login form" });
  fs.writeFileSync(p.listFile, "{ this is not json");
  assert.deepEqual(reply(p, "#1 is built."), {});
});

test("an unreadable config prints nothing", { timeout: 120000 }, (t) => {
  const p = titlesProject(t);
  assert.deepEqual(reply(p, "#1 is built."), { systemMessage: "#1 login form" });
  fs.writeFileSync(path.join(p.main, "trickster.config.json"), "{ this is not json");
  assert.deepEqual(reply(p, "#1 is built."), {});
});
