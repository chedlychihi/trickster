// Screen targets in one sitting, part 1a (docs/features/screen-work.md, Test plan "Docs and this repository"):
// this repository's own config and .gitignore. Later parts add the rule, agent and skill text checks here.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { tryGit, ROOT } = require("../helpers/project");

test("this repository: trickster.config.json has ui.files set for the dashboard", () => {
  const config = JSON.parse(fs.readFileSync(path.join(ROOT, "trickster.config.json"), "utf8"));
  assert.ok(Array.isArray(config.ui?.files) && config.ui.files.length > 0, "ui.files is set"); // its content is scanned against the markup files in test/unit/dashboard-ports.test.js (#1065)
});

test("this repository: .gitignore ignores docs/references/<name>/ pictures", () => {
  const ran = tryGit(ROOT, "check-ignore", "-q", "--no-index", "--", "docs/references/figma/board-1.png");
  assert.equal(ran.status, 0, "git check-ignore: docs/references/*/ is not in .gitignore");
});

const read = (file) => fs.readFileSync(path.join(ROOT, file), "utf8").replace(/\r\n?/g, "\n");

test("this repo's taste file holds the template headings and seeded lines of the line shape", () => {
  const file = "docs/rules/taste.md";
  assert.ok(fs.existsSync(path.join(ROOT, file)), `${file} exists`);
  assert.deepEqual(read(file).split("\n").filter((line) => /^## /.test(line)), ["## Who writes", "## Lines"], "the template's headings");
  const entries = read(file).split("## Lines")[1].split("\n").filter((line) => /^- /.test(line));
  assert.ok(entries.length >= 8, `${entries.length} seeded lines`);
  for (const entry of entries) assert.match(entry, /^- \d\d-\d\d · [^·]+ · [^·]+ · (instead of|over) \S/, entry);
  assert.match(entries.join("\n"), /3 rough looks/i, "the #342 pick, now 3 rough looks (#1187)");
  assert.match(entries.join("\n"), /Dashboard/);
});

test("this repo loads the screens rule on its dashboard files", () => {
  const text = read(".claude/rules/screens.md");
  assert.match(text, /^---\npaths:\n(?:\s+- .*\n)*\s+- "?scripts\/dashboard\/\*\*"?\n(?:\s+- .*\n)*---\n/);
  assert.match(text, /trickster rule rule:screens/);
});
