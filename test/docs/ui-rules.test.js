const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT } = require("../helpers/project");

// Story #364 (docs/specs/ui-rules.md, Test plan): the UI rules a project's screen agents read, the taste file, the
// path rule and the ux-reviewer's picture check. Read-only tests of this checkout's files; no temp folder, no server.

// The first project's words, spelled in pieces (as test/docs/phase4b-docs.test.js does)
const FIRST_PROJECT = new RegExp([["\\bg", "ng\\b"], ["qa", "-reports"], ["pri", "sma"], ["dis", "cord"], ["gui", "ld"], ["\\bb", "ot\\b"], ["\\bw", "ow\\b"],
  ["war", "craft"], ["todos", "\\.js"], ["chi", "hi"], ["\\bmyth", "ic"], ["sat", "ori"]].map((parts) => parts.join("")).join("|"), "i");
const PERSONAL = /[A-Za-z]:[\\/]+Users[\\/]+\w|\/home\/\w|\bDesk[t]op\b/;

const read = (file) => fs.readFileSync(path.join(ROOT, file), "utf8").replace(/\r\n?/g, "\n");
const lines = (file) => read(file).split("\n");
const headings = (file) => lines(file).filter((line) => /^## /.test(line)).map((line) => line.slice(3));

const RULE_HEADINGS = {
  "web-design": ["Direction", "What a page says", "The system", "Banned", "States", "Screenshots", "A redesign"],
  "ux-references": ["Line", "Settings panel", "List", "Dashboard page"],
  "visual-templates": ["Draft: two good choices", "Showing screens", "What approved screens share", "Approved screens"],
  screens: ["Before a screen", "Load it on screen files"],
  taste: ["Who writes", "Line", "Lines"],
};
const RULES = Object.keys(RULE_HEADINGS);

test("each UI rule ships in rules/ with its headings and at most 150 lines", () => {
  for (const name of RULES) {
    const file = `rules/${name}.md`;
    assert.ok(fs.existsSync(path.join(ROOT, file)), `${file} exists`);
    assert.match(read(file), /^# \S/, `${file} starts with a heading`);
    assert.deepEqual(headings(file), RULE_HEADINGS[name], `${file}: its headings`);
    assert.ok(lines(file).length <= 150, `${file}: ${lines(file).length} lines`);
  }
});

test("no UI rule names a first-project word or a personal path", () => {
  for (const name of RULES) {
    const file = `rules/${name}.md`;
    assert.ok(fs.existsSync(path.join(ROOT, file)), `${file} exists`);
    assert.doesNotMatch(read(file), FIRST_PROJECT, file);
    assert.doesNotMatch(read(file), PERSONAL, file);
  }
});

test("trickster rule prints each UI rule from the core", () => {
  for (const name of RULES) {
    const out = spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "rule", `rule:${name}`], { cwd: ROOT, encoding: "utf8", windowsHide: true, timeout: 60000 });
    assert.equal(out.status, 0, `rule:${name}: ${out.stderr}`);
    assert.match(out.stdout, /^# \S/, `rule:${name} prints the rule`);
  }
});

test("the taste template names the line shape and holds no line", () => {
  const text = read("rules/taste.md");
  assert.match(text, /date · screen · what they chose · instead of what/);
  assert.match(text, /docs\/rules\/taste\.md/);
  assert.doesNotMatch(text.split("## Lines")[1] || "x", /^- /m, "the template's Lines section is empty");
});

test("the screens rule names the other rules, the taste file, drawing first and the path-rule stub", () => {
  const text = read("rules/screens.md");
  for (const name of ["web-design", "visual-templates"]) assert.match(text, new RegExp(`rule:${name}|rules/${name}`), name);
  assert.match(text, /docs\/rules\/taste\.md/);
  assert.match(text, /\bdraw/i);
  assert.match(text, /paths:/);
  assert.match(text, /ui\.files/);
  assert.match(text, /trickster rule rule:screens/);
});

// #404 (docs/specs/dashboard-plan.md, "Rule `screens`"): a screen spec lists every feature it keeps, moves or drops.
test("the screens rule asks every screen spec for its feature keep-list, drops seen by the owner", () => {
  const before = read("rules/screens.md").split("## Before a screen")[1].split("\n## ")[0].replace(/\s+/g, " ");
  assert.match(before, /keep-list/, "no keep-list step");
  assert.match(before, /kept, moved or dropped/);
  assert.match(before, /drop names its reason and the owner sees it/);
});

test("the visual-templates rule asks for 2 good choices and keeps the approved list in the project", () => {
  const text = read("rules/visual-templates.md");
  assert.match(text, /2 good (design )?choices/i);
  assert.match(text, /never 3/i);
  assert.match(text, /docs\/rules\/approved-screens\.md/);
});

test("the ux-references rule names its line shape and one kind per screen sort", () => {
  assert.match(read("rules/ux-references.md"), /pattern · tool · link · YYYY-MM-DD · where it is used/);
});

test("ux-reviewer reads the four rules and the taste file", () => {
  const text = read("agents/ux-reviewer.md");
  for (const name of ["screens", "web-design", "ux-references", "visual-templates"]) assert.match(text, new RegExp(`rule:${name}`), name);
  assert.match(text, /docs\/rules\/taste\.md/);
  assert.doesNotMatch(text, /team playbook's taste lines/, "the taste lines moved to the taste file");
});

test("builder and test-writer read the screens rule and the taste file on a screen change", () => {
  for (const name of ["builder", "test-writer"]) {
    const text = read(`agents/${name}.md`);
    assert.match(text, /rule:screens/, name);
    assert.match(text, /docs\/rules\/taste\.md/, name);
    assert.ok(lines(`agents/${name}.md`).length <= 40, `${name} stays at 40 lines`);
  }
});

test("ux-reviewer's picture check compares result and target by region and names both verdict lines", () => {
  const text = read("agents/ux-reviewer.md");
  assert.match(text, /Picture check/);
  assert.match(text, /region/i);
  assert.match(text, /trickster shot/);
  assert.match(text, /Picture check: MATCHES/);
  assert.match(text, /Picture check: CHANGES <n>/);
  assert.match(text, /back to the builder/i);
  assert.match(text, /before the (owner's|user's) (look|Look)/);
  assert.ok(lines("agents/ux-reviewer.md").length <= 40, "ux-reviewer stays at 40 lines");
});

test("orchestrate sends a screen build through the picture check before the look, and taste lines to the taste file", () => {
  const notice = read("skills/orchestrate/notice.md");
  assert.match(notice, /picture check/i);
  assert.ok(notice.search(/picture check/i) < notice.search(/`ui\.lookStep`/), "the picture check comes before the user's look");
  assert.match(read("skills/orchestrate/batch.md"), /Taste:[^\n]*docs\/rules\/taste\.md/);
});

test("this repo's taste file holds the template headings and seeded lines of the line shape", () => {
  const file = "docs/rules/taste.md";
  assert.ok(fs.existsSync(path.join(ROOT, file)), `${file} exists`);
  assert.deepEqual(headings(file), RULE_HEADINGS.taste.filter((name) => name !== "Line"), "the template's headings");
  const entries = read(file).split("## Lines")[1].split("\n").filter((line) => /^- /.test(line));
  assert.ok(entries.length >= 8, `${entries.length} seeded lines`);
  for (const entry of entries) assert.match(entry, /^- \d\d-\d\d · [^·]+ · [^·]+ · (instead of|over) \S/, entry);
  assert.match(entries.join("\n"), /2 (good )?(design )?choices/, "the #342 pick of 2 choices");
  assert.match(entries.join("\n"), /Dashboard/);
});

test("this repo loads the screens rule on its dashboard files", () => {
  const text = read(".claude/rules/screens.md");
  assert.match(text, /^---\npaths:\n(?:\s+- .*\n)*\s+- "?scripts\/dashboard\/\*\*"?\n(?:\s+- .*\n)*---\n/);
  assert.match(text, /trickster rule rule:screens/);
});

test("parity rows 345 to 347 are done and name their rule file", () => {
  const rows = read("docs/parity.md").split("\n");
  for (const [key, rule] of [["Taste (the owner", "rules/taste.md"], ["UX references per screen kind", "rules/ux-references.md"], ["Web design (pages", "rules/web-design.md"]]) {
    const row = rows.find((line) => line.startsWith(`| ${key}`));
    assert.ok(row, key);
    assert.match(row, /\| done /, `${key}: done`);
    assert.ok(row.includes(rule), `${key}: names ${rule}`);
  }
  assert.match(rows.find((line) => line.startsWith("| Application rules:")), /rules\/screens\.md/);
});

test("the docs lane runs this test file and names it", () => {
  const raw = JSON.parse(read("trickster.config.json")).lanes.find((one) => one.name === "docs");
  const lane = require("../../scripts/lanes/globs").expandLane(ROOT, raw);
  assert.ok(lane.command.split(" ").includes("test/docs/ui-rules.test.js"), "in the lane command");
  assert.ok(lane.files.includes("test/docs/ui-rules.test.js"), "in the lane files");
});
