// #420 Part 1 text (docs/specs/faster-stories.md, "Test plan": Part 1 text): the orchestrator's notice runs the qa-runner's
// `trickster check --light` before any reviewer, a red goes back as a fix round, the card-reviewer no longer runs the
// lanes itself, and both reviewer files stop (BLOCKED) when the branch head differs from the brief's `Head:`.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT } = require("./helpers/project");

const text = (...parts) => fs.readFileSync(path.join(ROOT, ...parts), "utf8").replace(/\s+/g, " ");

test("notice.md: the qa-runner's check --light runs before the reviewers, and a red goes back to the builder as a fix round", () => {
  const notice = text("skills", "orchestrate", "notice.md");
  assert.match(notice, /trickster:qa-runner.{0,300}check --light.{0,400}reviewers?/i, "the qa-runner's check --light comes before the reviewers");
  assert.match(notice, /(RED|red).{0,200}fix round/, "a red is a fix round");
});

test("card-reviewer.md no longer tells the reviewer to run the changed files' lanes", () => {
  assert.doesNotMatch(text("agents", "card-reviewer.md"), /Run the changed files' lanes/);
});

test("both reviewer files name the Head: line and stop BLOCKED when the branch head differs", () => {
  for (const name of ["card-reviewer", "security-reviewer"]) {
    const file = text("agents", `${name}.md`);
    assert.match(file, /Head:/, name);
    assert.match(file, /Head:.{0,250}BLOCKED|BLOCKED.{0,250}Head:/, `${name}: BLOCKED when the head differs`);
  }
});
