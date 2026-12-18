// #910 (docs/specs/docs-size-check.md, value 4): this repository sets docs.homes in its own trickster.config.json.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT } = require("../helpers/project");

test("this repository's config names the nine known doc places", { timeout: 120000 }, () => {
  const config = JSON.parse(fs.readFileSync(path.join(ROOT, "trickster.config.json"), "utf8"));
  assert.deepEqual(config.docs?.homes, ["docs/specs", "docs/features", "docs/rules", "docs/changes", "docs/references", "docs/templates", "rules", "skills", "agents"]);
});
