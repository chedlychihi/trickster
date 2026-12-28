// #892 (docs/features/screen-work.md, Test plan "Journey ux-round-texts" and "Rules"): the round itself is agent work, so these tests hold
// what a text limit or a missing file can break. Each assertion is a short intent phrase, never a whole sentence. Read-only tests
// of this checkout's files; the only child is `trickster rule`, which ends before its test does.
// Choices (the spec leaves them open): the new skill file's limit is the skills' 90 lines (test/docs/phase4b-docs.test.js); the rule file
// feature-spec.md stays at 200 lines; the notice must name `ux-round.md` as one word, in backticks or not.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT } = require("../helpers/project");
const { v4Text, v4Parts } = require("../helpers/probe-spec");

const read = (...parts) => fs.readFileSync(path.join(ROOT, ...parts), "utf8").replace(/\r\n/g, "\n");
const lines = (...parts) => read(...parts).trimEnd().split("\n").length;
const flat = (text) => text.replace(/\s+/g, " ");
const ROUND = ["skills", "orchestrate", "ux-round.md"]; // #1181: it names the file of each run
const READ = ["skills", "orchestrate", "ux-read.md"], BUILT = ["skills", "orchestrate", "ux-built.md"];

test("notice.md names ux-round.md for a screen build, no longer taste ideas; the file exists, names the file of each run, and the built screen's prints as a skill file", { timeout: 120000 }, () => {
  const notice = flat(read("skills", "orchestrate", "notice.md"));
  assert.match(notice, /ux-round\.md/);
  assert.doesNotMatch(notice, /taste ideas/i);
  assert.ok(fs.existsSync(path.join(ROOT, ...ROUND)), "skills/orchestrate/ux-round.md exists");
  for (const name of ["ux-draw", "ux-read", "ux-built"]) assert.ok(read(...ROUND).includes(`\`${name}\``), name);
  const run = spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "rule", "skill:orchestrate/ux-built"], { cwd: ROOT, encoding: "utf8", windowsHide: true, timeout: 60000 });
  assert.equal(run.status, 0, run.stdout + run.stderr);
  assert.match(run.stdout, /Works:/);
});

test("ux-reviewer.md has one line per kind of run (Improve, Keep; no Findings run, #1181) and no longer options or taste ideas", { timeout: 120000 }, () => {
  const text = read("agents", "ux-reviewer.md");
  for (const phrase of ["Improve:", "Keep:"]) assert.ok(text.includes(phrase), phrase);
  assert.doesNotMatch(text, /Findings:/);
  assert.match(text, /draft read/i);
  assert.doesNotMatch(text, /2-3 (target )?options/i);
  assert.doesNotMatch(text, /-option-N/);
  assert.doesNotMatch(text, /taste ideas/i);
  assert.doesNotMatch(text, /never propose a difference/i);
});

test("the UX round's files hold the four points in order, Works, Not shown, the sources and the copy's rules", { timeout: 120000 }, () => {
  const text = [ROUND, READ, BUILT].map((parts) => read(...parts)).join("\n");
  const at = ["Finish", "Balance", "Lead", "Repetition"].map((point) => text.indexOf(point));
  assert.ok(at.every((one) => one >= 0), `the four points: ${at}`);
  assert.deepEqual([...at].sort((a, b) => a - b), at, "in the order Finish, Balance, Lead, Repetition");
  for (const phrase of ["Works:", "Not shown:", "ux-references", "Improve:", "Keep:"]) assert.ok(text.includes(phrase), phrase);
  assert.doesNotMatch(text, /Findings:/);
  assert.match(text, /different products|several products/i);
  assert.match(text, /no script/i);
  assert.match(text, /token/i);
  assert.match(text, /sample data/i);
  assert.match(text, /live link/i);
});

test("ux-built.md asks one question with Keep all first, Drop some second; no more UX round story (#1181); the first look is not asked", { timeout: 120000 }, () => {
  const text = flat(read(...BUILT));
  assert.ok(text.indexOf("Keep all") >= 0 && text.indexOf("Keep all") < text.indexOf("Drop some"), "Keep all, then Drop some");
  assert.match(text, /\(Recommended\)/);
  assert.doesNotMatch(text, /UX round: <screen>/);
  assert.match(text, /Look: first[^.]*not asked|not ask[^.]*Look: first/i);
  assert.match(flat(read("skills", "orchestrate", "modes.md")), /UX round/);
  assert.match(text, /## UX round/, "the answers go into the spec's ## UX round");
});

test("feature-build names the critique of a draft before the owner sees it, then the improvement", { timeout: 120000 }, () => {
  const text = flat(read("skills", "feature-build", "SKILL.md"));
  assert.match(text, /critique[^.]{0,80}draft|draft[^.]{0,80}critique/i);
  assert.match(text, /improve/i);
});

test("feature-spec.md says the round, not taste ideas", { timeout: 120000 }, () => {
  assert.doesNotMatch(flat(read("rules", "feature-spec.md")), /taste ideas/i);
});

test("the line limits of the agent, skill and rule files hold", { timeout: 120000 }, () => {
  for (const [file, limit] of [["agents/ux-reviewer.md", 40], ["agents/builder.md", 40], ["skills/orchestrate/notice.md", 90],
    ["skills/orchestrate/ux-round.md", 90], ["skills/orchestrate/ux-draw.md", 90], ["skills/orchestrate/ux-read.md", 90], ["skills/orchestrate/ux-built.md", 90], ["skills/orchestrate/modes.md", 90], ["skills/feature-build/SKILL.md", 90], ["rules/feature-spec.md", 200]]) {
    assert.ok(fs.existsSync(path.join(ROOT, file)), `${file} exists`);
    assert.ok(lines(...file.split("/")) <= limit, `${file}: ${lines(...file.split("/"))} lines, limit ${limit}`);
  }
});

// Rules: a spec with a `## UX round` section passes the v4 template (a guard: the section is extra, never a missing heading)
test("a spec with a ## UX round section passes the v4 template", { timeout: 120000 }, () => {
  const sections = v4Parts();
  sections.splice(sections.findIndex(([name]) => name === "Status"), 0, ["UX round", "1. Board header: crooked rows → aligned (look): kept\n2. Board rail: a second scrollbar → one (look): dropped"]);
  const text = v4Text(892, { sections });
  const { templateProblems } = require(path.join(ROOT, "scripts", "audit", "doc-templates.js"));
  assert.deepEqual(templateProblems({ "docs/specs/fixture é.md": text }).map((one) => one.text), []);
});

// #1228 Part 3: the words the gate reads
test("Part 3: ux-built.md gives the Task forms Broken and not tried, and the builder reports an App: line", { timeout: 120000 }, () => {
  for (const phrase of ["Broken:", "not tried:"]) assert.ok(read(...BUILT).includes(phrase), phrase);
  assert.match(read("agents", "builder.md"), /App: /);
});
