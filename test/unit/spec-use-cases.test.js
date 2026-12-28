// #896 spec template v4 (docs/features/reviews-and-building.md), Test plan 1-11: `## Use cases` and `## User journeys` in the doc lint
// (scanDocs, the check behind `doctor --audit`), `card save` by the spec's mark, the `work.profiles.<name>.specCases` knob
// (`block` | `warn`) and the rule and reviewer text. Message choice of these tests (the spec leaves it): the use-case count
// refusals name the section "## Use cases" and the limit; a warning is a finding with level "warning", printed `warning: <line>`.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, project, minimalConfig, gitIn } = require("../helpers/project");
const { CLI } = require("../helpers/story-mgmt");
const { v4Text, v4Parts, specText, sectionOf } = require("../helpers/probe-spec");

const lib = (...parts) => require(path.join(ROOT, ...parts)); // inside each test: one missing module fails its tests only
const FILE = "docs/specs/spec-fixture.md";
const CASE_OK = "- A developer wants a spec when starting → Spec value 1";

/** The findings of the doc lint for one spec text, in a throwaway docs folder → [{ file, text, level }] */
function findings(t, text, specCases = "block") {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "use cases é ü "));
  t.after(() => { try { fs.rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });
  fs.mkdirSync(path.join(root, "docs", "specs"), { recursive: true });
  fs.writeFileSync(path.join(root, FILE), text);
  return lib("scripts", "audit", "doc-templates.js").scanDocs(root, { specCases }).filter((one) => one.file === FILE);
}
const linesOf = (list) => list.map((one) => one.text).join("\n");
const withCases = (cases, options = {}) => v4Text(options.id ?? 1, { ...options, parts: { ...options.parts, "Use cases": cases } });
const withJourneys = (journeys, options = {}) => v4Text(1, { ...options, parts: { ...options.parts, "User journeys": journeys } });
const cases = (count) => Array.from({ length: count }, (_, at) => `- Person ${at} wants thing ${at} when it happens → Spec value 1`).join("\n");
const refusedBy = (t, text, pattern, label) => { const found = findings(t, text); assert.ok(found.length && found.every((one) => one.level !== "warning"), label); assert.match(linesOf(found), pattern, label); assert.match(linesOf(found), /spec-fixture\.md/, "the file is named"); };

// ---------- Test plan 1, 2: the valid spec and each refusal

test("lint: a spec v4 doc with both sections filled and true links has no finding", { timeout: 120000 }, (t) => {
  assert.deepEqual(findings(t, v4Text(1)), []);
});

test("lint: a use case without an outcome is refused naming its line", { timeout: 120000 }, (t) => {
  refusedBy(t, withCases(`${CASE_OK}\n- A developer wants a spec when starting`), /section "## Use cases": line \d+ has no outcome \(Spec value n \| Not included \| follow-up #id\)/);
});

test("lint: a use case naming a Spec value that does not exist is refused", { timeout: 120000 }, (t) => {
  refusedBy(t, withCases("- A developer wants a spec when starting → Spec value 9"), /section "## Use cases": Spec value 9 does not exist/);
});

test("lint: a journey whose test is not a Journey of the Test plan is refused naming label and test", { timeout: 120000 }, (t) => {
  const journeys = "First and daily:\n- 1. Draft 2. Ask → test: nope\nFailure and recovery: none: nothing can fail here\nAnother person or machine: none: same as First and daily above\nLeaving and off: none: nothing is created at run time";
  refusedBy(t, withJourneys(journeys), /section "## User journeys": "First and daily:" names test "nope", not a Journey in ## Test plan/);
});

test("lint: a journey label missing is refused naming it", { timeout: 120000 }, (t) => {
  const journeys = "First and daily:\n- 1. Draft → test: spec-flow\nAnother person or machine: none: same as First and daily above\nLeaving and off: none: nothing is created at run time";
  refusedBy(t, withJourneys(journeys), /section "## User journeys": label "Failure and recovery:" is missing/);
});

test("lint: journey labels out of order are refused", { timeout: 120000 }, (t) => {
  const journeys = "Failure and recovery: none: nothing can fail here\nFirst and daily:\n- 1. Draft → test: spec-flow\nAnother person or machine: none: same as First and daily above\nLeaving and off: none: nothing is created at run time";
  refusedBy(t, withJourneys(journeys), /section "## User journeys": labels out of order/);
});

test("lint: a bare none is refused, none with a reason of four words passes", { timeout: 120000 }, (t) => {
  const journeys = (leaving) => `First and daily:\n- 1. Draft → test: spec-flow\nFailure and recovery: none: nothing can fail here\nAnother person or machine: none: same as First and daily above\nLeaving and off: ${leaving}`;
  refusedBy(t, withJourneys(journeys("none")), /section "## User journeys": "Leaving and off:" says "none": none is allowed only as "none: <reason of at least 4 words>"/);
  assert.deepEqual(findings(t, withJourneys(journeys("none: the feature has no switch"))), []);
});

// ---------- Test plan 3, 8: warn

test("lint under warn: the same gap is a finding of level warning with the same line", { timeout: 120000 }, (t) => {
  const bad = withCases("- A developer wants a spec when starting");
  const blocked = findings(t, bad, "block"), warned = findings(t, bad, "warn");
  assert.ok(blocked.length && warned.length);
  assert.ok(warned.every((one) => one.level === "warning"), JSON.stringify(warned));
  assert.ok(blocked.every((one) => one.level !== "warning"));
  assert.deepEqual(warned.map((one) => one.text), blocked.map((one) => one.text));
});

// a warning never stops or skips an error-level check (security review of #896)
const NO_CASES = (parts) => v4Text(1, { parts: { "Use cases": null, ...parts } });
const errorsOf = (list) => list.filter((one) => one.level !== "warning");
const gate = (text) => lib("scripts", "checks", "cheap-gates.js").lintFile(FILE, text, { specMarker: true, specCases: "warn" }).join("\n");

test("lint under warn: a missing Use cases heading is a warning and a missing Status is still an error", { timeout: 120000 }, (t) => {
  const found = findings(t, NO_CASES({ Status: null }), "warn");
  assert.ok(found.some((one) => one.level === "warning" && /"## Use cases" is missing/.test(one.text)), JSON.stringify(found));
  assert.match(linesOf(errorsOf(found)), /section "## Status" is missing/);
  assert.match(gate(NO_CASES({ Status: null })), /section "## Status" is missing/);
});

test("lint under warn: a missing Use cases heading does not hide a bad Design probe", { timeout: 120000 }, (t) => {
  const text = NO_CASES({ "Design probe": "Uncovered: x" });
  assert.ok(errorsOf(findings(t, text, "warn")).length, "scanDocs reports the probe error");
  assert.ok(gate(text).length, "lintFile reports the probe error");
});

// ---------- Test plan 5: heading order

test("lint: Use cases or User journeys missing is refused with the template-order line", { timeout: 120000 }, (t) => {
  refusedBy(t, v4Text(1, { parts: { "Use cases": null } }), /template spec v4: section "## Use cases" is missing/);
  refusedBy(t, v4Text(1, { parts: { "User journeys": null } }), /template spec v4: section "## User journeys" is missing/);
});

test("lint: Use cases after Spec values is refused as out of order", { timeout: 120000 }, (t) => {
  const [cases, ...rest] = v4Parts();
  const late = [...rest.slice(0, 2), cases, ...rest.slice(2)];
  refusedBy(t, v4Text(1, { sections: late }), /template spec v4: section "## (Use cases|User journeys)" is out of order/);
});

// ---------- Test plan 6: limits and forms

test("lint: 0 use cases and 16 use cases are refused, 1 and 15 pass", { timeout: 120000 }, (t) => {
  refusedBy(t, withCases("\n"), /section "## Use cases"/);
  refusedBy(t, withCases(cases(16)), /section "## Use cases"[^\n]*15/);
  assert.deepEqual(findings(t, withCases(cases(1))), []);
  assert.deepEqual(findings(t, withCases(cases(15))), []);
});

test("lint: a continuation line and blank lines are not use cases", { timeout: 120000 }, (t) => {
  const body = `${cases(14)}\n\n- A developer wants a long case when it is long\n    and its words continue here → Spec value 1\n\n`;
  assert.deepEqual(findings(t, withCases(body)), []);
});

test("lint: the arrow ->, follow-up #12 and a Not included listed in the head pass", { timeout: 120000 }, (t) => {
  assert.deepEqual(findings(t, withCases("- A developer wants a spec when starting -> Spec value 1\n- A teammate wants a view when away → follow-up #12\n- An owner wants a dashboard view when reviewing → Not included")), []);
});

test("lint: Not included when the head does not list it is refused", { timeout: 120000 }, (t) => {
  refusedBy(t, withCases(`${CASE_OK}\n- An owner wants a chart when reviewing → Not included`, { head: "Open questions: none" }), /section "## Use cases"[^\n]*Not included/);
});

// ---------- Test plan 7: journeys

test("lint: two journeys under one label each with its test pass, one without is refused", { timeout: 120000 }, (t) => {
  const journeys = (second) => `First and daily:\n- 1. Draft 2. Ask → test: spec-flow\n- ${second}\nFailure and recovery: none: nothing can fail here\nAnother person or machine: none: same as First and daily above\nLeaving and off: none: nothing is created at run time`;
  assert.deepEqual(findings(t, withJourneys(journeys("1. Review 2. Merge -> test: `spec-flow`"))), []);
  refusedBy(t, withJourneys(journeys("1. Review 2. Merge")), /section "## User journeys"[^\n]*First and daily/);
});

test("lint: a journey test name matches case-sensitively, backticks stripped, up to the first open parenthesis", { timeout: 120000 }, (t) => {
  const plan = "Journey `Spec-Flow` (`test/unit/x.test.js`):\n  1. A step.";
  const journeys = (name) => `First and daily:\n- 1. Draft → test: ${name}\nFailure and recovery: none: nothing can fail here\nAnother person or machine: none: same as First and daily above\nLeaving and off: none: nothing is created at run time`;
  assert.deepEqual(findings(t, withJourneys(journeys("Spec-Flow"), { parts: { "Test plan": plan } })), []);
  refusedBy(t, withJourneys(journeys("spec-flow"), { parts: { "Test plan": plan } }), /names test "spec-flow", not a Journey in ## Test plan/);
});

test("lint: text in fenced code or a comment is ignored by both sections", { timeout: 120000 }, (t) => {
  const body = `${CASE_OK}\n\`\`\`\n- a bad line with no outcome\n\`\`\`\n<!--\n- another bad line\n-->`;
  assert.deepEqual(findings(t, withCases(body)), []);
});

test("lint: old marks spec, spec v2 and spec v3 stay valid without the new sections", { timeout: 120000 }, (t) => {
  assert.deepEqual(findings(t, specText(1, { mark: "spec v3", section: sectionOf() })), []);
  assert.deepEqual(findings(t, specText(1, { mark: "spec v2" })).filter((one) => /Use cases|User journeys/.test(one.text)), []);
});

// ---------- Test plan 8: doctor --audit by the clone's profile

/** A throwaway project with the v4 spec text; p.audit() runs `doctor --audit` from it */
function audited(t, text, config = {}, profile) {
  const p = project(t, { config: minimalConfig(config) });
  fs.mkdirSync(path.join(p.main, "docs", "specs"), { recursive: true });
  fs.writeFileSync(path.join(p.main, FILE), text);
  if (profile) gitIn(p.main, "config", "--local", "trickster.work", profile);
  return spawnSync(process.execPath, [CLI, "doctor", "--audit"], { cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 60000 });
}
const GAP = withCases("- A developer wants a spec when starting");

test("doctor --audit: a valid v4 spec is listed as no problem", { timeout: 120000 }, (t) => {
  const done = audited(t, v4Text(1), {}, "normal");
  assert.doesNotMatch(done.stdout, /spec-fixture\.md/);
});

test("doctor --audit: the normal profile lists the gap as a problem and exits 1", { timeout: 120000 }, (t) => {
  const done = audited(t, GAP, {}, "normal");
  assert.equal(done.status, 1, done.stdout);
  assert.match(done.stdout, /^- .*spec-fixture\.md.*section "## Use cases": line \d+ has no outcome/m);
  assert.doesNotMatch(done.stdout, /^warning:/m);
});

test("doctor --audit: a profile set to warn prints the gap as a warning line and exits 0", { timeout: 120000 }, (t) => {
  const done = audited(t, GAP, { work: { profiles: { night: { specCases: "warn" } } } }, "night");
  assert.equal(done.status, 0, done.stdout + done.stderr);
  assert.match(done.stdout, /^warning: .*spec-fixture\.md.*section "## Use cases": line \d+ has no outcome/m);
});

test("doctor --audit: specCases set on a profile wins over the default (night block, normal warn)", { timeout: 120000 }, (t) => {
  const night = audited(t, GAP, { work: { profiles: { night: { specCases: "block" } } } }, "night");
  assert.equal(night.status, 1, night.stdout + night.stderr);
  const normal = audited(t, GAP, { work: { profiles: { normal: { specCases: "warn" } } } }, "normal");
  assert.equal(normal.status, 0, normal.stdout + normal.stderr);
  assert.match(normal.stdout, /^warning: /m);
});

// ---------- Test plan 8: the check's cheap gate (lintFile, staged lint) reads normal's specCases

/** A project with the gap staged; the clone's active profile is `active`; → the staged lint's refusal text or null */
function stagedWith(t, { normal, active }) {
  const work = { profiles: { normal: { specCases: normal }, night: { specCases: normal === "block" ? "warn" : "block" } } };
  const p = project(t, { config: minimalConfig({ lint: { specMarker: true }, work }) });
  fs.mkdirSync(path.join(p.main, "docs", "specs"), { recursive: true });
  fs.writeFileSync(path.join(p.main, FILE), GAP);
  gitIn(p.main, "config", "--local", "trickster.work", active);
  gitIn(p.main, "add", FILE);
  return lib("scripts", "checks", "staged-lint.js").stagedLint(p.main, { err: () => {} });
}

test("lintFile: the gate uses normal's specCases, not the clone's active profile (normal blocks even when the active one warns)", { timeout: 120000 }, (t) => {
  assert.match(stagedWith(t, { normal: "block", active: "night" }), /section "## Use cases": line \d+ has no outcome/);
});

test("lintFile: normal set to warn only warns even when the clone's active profile blocks", { timeout: 120000 }, (t) => {
  assert.equal(stagedWith(t, { normal: "warn", active: "night" }), null);
});

// ---------- Test plan 9: config

test("config: specCases takes block or warn and refuses another word naming the key", { timeout: 120000 }, () => {
  const errors = (specCases) => lib("scripts", "lib", "config.js").validateConfig({ version: 9, trickster: "1.0.0", work: { profiles: { normal: { specCases } } } }).join("\n");
  for (const ok of ["block", "warn"]) assert.equal(errors(ok), "", ok);
  assert.match(errors("loose"), /specCases/);
});

test("config: a missing specCases is block for normal and night", { timeout: 120000 }, () => {
  const { profiles } = lib("scripts", "lib", "config.js").withDefaults({}).work;
  assert.deepEqual(["normal", "night"].map((name) => profiles[name].specCases), ["block", "block"]);
});

test("templates: spec v4 is Use cases and User journeys before spec v3's sections, and is the newest mark", { timeout: 120000 }, () => {
  const { TEMPLATES, SPEC_MARKS } = lib("scripts", "audit", "doc-templates.js");
  assert.deepEqual(TEMPLATES["spec v4"], ["Use cases", "User journeys", ...TEMPLATES["spec v3"]]);
  assert.equal(SPEC_MARKS.at(-1), "spec v4");
});


// ---------- Test plan 10, 11: the rule and the reviewer text

const read = (...parts) => fs.readFileSync(path.join(ROOT, ...parts), "utf8").replace(/\r\n/g, "\n");

test("rule: feature-spec shows template spec v4 with the four journey labels, draft first and the fix's Use case line", { timeout: 120000 }, () => {
  const rule = read("rules", "feature-spec.md");
  assert.match(rule, /<!-- template: spec v4 -->/);
  for (const label of ["First and daily:", "Failure and recovery:", "Another person or machine:", "Leaving and off:", "## Use cases", "## User journeys"]) assert.ok(rule.includes(label), label);
  assert.match(rule, /draft[\s\S]{0,300}Use cases|Use cases[\s\S]{0,300}draft/i);
  assert.match(rule, /^Use case:/m);
});

test("agents: spec-reviewer checks the use cases and journeys and stays within 40 lines", { timeout: 120000 }, () => {
  const reviewer = read("agents", "spec-reviewer.md");
  assert.match(reviewer, /Use cases/);
  assert.match(reviewer, /User journeys|journey/i);
  assert.ok(reviewer.replace(/\n$/, "").split("\n").length <= 40);
});
