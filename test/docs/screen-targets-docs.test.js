// Screen targets in one sitting, part 1a (docs/specs/screen-targets-values.md, Test plan "Docs and this repository"):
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
