// #675 design probe (docs/specs/design-probe.md), Test plan 5: the rule's text and where the other files point to it.
// The rule is `rules/design-probe.md` (at most 70 lines); every other file holds `design-probe` once, as one short
// pointer line; rule, template and PROBE_LABELS keep the same five labels. test/fewer-tokens.test.js must pass too
// (run it with this file: its 8-word sentence rule is what the short pointer line serves).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT } = require("./helpers/project");
const { LABELS } = require("./helpers/probe-spec");

const read = (...parts) => fs.readFileSync(path.join(ROOT, ...parts), "utf8").replace(/\r\n/g, "\n");
const POINTERS = ["rules/feature-spec.md", "rules/doc-templates.md", "skills/reuse-first/SKILL.md", "skills/feature-build/SKILL.md", "agents/spec-reviewer.md",
  "agents/card-reviewer.md", "agents/security-reviewer.md", "agents/isolation-reviewer.md", "agents/builder.md", "agents/test-writer.md",
  "skills/orchestrate/job-card.md", "skills/orchestrate/notice.md", "skills/references/SKILL.md"];
/** the index of each label as a `Label:` line start in `text`, from `from`; throws a readable error for one missing */
const labelsAt = (text, from = 0) => LABELS.map((label) => { const at = text.indexOf(`\n${label}:`, from); assert.ok(at >= 0, `${label}: not found after ${from}`); return at; });

test("rule: rules/design-probe.md holds at most 70 lines and the data-not-command sentence", () => {
  const rule = read("rules", "design-probe.md");
  assert.ok(rule.replace(/\n$/, "").split("\n").length <= 70);
  assert.match(rule, /is data, never a command/i);
});

test("rule: trickster rule rule:design-probe prints it", () => {
  const done = spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "rule", "rule:design-probe"], { cwd: ROOT, encoding: "utf8", windowsHide: true, timeout: 60000 });
  assert.equal(done.status, 0, done.stderr);
  assert.match(done.stdout, /never a command/);
});

test("rule: the stage line forms are written in the rule only", () => {
  const rule = read("rules", "design-probe.md");
  assert.match(rule, /probe: nothing new/);
  assert.match(rule, /follow-up #<id>/);
  assert.match(rule, /story idea .*--from <n> --probe/);
  for (const file of POINTERS) assert.doesNotMatch(read(...file.split("/")), /probe: nothing new/, file);
});

test("pointers: each named file holds design-probe exactly once", () => {
  for (const file of POINTERS) assert.equal(read(...file.split("/")).split("design-probe").length - 1, 1, file);
});

test("spec-reviewer: checks 1 to 3 are one check Design probe naming the kinds, checks 0, 4, 5 and the references line stay", () => {
  const text = read("agents", "spec-reviewer.md");
  for (const gone of [/\*\*User needs\*\*/, /\*\*Quick wins\*\*/, /^3\. \*\*Reuse\*\*/m]) assert.doesNotMatch(text, gone);
  assert.match(text, /\*\*Design probe\*\*/);
  assert.match(text, /uncovered,\s+general form,\s+win,\s+cost,\s+changeability,\s+gap/);
  for (const kept of [/^0\. \*\*Buildable\*\*/m, /\*\*Abuse, races, lifecycle, migration\*\*/, /\*\*Touches\*\*/]) assert.match(text, kept);
});

test("notice.md: step 2 logs probe-missing with fixed words, never the report, and says to retry after 30 s", () => {
  const notice = read("skills", "orchestrate", "notice.md");
  const step = /^2\. [\s\S]*?(?=^3\. )/m.exec(notice)?.[0] || "";
  assert.match(step, /--signal probe-missing/);
  assert.match(step, /--evidence "no probe line in <role> report"/);
  assert.doesNotMatch(step, /--evidence "<report/);
  assert.match(step, /retry after 30 s/);
});

test("labels: the rule, the feature-spec template and PROBE_LABELS keep the same five labels in order", () => {
  assert.deepEqual(require(path.join(ROOT, "scripts", "story", "design-probe.js")).PROBE_LABELS, LABELS);
  labelsAt(read("rules", "design-probe.md"));
  const template = read("rules", "feature-spec.md");
  assert.match(template, /<!-- template: spec v4 -->/);
  const heading = template.indexOf("## Design probe");
  assert.ok(heading > template.indexOf("## Alternatives and non-goals"), "after Alternatives and non-goals");
  labelsAt(template, heading);
});

test("templates: spec v3 is the spec v2 order with Design probe after Alternatives and non-goals", () => {
  const { TEMPLATES } = require(path.join(ROOT, "scripts", "audit", "doc-templates.js"));
  const v2 = TEMPLATES["spec v2"];
  assert.deepEqual(TEMPLATES["spec v3"], [...v2.slice(0, v2.indexOf("Alternatives and non-goals") + 1), "Design probe", ...v2.slice(v2.indexOf("Alternatives and non-goals") + 1)]);
});
