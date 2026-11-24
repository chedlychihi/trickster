// trickster's own CI (the owner, 24-11: GitHub's free CI): `npm test` on pull requests and pushes to main, on Windows
// and Ubuntu, Node 22, no secrets.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const FILE = path.join(__dirname, "..", "..", ".github", "workflows", "test.yml");

test("the CI workflow runs npm test on PRs and pushes to main, Windows and Ubuntu, Node 22, no secrets", () => {
  assert.ok(fs.existsSync(FILE), "no .github/workflows/test.yml");
  const yml = fs.readFileSync(FILE, "utf8");
  assert.match(yml, /^\s*pull_request:/m);
  assert.match(yml, /^\s*push:\s*\r?\n\s*branches:\s*\[\s*main\s*\]/m);
  assert.match(yml, /windows-latest/);
  assert.match(yml, /ubuntu-latest/);
  assert.match(yml, /node-version:\s*["']?22["']?/);
  assert.match(yml, /run:\s*npm test/);
  assert.doesNotMatch(yml, /secrets\./, "no secrets");
  assert.match(yml, /permissions:\s*\r?\n\s*contents:\s*read/, "read-only token");
});
