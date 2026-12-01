const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const { MIGRATIONS } = require("../scripts/lib/migrations");

test("this repo's trickster.config.json is at the newest config format", { timeout: 20000 }, () => {
  const config = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "trickster.config.json"), "utf8"));
  const newest = Math.max(...MIGRATIONS.filter((one) => one.config).map((one) => one.to));
  assert.strictEqual(config.version, newest, "run the new migration step on trickster.config.json in the same PR");
});
