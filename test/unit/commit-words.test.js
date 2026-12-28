// #1307 part A (docs/specs/trial-finds.md, values 5 to 7, Test plan "Rules"): the form of trickster's own commits.
// THE CONTRACT these tests assume (the spec names the module only; the builder follows it, or changes it here first):
//   scripts/lib/commit-words.js exports
//     chore({ subject, body?, trailer? }) -> the whole message in the strict form: `chore: <subject, first letter small>` cut at 100,
//       a blank line, the subject's words unchanged and then `body`, wrapped at 100, and `trailer` as the last paragraph.
//     unseen(root, { subject, body?, trailer? }, { git }?) -> { message, refused } for a commit no hook sees. `root` is the main
//       checkout. `refused` is the hook's first line when it refuses both forms (the message is then the chore one), else falsy.
//       `git(args, cwd) -> { status, stdout, stderr }` replaces the git call (only to play a git without `git hook`).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { project } = require("../helpers/project");
const { commitHook, flat, WHY } = require("../helpers/commit-hook");

const T = { timeout: 120000 };
const lib = () => require("../../scripts/lib/commit-words");
const TRAILER = "Co-Authored-By: Codex <noreply@openai.com>";
const head = (message) => message.split("\n")[0];

test("with no hook and no commitlint config a commit keeps today's words, the trailer last", T, (t) => {
  const { main } = project(t);
  const got = lib().unseen(main, { subject: "Codex: #1 Cart", trailer: TRAILER });
  assert.equal(got.message.trimEnd(), `Codex: #1 Cart\n\n${TRAILER}`);
  assert.ok(!got.refused);
});

test("a hook that refuses today's words gets chore:, asked in the main checkout", T, (t) => {
  const { main } = project(t);
  const hook = commitHook(main);
  const got = lib().unseen(main, { subject: "Codex: #1 Cart", trailer: TRAILER });
  assert.equal(head(got.message), "chore: codex: #1 Cart");
  assert.ok(flat(got.message).slice("chore: codex: #1 Cart".length).includes("Codex: #1 Cart"), "the words unchanged in the body");
  assert.equal(got.message.trimEnd().split("\n\n").at(-1), TRAILER);
  assert.ok(!got.refused);
  assert.deepEqual(hook.asked().map((one) => one.ok), [false, true]);
  for (const one of hook.asked()) assert.equal(fs.realpathSync.native(one.cwd), fs.realpathSync.native(main));
});

test("a commitlint config without a hook makes the project strict, in each of its three places", T, (t) => {
  for (const [name, text] of [["commitlint.config.js", "module.exports = {};\n"], [".commitlintrc.json", "{}"], ["package.json", '{"commitlint":{}}']]) {
    const { main } = project(t);
    fs.writeFileSync(path.join(main, name), text);
    assert.equal(head(lib().unseen(main, { subject: "Docs: two lines" }).message), "chore: docs: two lines", name);
  }
});

test("a hook that passes today's words wins over a commitlint config", T, (t) => {
  const { main } = project(t);
  fs.writeFileSync(path.join(main, "commitlint.config.js"), "module.exports = {};\n");
  commitHook(main, ".");
  assert.equal(head(lib().unseen(main, { subject: "Docs: two lines" }).message), "Docs: two lines");
});

test("a git that does not know `git hook` counts as no hook", T, (t) => {
  const { main } = project(t);
  const git = () => ({ status: 1, stdout: "", stderr: "git: 'hook' is not a git command. See 'git --help'.\n" });
  const got = lib().unseen(main, { subject: "Docs: two lines" }, { git });
  assert.equal(head(got.message), "Docs: two lines");
  assert.ok(!got.refused);
});

test("a hook that refuses both forms leaves the chore one and hands back its first line", T, (t) => {
  const { main } = project(t);
  commitHook(main, "^JIRA-\\d+ ");
  const got = lib().unseen(main, { subject: "Codex: #1 Cart" });
  assert.equal(head(got.message), "chore: codex: #1 Cart");
  assert.equal(String(got.refused).trim(), WHY);
});

test("the chore form: header at most 100 characters, body wrapped at 100 with no word lost, trailer last", T, () => {
  const subject = `Codex: #1 ${"a long title word ".repeat(9)}end`, body = `- ${"Second Line With Capitals ".repeat(8)}stop`;
  const message = lib().chore({ subject, body, trailer: TRAILER });
  assert.equal(head(message).length, 100);
  assert.ok(head(message).startsWith("chore: codex: #1 a long title word"));
  assert.ok(message.split("\n").every((line) => line.length <= 100), message);
  assert.ok(flat(message).includes(flat(subject)), "the cut header loses nothing");
  assert.ok(flat(message).includes(flat(body)));
  assert.equal(message.trimEnd().split("\n\n").at(-1), TRAILER);
});
