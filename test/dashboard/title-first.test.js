// #1090 (docs/specs/title-first.md, Test plan "Journey title-first"): `story` output and refusals name a story
// "title (#id)" and a PR "title (PR n)", while --json, a card brief and a PR name stay; the titles line counts
// "title (#id)" as named only with that story's title right before the number. The real CLI and hook, as a session runs them.
// The stories have no `short` title, so the title to print is not in question.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT } = require("../helpers/project");
const { titlesProject, reply } = require("../helpers/chat-titles");
const { saveCard } = require("../../scripts/story/cards");

const STORIES = [{ title: "People can sign in" }, { title: "A new start page", pr: 34 }];
const sample = (t, extra = {}) => titlesProject(t, { stories: STORIES, ...extra });

/** `trickster story …` in the project; TRICKSTER_AGENT of the runner is not passed on */
function story(p, ...args) {
  const env = { ...process.env, CLAUDE_PROJECT_DIR: p.main, TRICKSTER_LOAD_FACTOR: "3" };
  delete env.TRICKSTER_AGENT;
  return spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "story", ...args], { cwd: p.main, env, encoding: "utf8", windowsHide: true, timeout: 60000 });
}

test("status names each story by title, then number", { timeout: 120000 }, (t) => {
  const done = story(sample(t), "status", "--no-file");
  assert.equal(done.status, 0, done.stderr);
  assert.match(done.stdout, /People can sign in \(#1\) \| not started/);
  assert.match(done.stdout, /A new start page \(#2\) \| not started/);
  assert.doesNotMatch(done.stdout, /#[12] \(/);
  assert.match(done.stdout, /trickster story track move 1 <track>/); // a command to copy is unchanged
});

test("a refusal names both its stories by title, then number", { timeout: 120000 }, (t) => {
  const p = sample(t);
  assert.equal(story(p, "hold", "2", "later").status, 0);
  const done = story(p, "move", "1", "--before", "2");
  assert.equal(done.status, 1);
  assert.match(done.stderr, /A new start page \(#2\) is in another group/);
  assert.match(done.stderr, /move People can sign in \(#1\) within its own/);
});

test("a PR in `story list` is the title, then the PR number", { timeout: 120000 }, (t) => {
  const done = story(sample(t), "list");
  assert.equal(done.status, 0, done.stderr);
  assert.match(done.stdout, /A new start page \(PR 34\)/);
  assert.doesNotMatch(done.stdout, /PR #34/);
});

test("--json, a card brief and a PR's branch and title stay while status is renamed", { timeout: 120000 }, (t) => {
  const p = sample(t);
  saveCard(p.store.dir, 1, require("../helpers/card").smallCard({ files: ["src/a.js"] }), { for: "builder" });
  const json = story(p, "status", "--json", "--no-file");
  assert.equal(json.status, 0, json.stderr);
  assert.doesNotThrow(() => JSON.parse(json.stdout));
  assert.doesNotMatch(json.stdout, /People can sign in \(#1\)/);
  const brief = story(p, "card", "brief", "1");
  assert.equal(brief.status, 0, brief.stderr);
  assert.match(brief.stdout, /^Job card on story #1, branch \S+\. Read it with: trickster story card show 1$/m);
  const name = story(p, "pr-name", "1");
  assert.equal(name.status, 0, name.stderr);
  assert.match(name.stdout, /^1: People can sign in$/m);
  assert.match(story(p, "status", "--no-file").stdout, /People can sign in \(#1\)/);
});

test("the titles line leaves out `title (#id)` and `title (PR n)`, not a number after other words", { timeout: 120000 }, (t) => {
  const p = sample(t);
  assert.deepEqual(reply(p, "People can sign in (#1) is live, A new start page (PR 34) is merged."), {});
  assert.deepEqual(reply(p, "People can sign in (#1) is live; see (#2)."), { systemMessage: "#2 A new start page" });
  // another story's title before the number does not name it
  assert.deepEqual(reply(p, "People can sign in (#2) is live."), { systemMessage: "#2 A new start page" });
});

test("with chatTitles off there is no titles line and status still shows the form", { timeout: 120000 }, (t) => {
  const p = sample(t, { work: { profiles: { normal: { chatTitles: "off" } } } });
  assert.deepEqual(reply(p, "see (#2)"), {});
  assert.match(story(p, "status", "--no-file").stdout, /A new start page \(#2\)/);
});

test("add, list and show print a title once and renaming never reaches stored bytes", { timeout: 120000 }, (t) => {
  const p = sample(t);
  const added = story(p, "add", "A third story", "--kind", "chore", "--track", "general");
  assert.equal(added.status, 0, added.stderr);
  assert.equal(added.stdout.trim().split("\n")[0], "Added A third story (#3)");
  assert.match(added.stdout, /A third story \(#3\) filed in track General/);
  for (const args of [["list"], ["show", "3"], ["log", "3"]]) {
    const done = story(p, ...args);
    assert.equal(done.status, 0, done.stderr);
    const row = done.stdout.split("\n").find((line) => line.includes("(#3)"));
    assert.ok(row, done.stdout);
    assert.equal(row.split("A third story").length - 1, 1, row);
  }
  story(p, "set", "1", "--details", "see #2; run `story show #2`");
  const before = fs.readFileSync(p.store.file);
  const json = story(p, "status", "--json", "--no-file", "--since", "2026-01-01").stdout;
  assert.match(story(p, "show", "1").stdout, /see A new start page \(#2\); run `story show #2`/);
  assert.match(story(p, "status").stdout, /People can sign in \(#1\)/);
  assert.deepEqual(fs.readFileSync(p.store.file), before);
  assert.equal(story(p, "status", "--json", "--no-file", "--since", "2026-01-01").stdout.replace(/"at": "[^"]*"/, '"at": "time"'), json.replace(/"at": "[^"]*"/, '"at": "time"'));
  assert.doesNotMatch(fs.readFileSync(path.join(p.store.dir, "status.md"), "utf8"), /People can sign in \(#1\)/);
});
