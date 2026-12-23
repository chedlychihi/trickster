// #895: the texts. One writing rule (rules/doc-templates.md, ## Writing), every document's source points to it, the
// card is described in its one shape, and builders, test writers and Codex read the project's playbook.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT } = require("../helpers/project");

const T = { timeout: 120000 };
const read = (file) => fs.readFileSync(path.join(ROOT, file), "utf8").replace(/\r\n/g, "\n");

test("writing rule: one section in doc-templates holds the four rules", T, () => {
  const section = /^## Writing\n([\s\S]*?)(?=^## |(?![\s\S]))/m.exec(read("rules/doc-templates.md"))?.[1];
  assert.ok(section, "no ## Writing section");
  for (const rule of [/answer first/i, /table/i, /bullets/i, /two sentences/i, /link/i]) assert.match(section, rule);
});

for (const file of ["rules/agent-reports.md", "skills/orchestrate/job-card.md", "rules/feature-spec.md", "rules/story-writing.md",
  "skills/session-end/SKILL.md", "rules/workflow-block.md", "rules/workflow.md"]) {
  test(`writing rule: ${file} points to it`, T, () => {
    assert.ok(read(file).split("\n").some((line) => /doc-templates/.test(line) && /writ/i.test(line)), "no line naming doc-templates and writing");
  });
}

test("writing rule: the Codex prompt rules carry it in one line (a sandbox may not reach the rule)", T, () => {
  assert.match(read("skills/codex/codex-prompt-rules.md"), /answer first|doc-templates/i);
});

test("writing rule: story descriptions are two sentences, no longer three", T, () => {
  const text = read("rules/story-writing.md");
  assert.doesNotMatch(text, /3 sentences/);
  assert.match(text, /description[^\n]*(2|two) sentences/i);
});

for (const file of ["skills/orchestrate/job-card.md", "agents/builder.md", "agents/test-writer.md", "skills/codex/codex-prompt-rules.md"]) {
  test(`playbook: ${file} has the job read the team playbook`, T, () => {
    assert.match(read(file), /playbook/i);
  });
}

test("card text: job-card.md gives the one shape and drops the sections", T, () => {
  const text = read("skills/orchestrate/job-card.md");
  assert.match(text, /\| *# *\| *Change *\| *File *\| *Test *\|/);
  assert.match(text, /Know this/);
  assert.doesNotMatch(text, /## The card's sections|You'd accept when/);
});

test("card text (guard): job-card.md stays under 6 KB", T, () => {
  assert.ok(Buffer.byteLength(read("skills/orchestrate/job-card.md")) < 6144);
});

test("design probe: the card's probe is the Probe row", T, () => {
  assert.match(read("rules/design-probe.md"), /`Probe` row/);
});
