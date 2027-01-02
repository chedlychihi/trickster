// Spec ready (docs/features/reviews-and-building.md, story #857): the texts and tables around the gate. Values 3, 4, 5, 9, 13 and 16: the
// critic's last line, its fix checks and the refinement offer (the texts' order: deep-rounds-texts.test.js, #1492); the fact
// lines and kinds of the critic and the owner's yes; `spec-ready` is a story command. The gate itself: test/story/spec-ready-*.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT } = require("../helpers/project");

const read = (...parts) => fs.readFileSync(path.join(ROOT, ...parts), "utf8").replace(/\r\n?/g, "\n");
const lib = (...parts) => require(path.join(ROOT, "scripts", ...parts));

// The order of the four texts: test/docs/deep-rounds-texts.test.js (#1492).

test("#1492 A: feature-spec records the first round when the rounds are finished, and the yes is written by the command", { timeout: 60000 }, () => {
  const text = read("rules", "feature-spec.md");
  assert.match(text, /--first-round/);
  assert.match(text.replace(/\s+/g, " "), /--first-round[^#]{0,200}rounds are finished|rounds are finished[^#]{0,200}--first-round/i, "never after round 1");
  assert.match(text, /--kind note/, "a round's answers until then");
  assert.doesNotMatch(text, /scope round/i);
  assert.doesNotMatch(read("skills", "orchestrate", "list.md"), /No spec: draft it now/);
  assert.match(text, /trickster story spec-ready/, "the owner's yes is written by the command (value 17)");
});

test("#1490 feature-build: no second spec read is offered, no Pass: builder line", { timeout: 60000 }, () => {
  const text = read("skills", "feature-build", "SKILL.md");
  assert.doesNotMatch(text, /refinement/i);
  assert.doesNotMatch(text, /Pass: builder/);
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
