// This repository's own config keeps its lint settings. Its format number may stay behind for good
// (docs/specs/update-keeps-shared-file.md): an update writes the file only when a setting is replaced.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

test("this repo keeps both lint settings on, once its config is at format 10 (#760)", { timeout: 20000 }, () => {
  const config = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "trickster.config.json"), "utf8"));
  if (config.version >= 10) assert.deepStrictEqual(config.lint, { maxLines: 260, specMarker: true });
});

test("this repo's test groups split by measured time: none sets a fixed number (docs/specs/even-test-groups.md, value 9)", { timeout: 20000 }, () => {
  const config = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "trickster.config.json"), "utf8"));
  assert.deepStrictEqual(config.lanes.filter((lane) => "parts" in lane).map((lane) => lane.name), []);
});
