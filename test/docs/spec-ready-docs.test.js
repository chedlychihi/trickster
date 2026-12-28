// Spec ready (docs/features/reviews-and-building.md, story #857): the texts and tables around the gate. Values 3, 4, 5, 9, 13 and 16: the
// four rule texts say draft, critic, Q&A (a Feature's scope round first), the critic's last line and its fix checks, the
// refinement offer; the fact lines and kinds of the critic and the
// owner's yes; `spec-ready` is a story command. The gate itself: test/story/spec-ready-*.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT } = require("../helpers/project");

const read = (...parts) => fs.readFileSync(path.join(ROOT, ...parts), "utf8").replace(/\r\n?/g, "\n");
const lib = (...parts) => require(path.join(ROOT, "scripts", ...parts));
const ORDER = /draft[^.\n]*critic[^.\n]*Q&A/i;

test("the four texts name the order draft, critic, Q&A (value 13)", { timeout: 60000 }, () => {
  for (const file of [["rules", "feature-spec.md"], ["skills", "feature-build", "SKILL.md"], ["skills", "orchestrate", "notice.md"], ["agents", "spec-reviewer.md"]]) {
    assert.match(read(...file), ORDER, file.join("/"));
  }
});

test("feature-spec: a Feature's scope round comes before its draft: at most 3 questions on the goal, what you get and what stays out; a fix that changes how something works gets it too (value 16, #1406)", { timeout: 60000 }, () => {
  const text = read("rules", "feature-spec.md");
  assert.match(text, /scope round/i);
  assert.match(text, /at most 3 questions/i);
  assert.match(text, /goal[\s\S]{0,80}what you get[\s\S]{0,80}(stays out|left out|out of scope)/i);
  assert.doesNotMatch(text, /a Fix has none/i);
  assert.match(text, /changes how (something|it) works/i);
  assert.match(text, /--first-round/);
  assert.doesNotMatch(text, /Draft first: before round 1/, "one order: round, draft, critic, Q&A");
  assert.doesNotMatch(read("skills", "orchestrate", "list.md"), /No spec: draft it now/);
  assert.match(text, /trickster story spec-ready/, "the owner's yes is written by the command (value 17)");
});

test("feature-build: the refinement round is an offer naming each reader, (Recommended) on big work, and never the critic itself (value 9)", { timeout: 60000 }, () => {
  const text = read("skills", "feature-build", "SKILL.md");
  assert.match(text, /refinement/i);
  assert.match(text, /\(Recommended\)/);
  assert.match(text, /Pass: builder/);
  assert.match(text, /ux-reviewer/);
  assert.match(text, /(always runs|never part of the offer|not part of the offer)/i, "the critic always runs");
  assert.doesNotMatch(text, /readers started together/i, "the refinement is no longer automatic");
});

test("unattended (Away, night): the critic runs, the recommended answers are taken and listed in the return report (value 10)", { timeout: 60000 }, () => {
  const text = [read("rules", "feature-spec.md"), read("skills", "feature-build", "SKILL.md"), read("skills", "orchestrate", "notice.md")].join("\n");
  assert.match(text, /Owner: recommended answers, unattended <dd-mm>, values <hash8>/);
  assert.match(text, /return report[^.\n]*(lists|listed)[^.\n]*(points|answers)|(points|answers)[^.\n]*listed[^.\n]*return report/i);
});

test("spec-reviewer: its report ends with the critiqued line, at most 8 findings, and the fix checks come before the checklist (values 3 and 4)", { timeout: 60000 }, () => {
  const text = read("agents", "spec-reviewer.md");
  assert.ok(text.includes("fact: critiqued branch=<branch> commit=<sha> spec=<path> findings=<n>"));
  assert.match(text, /at most 8 findings/i);
  for (const word of [/root cause/i, /other callers/i, /lock/i, /simpler concept/i, /does not support/i, /guess/i]) assert.match(text, word, String(word));
  assert.ok(text.search(/root cause/i) < text.search(/checklist/i), "the fix checks come first");
});

test("fact lines: critiqued is a spec-reviewer's line only, and spec-agreed has no line at all (values 3 and 17)", { timeout: 60000 }, () => {
  const { parseReport } = lib("story", "fact-lines.js");
  const line = "fact: critiqued branch=feature/1-ready commit=abc1234 spec=docs/specs/ready-1.md findings=2";
  assert.deepEqual(parseReport(`DONE\n${line}`, "spec-reviewer").facts, [{ kind: "critiqued", data: { branch: "feature/1-ready", commit: "abc1234", spec: "docs/specs/ready-1.md", findings: 2 } }]);
  for (const role of ["builder", "test-writer", "codex"]) assert.equal(parseReport(`DONE\n${line}`, role).facts.length, 0, role);
  assert.equal(parseReport("DONE\nfact: critiqued branch=feature/1-ready commit=zzz spec=docs/specs/ready-1.md findings=2", "spec-reviewer").bad.length, 1, "a bad commit is a finding");
  assert.equal(parseReport("DONE\nfact: spec-agreed branch=b commit=abc1234 spec=s values=6bf64607", "spec-reviewer").facts.length, 0, "the owner's yes is the command's, never a line");
});

test("fact kinds: critiqued and spec-agreed are core kinds, and spec-agreed is refused by hand", { timeout: 60000 }, () => {
  const { KINDS, handProblem } = lib("story", "facts.js");
  assert.ok(KINDS.includes("critiqued") && KINDS.includes("spec-agreed"));
  assert.match(handProblem("spec-agreed", 1) || "", /spec-ready/);
});

test("spec-ready is a story command the docs tests know (the hand lists name it)", { timeout: 60000 }, () => {
  for (const file of ["phase4b-docs.test.js", "phase4b-docs-targets.test.js"]) assert.match(read("test", "docs", file), /"spec-ready"/, file);
  const code = fs.readdirSync(path.join(ROOT, "scripts", "story")).filter((name) => /^cli.*\.js$/.test(name)).map((name) => read("scripts", "story", name)).join("\n");
  assert.match(code, /["']spec-ready["']/, "the story CLI has the command");
});

test("feature-spec: the build step still says where the affected tests and the final check run (#1406)", { timeout: 60000 }, () => {
  assert.match(read("rules", "feature-spec.md").replace(/\s+/g, " "), /\*\*Build\*\* until those tests pass; affected tests on the PC first.{0,60}builderCheck.{0,20}says so\. the card names PC or GitHub/);
});
