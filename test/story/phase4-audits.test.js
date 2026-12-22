// Split of phase4-tests-first.test.js (#634, 260-line limit): phase4-audits.
// Phase 4a (docs/specs/trickster.md, Order 4): the job card and its tests-first gate (a card or brief refused without
// the story's tests-written fact), the coordinator, the orchestration check, batch lines, the hooks agents-status,
// guided-collab, welcome and pr-format, the audits (doc sizes, doc templates, near copies, baseline) and overrides of
// core agents, skills and rules (Spec values, "Overrides"; the Rules unit test). Pure rules are tested on values, the
// CLI and the hooks on a throwaway git project in a folder with spaces and non-ASCII letters.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, PIN, project, minimalConfig, gitIn } = require("../helpers/project");

const lib = (...parts) => require(path.join(ROOT, "scripts", ...parts)); // inside each test: one missing module fails its tests only
const CLI = path.join(ROOT, "bin", "trickster.js");
const run = (cwd, args, env = {}) => spawnSync(process.execPath, [CLI, ...args], { cwd, encoding: "utf8", windowsHide: true, env: { ...process.env, ...env } });
const story = (cwd, args, env) => run(cwd, ["story", ...args], env);
const hook = (name, input, env = {}) => spawnSync(process.execPath, [path.join(ROOT, "scripts", "hooks", `${name}.js`)], { input: JSON.stringify(input), cwd: input.cwd, encoding: "utf8", windowsHide: true, env: { ...process.env, CLAUDE_PROJECT_DIR: input.cwd, ...env } });
const NOW = Date.parse("2026-11-24T10:00:00.000Z");
const HOUR = 3600000;
// The first project's words and its owner's folders, spelled in pieces (test/unit/phase1-hooks.test.js does the same)
const GNG_WORDS = new RegExp([["\\bg", "ng\\b"], ["dis", "cord"], ["\\bw", "ow\\b"], ["gui", "ld"], ["chi", "hi"], ["desk", "top[\\\\/]"], ["\\bra", "id\\b"], ["myth", "ic"]].map((parts) => parts.join("")).join("|"), "i");

const CARD = `## Problem
The cart page is missing.

## Files
- \`src/cart.js\`

## Build
- The cart total in \`src/cart.js\`

## Tests
- \`test/cart.test.js\`: the total of two items

## Spec values
- \`docs/specs/cart.md\`: "Total" in bold

## Don't touch
- \`src/core/\`

## Done
- \`test/cart.test.js\` passes

## You'd accept when
- the total shows
`;

function writeFile(dir, name, text) {
  const file = path.join(dir, name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
  return file;
}

/** The full chain has started on every story of the project (a test-writer ran): the tests-first gate holds a card then (#438 Fix 6: the small route is the default) */
function startChain(main) {
  for (let id = 1; id < 20; id += 1) {
    const done = story(main, ["fact", String(id), "agent-started", "--force", "test setup: the full chain has started", "--by", "test-writer", "--data", JSON.stringify({ role: "test-writer" })]);
    if (done.status !== 0) break;
  }
}

/** A project with one story of each kind given (1, 2, …) and a card file in its folder */
function withStories(t, kinds, config) {
  const where = project(t, config ? { config } : undefined);
  for (const kind of kinds) assert.equal(story(where.main, ["add", `A ${kind} story`, "--kind", kind]).status, 0);
  return { ...where, card: writeFile(where.dir, "card.md", CARD) };
}
const testsWritten = (cwd, id, branch = "feature/x") => story(cwd, ["fact", String(id), "tests-written", "--force", "test setup: no tool wrote it", "--by", "test-writer", "--data", JSON.stringify({ branch, commit: "abc1234", failing: 3 })]);


// ---------- the audits

test("doc sizes: a doc may not grow past its baseline plus slack, a new doc is capped, the baseline only goes down", () => {
  const { docSize, docProblems, nextDocBaseline, NEW_DOC_MAX } = lib("audit", "doc-sizes.js");
  assert.equal(docSize("a\r\nb"), 3);
  assert.deepEqual(docProblems({ "docs/a.md": 1200 }, { "docs/a.md": 1000 }), []);
  assert.match(docProblems({ "docs/a.md": 1500 }, { "docs/a.md": 1000 })[0].text, /500 bytes over its baseline 1000/);
  assert.match(docProblems({ "docs/new.md": NEW_DOC_MAX + 1 }, {})[0].text, /new doc over/);
  assert.match(docProblems({ "CLAUDE.md": 9000 }, { "CLAUDE.md": 9000 })[0].text, /read by every session/);
  assert.deepEqual(nextDocBaseline({ "docs/a.md": 900, "docs/b.md": 50 }, { "docs/a.md": 1000, "docs/gone.md": 5 }), { "docs/a.md": 900, "docs/b.md": 50 });
  assert.deepEqual(nextDocBaseline({ "docs/a.md": 1100 }, { "docs/a.md": 1000 }), { "docs/a.md": 1000 });
});

test("doc templates: a marked doc has its template's headings in order; the project's own templates count", () => {
  const { templateProblems } = lib("audit", "doc-templates.js");
  const templates = { spec: ["Spec values", "Test plan", "Status"], "module-note": ["What it does", "Tests"] };
  assert.deepEqual(templateProblems({ "docs/specs/a.md": "<!-- template: spec -->\n## Spec values\n## Test plan\n## Status\n" }, templates), []);
  assert.match(templateProblems({ "docs/specs/b.md": "<!-- template: spec -->\n## Test plan\n## Spec values\n## Status\n" }, templates)[0].text, /"## Test plan" is out of order/);
  assert.match(templateProblems({ "docs/c.md": "<!-- template: module-note -->\n## What it does\n" }, templates)[0].text, /"## Tests" is missing/);
  assert.match(templateProblems({ "docs/d.md": "<!-- template: nope -->\n" }, templates)[0].text, /unknown template "nope"/);
  assert.deepEqual(templateProblems({ "docs/e.md": "## Anything\n" }, templates), []);
});

test("near copies: a function of 15+ lines matching one in another file is named; the same file is left alone", () => {
  const { findNearCopies, describe } = lib("audit", "near-copies.js");
  const body = (name, word) => `function ${name}(items) {\n${Array.from({ length: 16 }, (_, at) => `  const ${word}${at} = items[${at}] + ${at};`).join("\n")}\n  return items;\n}\n`;
  const copies = findNearCopies([{ file: "src/a.js", text: body("total", "x") }, { file: "src/b.js", text: body("sum", "y") }]);
  assert.equal(copies.length, 1);
  assert.match(describe(copies[0]), /sum \(line 1\) is a near copy of src\/a\.js:total/);
  assert.deepEqual(findNearCopies([{ file: "src/a.js", text: body("total", "x") + body("sum", "y") }]), []);
});

test("baseline + doctor --audit: problems named and exit 1; --update-baseline records the sizes, then it is clean", (t) => {
  const { main } = project(t, { config: minimalConfig({ runtime: { scanRoots: ["src"] } }) });
  writeFile(main, "docs/rules/a.md", "x".repeat(100));
  writeFile(main, "docs/specs/s.md", "<!-- template: spec -->\n## Status\n");
  const first = run(main, ["doctor", "--audit"]);
  assert.equal(first.status, 1, first.stdout);
  assert.match(first.stdout, /docs\/specs\/s\.md: template spec: section "## Spec values" is missing/);
  writeFile(main, "docs/specs/s.md", "<!-- template: spec -->\n## Spec values\n## Test plan\n## Status\n");
  assert.equal(run(main, ["doctor", "--audit", "--update-baseline"]).status, 0);
  const { read } = lib("audit", "baseline.js");
  assert.equal(read("docSizes", main)["docs/rules/a.md"], 100);
  writeFile(main, "docs/rules/a.md", "x".repeat(2000));
  const grown = run(main, ["doctor", "--audit"]);
  assert.equal(grown.status, 1);
  assert.match(grown.stdout, /docs\/rules\/a\.md: 1900 bytes over its baseline 100/);
});

// ---------- the doc line limit (docs/specs/ship-merge.md, Spec values "Doc line limit")

const docLines = (count, end = "\n") => `${Array.from({ length: count }, (_, at) => `line ${at}`).join(end)}${end}`;
const tracked = (p, files) => { for (const [name, text] of Object.entries(files)) writeFile(p.main, name, text); p.git("add", "-A"); p.git("commit", "-qm", "docs"); };

test("doc line limit: a tracked doc over 800 lines (CRLF or LF) is a finding naming file and count; 800 is clean; unmeasured places are left alone", (t) => {
  const p = project(t, { config: minimalConfig() });
  tracked(p, { "docs/specs/lf.md": docLines(801), "docs/specs/crlf.md": docLines(801, "\r\n"), "docs/specs/edge.md": docLines(800),
    "skills/x/SKILL.md": docLines(801), "src/big.md": docLines(801), "CHANGELOG.md": docLines(801) });
  writeFile(p.main, "docs/specs/untracked.md", docLines(801)); // not in git ls-files
  const done = run(p.main, ["doctor", "--audit"]);
  assert.match(done.stdout, /docs\/specs\/lf\.md: 801 lines, over the 800-line limit: move a section to its own file and leave a one-line pointer/);
  assert.match(done.stdout, /docs\/specs\/crlf\.md: 801 lines, over the 800-line limit/, "a CRLF counts as one end");
  assert.match(done.stdout, /skills\/x\/SKILL\.md: 801 lines/);
  for (const name of ["edge.md", "untracked.md", "src/big.md", "CHANGELOG.md"]) assert.doesNotMatch(done.stdout, new RegExp(`${name.replace(".", "\\.")}: \\d+ lines`), name);
});

test("doc line limit: a path in audit.longDocsExempt is not measured, another long doc still is", (t) => {
  const p = project(t, { config: minimalConfig({ audit: { longDocsExempt: ["docs/specs/exempt.md"] } }) });
  tracked(p, { "docs/specs/exempt.md": docLines(801), "docs/specs/other.md": docLines(801) });
  const done = run(p.main, ["doctor", "--audit"]);
  assert.match(done.stdout, /docs\/specs\/other\.md: 801 lines/);
  assert.doesNotMatch(done.stdout, /exempt\.md: \d+ lines/);
});

test("doc line limit: audit.longDocsExempt must be a list of strings, the refusal naming the key; the list is accepted", () => {
  const { validateConfig } = lib("lib", "config.js");
  const config = (exempt) => ({ version: 1, trickster: PIN, audit: { longDocsExempt: exempt } });
  assert.deepEqual(validateConfig(config(["CHANGELOG.md", "docs/a.md"])), []);
  assert.match(validateConfig(config("CHANGELOG.md")).join("\n"), /audit\.longDocsExempt/);
  assert.match(validateConfig(config(["a.md", 7])).join("\n"), /audit\.longDocsExempt\[1\]/);
});

test("doc line limit: no migration step rewrites a config that lacks the key (the default applies)", () => {
  const { MIGRATIONS, REPAIRS } = lib("lib", "migrations.js");
  const raw = { version: 1, trickster: PIN, lanes: [{ name: "a", command: "x", files: ["**"] }] };
  for (const step of [...MIGRATIONS, ...REPAIRS]) if (step.config && step.to !== 15 /* #846 swaps the pin for channel and minVersion */) { const { heavySlots, prGate, ...rest } = step.config(structuredClone(raw)); assert.deepEqual(rest, raw); assert.deepEqual(Object.keys(prGate ?? {}).filter((key) => key !== "profiles"), []); } // the `to: 9` step adds prGate.profiles (#641); the `to: 8` step adds `heavySlots` beside lanes (#438 Fix 9a), never the audit key
});

test("doc line limit: this repository's measured docs are all at most 800 lines", () => {
  const listed = require("node:child_process").execFileSync("git", ["ls-files", "-z"], { cwd: ROOT, encoding: "utf8" }).split("\0").filter(Boolean);
  const measured = listed.filter((file) => /\.md$/.test(file) && /^(docs|skills|rules|agents)\/|^(README|CLAUDE|AGENTS)\.md$/.test(file) && file !== "CHANGELOG.md");
  const long = measured.map((file) => [file, fs.readFileSync(path.join(ROOT, file), "utf8").split(/\r?\n/).length - 1]).filter(([, count]) => count > 800);
  assert.deepEqual(long, []);
});

// ---------- overrides (Spec values, "Overrides"; the Rules unit test)

test("overrides: a project agent, skill or rule with a core name wins; a safety gate, an unknown name or a missing file refused, named", (t) => {
  const { loadOverrides, resolve, GATES } = lib("lib", "overrides.js");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster ovr é "));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const core = path.join(dir, "core");
  writeFile(core, "agents/builder.md", "core builder");
  writeFile(core, "skills/hotfix/SKILL.md", "core hotfix");
  writeFile(core, "rules/no-shortcuts.md", "core rule");
  const root = path.join(dir, "project");
  for (const file of [".claude/agents/builder.md", ".claude/skills/hotfix/SKILL.md", "docs/rules/no-shortcuts.md", "docs/rules/tests-first.md"]) writeFile(root, file, "project's");
  const extensions = [
    { kind: "override", replaces: "agent:builder", file: ".claude/agents/builder.md" },
    { kind: "override", replaces: "skill:hotfix", file: ".claude/skills/hotfix/SKILL.md" },
    { kind: "override", replaces: "rule:no-shortcuts", file: "docs/rules/no-shortcuts.md" },
    { kind: "override", replaces: "rule:tests-first", file: "docs/rules/tests-first.md" },
    { kind: "override", replaces: "skill:nothing", file: ".claude/skills/hotfix/SKILL.md" },
    { kind: "override", replaces: "agent:builder", file: ".claude/agents/builder.md" },
    { kind: "override", replaces: "rule:no-shortcuts", file: "docs/rules/gone.md" },
  ];
  const loaded = loadOverrides(root, { extensions }, { coreRoot: core });
  assert.deepEqual(loaded.active.map((one) => `${one.kind}:${one.name}`), ["agent:builder", "skill:hotfix", "rule:no-shortcuts"]);
  assert.ok(GATES.includes("tests-first") && GATES.includes("merge-gate") && GATES.includes("protected-branches"));
  assert.deepEqual(loaded.refused.map((one) => one.replaces), ["rule:tests-first", "skill:nothing", "agent:builder", "rule:no-shortcuts"]);
  assert.match(loaded.refused[0].why, /safety gate/);
  assert.match(loaded.refused[1].why, /no core skill nothing/);
  assert.match(loaded.refused[2].why, /twice/);
  assert.match(loaded.refused[3].why, /no file/);
  assert.equal(resolve(root, { extensions }, "skill", "hotfix", { coreRoot: core }), path.join(root, ".claude/skills/hotfix/SKILL.md"));
  assert.equal(resolve(root, { extensions: [] }, "skill", "hotfix", { coreRoot: core }), path.join(core, "skills/hotfix/SKILL.md"));
  assert.equal(resolve(root, { extensions }, "rule", "tests-first", { coreRoot: core }), null, "no core rule of that name, and the override refused");
});

test("overrides: doctor lists each with the core version it replaced; an override of a safety gate is named and the core gate still runs", (t) => {
  const config = minimalConfig({ extensions: [
    { kind: "override", replaces: "skill:orchestrate", file: ".claude/skills/orchestrate/SKILL.md" },
    { kind: "override", replaces: "rule:tests-first", file: "docs/rules/tests-first.md" },
  ] });
  const { main, card } = withStories(t, ["feature"], config);
  startChain(main);
  writeFile(main, ".claude/skills/orchestrate/SKILL.md", "---\nname: orchestrate\ndescription: our own\n---\nOurs.\n");
  writeFile(main, "docs/rules/tests-first.md", "Tests whenever.\n");
  const doctor = run(main, ["doctor"]);
  assert.equal(doctor.status, 1, "a refused override is a problem");
  assert.match(doctor.stdout, new RegExp(`override skill:orchestrate: \\.claude/skills/orchestrate/SKILL\\.md replaces trickster ${PIN.replace(/\./g, "\\.")} skills/orchestrate/SKILL\\.md \\(sha256 [0-9a-f]{12}\\)`));
  assert.match(doctor.stdout, /problem: override rule:tests-first refused: tests-first is a safety gate/);
  assert.equal(story(main, ["card", "save", "1", card]).status, 1, "the core tests-first gate still refuses the card");
});

test("trickster rule: the project's override when one is active, else the core rule; an unknown rule named", (t) => {
  const config = minimalConfig({ extensions: [{ kind: "override", replaces: "skill:orchestrate", file: ".claude/skills/o/SKILL.md" }] });
  const { main } = project(t, { config });
  writeFile(main, ".claude/skills/o/SKILL.md", "Our orchestrate.\n");
  const shown = run(main, ["rule", "skill:orchestrate"]);
  assert.equal(shown.status, 0, shown.stderr);
  assert.equal(shown.stdout.trim(), "Our orchestrate.");
  const core = run(main, ["rule", "skill:orchestrate/job-card"]);
  assert.equal(core.status, 0, core.stderr);
  assert.match(core.stdout, /## Rules for this job/);
  assert.match(run(main, ["rule", "rule:nothing"]).stderr, /no core rule nothing/);
});


test("doc sizes: over a baseline the text says raise the number first, else shorten; the other two texts stay", { timeout: 120000 }, () => {
  const { docProblems, NEW_DOC_MAX } = lib("audit", "doc-sizes.js");
  const how = "shorten it (one rule per line, history in git, link the rule's home)";
  assert.ok(docProblems({ "docs/new.md": NEW_DOC_MAX + 1 }, {})[0].text.endsWith(`split it or ${how}`));
  assert.match(docProblems({ "CLAUDE.md": 9000 }, {})[0].text, /8 KB at most; move details to the doc its line links$/);
  const over = docProblems({ "docs/a.md": 1500 }, { "docs/a.md": 1000 })[0].text;
  assert.ok(over.includes(`a correction: raise its number in .trickster-baselines/doc-sizes.json first and say why in the PR; else ${how}`), over);
});
