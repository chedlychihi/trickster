// #408 story branches, part 1 (docs/specs/story-branches.md Test plan: rules 1, 2 and 7 of the story part; the gate
// rules are in test/story-branch-gates.test.js, the opening journey in test/journeys/story-branches.test.js).
// The rule (`storyBranchOf(story, cards, config)` in scripts/story/extras.js, pure), the owner's switch
// (`story set --story-branch on|off|auto`), `story show`'s line, the freeze at the first merge, and the `story/` name
// test `isStoryBranch` (scripts/lib/branches.js).
// Choices of this file (not fixed by the spec): `storyBranchOf` returns { on, why } with why "owner", "size L" or
// "screen files"; `cards` is the list of the story's saved card texts; the rule's result is kept at each card save.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { storyProject, CLI } = require("./helpers/story-mgmt");
const { ROOT } = require("./helpers/project");
const { commitSpec } = require("./helpers/probe-spec");

const T = { timeout: 120000 };
const lib = (...parts) => require(path.join(ROOT, "scripts", ...parts));
const SECTIONS = ["Problem", "Tests", "Spec values", "Don't touch", "Done", "You'd accept when"];
const cardOf = (files) => [`## Files\n${files.map((file) => `- \`${file}\``).join("\n")}\n`, "## Build\n- The change\n", ...SECTIONS.map((name) => `## ${name}\n- text for ${name} é\n`)].join("\n");
const UI = { ui: { files: ["**/*.html"] } };

// --- the rule ---------------------------------------------------------------------------------------------------

test("rule: a feature of size L is on, by its size", () => {
  const { storyBranchOf } = lib("story", "extras.js");
  const result = storyBranchOf({ id: 1, kind: "feature", size: "L" }, [cardOf(["src/a.js"])], {});
  assert.deepEqual([result.on, result.why], [true, "size L"]);
});

test("rule: a feature of size M whose card names a screen file is on, by its screen files", () => {
  const { storyBranchOf } = lib("story", "extras.js");
  const result = storyBranchOf({ id: 1, kind: "feature", size: "M" }, [cardOf(["src/a.js", "web/index.html"])], UI);
  assert.deepEqual([result.on, result.why], [true, "screen files"]);
});

test("rule: a feature of size M with no screen file, a chore of size L and a feature of size S are off", () => {
  const { storyBranchOf } = lib("story", "extras.js");
  assert.equal(storyBranchOf({ id: 1, kind: "feature", size: "M" }, [cardOf(["src/a.js"])], UI).on, false);
  assert.equal(storyBranchOf({ id: 2, kind: "chore", size: "L" }, [cardOf(["src/a.js"])], UI).on, false, "only a feature's size counts");
  assert.equal(storyBranchOf({ id: 3, kind: "feature", size: "S" }, [], UI).on, false);
});

test("rule: without ui only the size counts, so a screen file alone is off", () => {
  const { storyBranchOf } = lib("story", "extras.js");
  assert.equal(storyBranchOf({ id: 1, kind: "feature", size: "M" }, [cardOf(["web/index.html"])], {}).on, false);
  assert.equal(storyBranchOf({ id: 2, kind: "feature", size: "L" }, [], {}).on, true);
});

test("rule: with ui and no files list the default screen patterns match (a css file)", () => {
  const { storyBranchOf } = lib("story", "extras.js");
  assert.equal(storyBranchOf({ id: 1, kind: "feature", size: "M" }, [cardOf(["web/app.css"])], { ui: {} }).on, true);
});

test("rule: the owner's off beats the rule, the owner's on beats it too, and neither reads the size", () => {
  const { storyBranchOf } = lib("story", "extras.js");
  const off = storyBranchOf({ id: 1, kind: "feature", size: "L", storyBranch: "off" }, [cardOf(["web/index.html"])], UI);
  assert.deepEqual([off.on, off.why], [false, "owner"]);
  const on = storyBranchOf({ id: 2, kind: "chore", size: "S", storyBranch: "on" }, [], {});
  assert.deepEqual([on.on, on.why], [true, "owner"]);
});

// --- the name test ------------------------------------------------------------------------------------------------

test("isStoryBranch: a name starting with story/, any case; no other name, and never a protected branch", () => {
  const { isStoryBranch, isProtected } = lib("lib", "branches.js");
  for (const name of ["story/a-1-cart", "Story/a-1-cart", "STORY/x"]) assert.equal(isStoryBranch(name), true, name);
  for (const name of ["storyboard/x", "feature/story/x", "story", "stories/x", "", undefined]) assert.equal(isStoryBranch(name), false, String(name));
  assert.equal(isProtected({ branches: { base: "main", live: "main", protected: ["main"] } }, "story/a-1-cart"), false, "not part of isProtected");
});

// --- the owner's switch and the show line -------------------------------------------------------------------------

/** A project with clone a and a feature story #1 "Redesign cart" of the given size */
function setup(t, size = "M", config = {}) {
  const p = storyProject(t, config);
  p.ok("clone", "a");
  p.ok("add", "Redesign cart", "--kind", "feature", "--size", size);
  p.merged = (pr) => fs.appendFileSync(path.join(p.state, "facts.jsonl"), `${JSON.stringify({ ts: new Date().toISOString(), story: "a-1", kind: "merged", by: "watcher", data: { pr } })}\n`);
  p.card = (files) => {
    const file = path.join(p.dir, "card.md");
    fs.writeFileSync(file, cardOf(files));
    commitSpec(p, 1, { branch: "feature/x" }); // the fact below names feature/x: a feature card needs its spec there (#675)
    p.ok("fact", "1", "tests-written", "--force", "test setup: no tool wrote it", "--by", "test-writer", "--data", JSON.stringify({ branch: "feature/x", commit: "abc1234", failing: 2 }));
    return p.ok("card", "save", "1", file, "--route", "normal", "--for", "builder");
  };
  return p;
}

test("switch: --story-branch on, off and auto are saved on the story; auto removes the field", T, (t) => {
  const p = setup(t);
  p.ok("set", "1", "--story-branch", "on");
  assert.equal(p.item(1).storyBranch, "on");
  p.ok("set", "1", "--story-branch", "off");
  assert.equal(p.item(1).storyBranch, "off");
  p.ok("set", "1", "--story-branch", "auto");
  assert.equal("storyBranch" in p.item(1), false, "auto leaves no field");
});

test("switch: a value other than on, off or auto is refused and nothing changes", T, (t) => {
  const p = setup(t);
  const done = p.run("set", "1", "--story-branch", "maybe");
  assert.equal(done.status, 1, done.stdout);
  assert.match(done.stderr, /on, off or auto|on\|off\|auto/);
  assert.equal("storyBranch" in p.item(1), false);
});

test("switch: refused once a part has merged, naming the PR; the setting stays as it was", T, (t) => {
  const p = setup(t);
  p.ok("set", "1", "--story-branch", "on");
  p.merged(5);
  const done = p.run("set", "1", "--story-branch", "off");
  assert.equal(done.status, 1, done.stdout);
  assert.ok(done.stderr.includes("Redesign cart (#1)'s first part merged (PR #5); the story branch setting is fixed now"), done.stderr);
  assert.equal(p.item(1).storyBranch, "on");
});

test("switch: once a part has merged on, off and auto are all refused, whichever the setting was", T, (t) => {
  const p = setup(t);
  p.ok("set", "1", "--story-branch", "on");
  p.merged(5);
  for (const value of ["off", "auto"]) {
    const done = p.run("set", "1", "--story-branch", value);
    assert.equal(done.status, 1, `${value}: ${done.stdout}`);
    assert.match(done.stderr, /first part merged \(PR #5\)/);
  }
  assert.equal(p.item(1).storyBranch, "on");
  const other = setup(t);
  other.ok("set", "1", "--story-branch", "off");
  other.merged(6);
  const done = other.run("set", "1", "--story-branch", "on");
  assert.equal(done.status, 1, done.stdout);
  assert.match(done.stderr, /first part merged \(PR #6\)/);
  assert.equal(other.item(1).storyBranch, "off");
});

test("switch: an agent's --story-branch is a proposal, the field untouched", T, (t) => {
  const p = setup(t);
  const done = spawnSync(process.execPath, [CLI, "story", "set", "1", "--story-branch", "on"], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 120000, env: { ...process.env, TRICKSTER_AGENT: "builder" } });
  assert.equal(done.status, 0, done.stdout + done.stderr);
  assert.equal("storyBranch" in p.item(1), false, "an agent never toggles the setting");
  assert.ok(p.item(1).log.some((entry) => entry.type === "proposal" && /story branch/i.test(entry.text)), "a proposal for the owner");
});

test("show: a feature of size L prints its branch name and the size rule", T, (t) => {
  const p = setup(t, "L");
  assert.match(p.ok("show", "1"), /story branch: story\/a-1-redesign-cart \(on by rule: size L\)/);
});

test("show: the owner's on prints the owner, the owner's off prints off (owner), the rule's off prints no branch", T, (t) => {
  const p = setup(t, "M");
  assert.doesNotMatch(p.ok("show", "1"), /story branch: story\//);
  p.ok("set", "1", "--story-branch", "on");
  assert.match(p.ok("show", "1"), /story branch: story\/a-1-redesign-cart \(on by rule: owner\)/);
  p.ok("set", "1", "--story-branch", "off");
  assert.match(p.ok("show", "1"), /story branch: off \(owner\)/);
});

// --- frozen at the first part's merge ----------------------------------------------------------------------------

test("frozen: the rule is read again at a card save before any merge (size L, then a card save: on)", T, (t) => {
  const p = setup(t, "M", UI);
  p.card(["src/a.js"]);
  assert.doesNotMatch(p.ok("show", "1"), /story branch: story\//);
  p.ok("set", "1", "--size", "L");
  p.card(["src/a.js"]);
  assert.match(p.ok("show", "1"), /story branch: story\/a-1-redesign-cart \(on by rule: size L\)/);
});

test("frozen: after a merged fact a new size and a new card change nothing (off stays off)", T, (t) => {
  const p = setup(t, "M", UI);
  p.card(["src/a.js"]);
  p.merged(5);
  p.ok("set", "1", "--size", "L");
  p.card(["web/index.html"]);
  assert.doesNotMatch(p.ok("show", "1"), /story branch: story\//, "the rule was off at the first merge");
});

test("frozen: after a merged fact a smaller size leaves a story that was on, on", T, (t) => {
  const p = setup(t, "L", UI);
  p.card(["src/a.js"]);
  p.merged(5);
  p.ok("set", "1", "--size", "M");
  p.card(["src/a.js"]);
  assert.match(p.ok("show", "1"), /story branch: story\/a-1-redesign-cart \(on by rule: size L\)/);
});
