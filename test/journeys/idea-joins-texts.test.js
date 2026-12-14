// An owner's idea that joins a story, journey idea-joins-texts (docs/specs/idea-joins-story.md, story #946, Spec value 6 and "Rules"):
// the skill texts hold the test of worth and the four states of a story, also for Away; the size limits of the changed files hold.
// Read-only tests of this checkout's files. Each assertion is a short intent phrase, never a whole sentence.
// Choices (the spec leaves them open): the idea's block of list.md starts at its first line that names `--idea` and runs four lines.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT } = require("../helpers/project");

const read = (...parts) => fs.readFileSync(path.join(ROOT, ...parts), "utf8").replace(/\r\n?/g, "\n");
const lines = (...parts) => read(...parts).trimEnd().split("\n").length;

test("list.md holds the test of worth and the four states in four lines, also for Away", { timeout: 120000 }, () => {
  const all = read("skills", "orchestrate", "list.md").split("\n");
  const at = all.findIndex((line) => line.includes("--idea"));
  assert.ok(at >= 0, "list.md names --idea");
  const block = all.slice(at, at + 4).join(" ");
  assert.match(block, /worth/i, "the test of worth");
  assert.match(block, /no spec/i, "state: no spec");
  assert.match(block, /nothing built|not built/i, "state: a spec, nothing built");
  assert.match(block, /tests? or a build|build running|running/i, "state: tests or a build running");
  assert.match(block, /merged or closed/i, "state: merged or closed");
  assert.match(block, /--from/, "the new story of a merged one");
  assert.match(block, /Away/, "also for Away");
});

test("triage and feature-build each name the idea's mark in one line", { timeout: 120000 }, () => {
  for (const file of [["skills", "triage", "SKILL.md"], ["skills", "feature-build", "SKILL.md"]]) {
    const named = read(...file).split("\n").filter((line) => line.includes("--idea"));
    assert.equal(named.length, 1, `${file.join("/")}: one line names --idea`);
    assert.match(named[0], /spec/i);
  }
});

test("the stale-specs spec names the third trigger", { timeout: 120000 }, () => {
  assert.match(read("docs", "specs", "stale-specs.md"), /third trigger/i);
});

test("rules: the changed files keep their size limits and the new file exists", { timeout: 120000 }, () => {
  assert.ok(fs.existsSync(path.join(ROOT, "scripts", "story", "owner-ideas.js")), "scripts/story/owner-ideas.js exists");
  for (const file of ["scripts/story/spec-ready.js", "scripts/story/owner-ideas.js", "scripts/story/log-types.js", "scripts/story/cli-inbox.js"]) {
    const size = lines(...file.split("/"));
    assert.ok(size < 260, `${file}: ${size} lines`);
  }
  for (const file of [["skills", "orchestrate", "list.md"], ["skills", "triage", "SKILL.md"], ["skills", "feature-build", "SKILL.md"]]) assert.ok(lines(...file) <= 90, `${file.join("/")} is over 90 lines`);
});
