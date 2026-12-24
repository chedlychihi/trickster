// #988 (docs/specs/chat-titles.md, Test plan "Rule tests"): the question tool gets the same titles line for the numbers in
// its question and option descriptions, and nothing is refused; `chatTitles` is "on" in every profile; the plugin runs the
// hook at Stop and for AskUserQuestion.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT, PIN } = require("../helpers/project");
const { titlesProject, ask } = require("../helpers/chat-titles");

const lib = (name) => require(path.join(ROOT, "scripts", "lib", name));
const valid = (extra = {}) => ({ version: lib("config").FORMAT, trickster: PIN, ...extra });
const errors = (chatTitles) => lib("config").validateConfig(valid({ work: { profiles: { normal: { chatTitles } } } }));
test("the question tool gets one titles line for its question and option descriptions, and is not refused", { timeout: 120000 }, (t) => {
  const p = titlesProject(t);
  const questions = [{ question: "Ship #1 now?", header: "Merge", options: [{ label: "Yes", description: "Then PR 34 follows" }, { label: "No", description: "#1 waits" }] }];
  assert.deepEqual(ask(p, questions), { systemMessage: "#1 login form · PR 34 start page" });
});

test("the question tool line reads no labels and leaves a titled number out", { timeout: 120000 }, (t) => {
  const p = titlesProject(t);
  const questions = [{ question: "Start #1 (login form)?", header: "Start", options: [{ label: "#3", description: "Now" }, { label: "No", description: "Later" }] }];
  assert.deepEqual(ask(p, questions), {});
  assert.deepEqual(ask(p, [...questions, { question: "Then #2?", header: "Next", options: [] }]), { systemMessage: "#2 start page" });
});

test("chatTitles is off in every profile when the config does not name it (#1139)", { timeout: 120000 }, () => {
  const { profiles } = lib("config").withDefaults(valid()).work;
  for (const name of ["light", "normal", "turbo", "night"]) assert.equal(profiles[name].chatTitles, "off", name);
});

test("chatTitles takes on and off and refuses anything else by key", { timeout: 120000 }, () => {
  for (const good of ["on", "off"]) assert.deepEqual(errors(good), [], good);
  assert.match(errors("maybe").join("\n"), /work\.profiles\.normal\.chatTitles/);
  assert.match(errors("maybe").join("\n"), /maybe/);
});

test("the plugin runs chat-titles at the end of a turn and for the question tool", { timeout: 120000 }, () => {
  const { hooks } = JSON.parse(fs.readFileSync(path.join(ROOT, "hooks", "hooks.json"), "utf8"));
  const runs = (entry) => entry.hooks.some((one) => /^node "\$\{CLAUDE_PLUGIN_ROOT\}\/hooks\/pinned\.js" chat-titles( [\w-]+)*$/.test(one.command)); // one command may run further hooks
  assert.ok((hooks.Stop || []).some(runs), "no Stop hook chat-titles");
  assert.ok([...hooks.PreToolUse, ...hooks.PostToolUse].some((entry) => entry.matcher === "AskUserQuestion" && runs(entry)), "no AskUserQuestion hook chat-titles");
});
