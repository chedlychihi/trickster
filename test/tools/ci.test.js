// trickster's own CI (owner 02-12: the repo is public, Actions minutes are free): the workflow runs on every PR and
// by hand, on Ubuntu and Windows, Node 22, no secrets; a new run cancels the one it replaces. The local merge gate
// still decides until #445 (CLAUDE.md, "Checks and CI minutes").
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "..", "..");
const FILE = path.join(ROOT, ".github", "workflows", "test.yml");

test("the CI workflow runs npm test on every PR and by hand, on Ubuntu and Windows, Node 22, no secrets", () => {
  assert.ok(fs.existsSync(FILE), "no .github/workflows/test.yml");
  const yml = fs.readFileSync(FILE, "utf8");
  assert.match(yml, /^\s*pull_request:/m, "every PR runs CI");
  assert.match(yml, /^\s*workflow_dispatch:/m);
  assert.doesNotMatch(yml, /pull_request_target|^\s*(push|schedule):/m, "never pull_request_target: a PR's code never gets the base's token");
  assert.match(yml, /os:\s*\[\s*ubuntu-latest,\s*windows-latest\s*\]/);
  assert.match(yml, /fail-fast:\s*false/, "both systems report");
  assert.match(yml, /persist-credentials:\s*false/, "the checkout keeps no token for later steps");
  assert.doesNotMatch(fs.readFileSync(path.join(ROOT, "README.md"), "utf8"), /runs only by hand/, "README follows the workflow");
  assert.match(yml, /runs-on:\s*\$\{\{\s*matrix\.os\s*\}\}/);
  assert.match(yml, /node-version:\s*["']?22["']?/);
  assert.match(yml, /run:\s*npm test/);
  assert.doesNotMatch(yml, /secrets\./, "no secrets");
  assert.match(yml, /permissions:\s*\r?\n\s*contents:\s*read/, "read-only token");
});

test("a new run cancels the one it replaces", () => {
  const yml = fs.readFileSync(FILE, "utf8");
  assert.match(yml, /concurrency:\s*\r?\n\s*group:.*github\.ref[\s\S]*cancel-in-progress:\s*true/);
});

test("a stuck test or job cannot burn hours: a per-test timeout in npm test, a job timeout in CI", () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
  assert.match(pkg.scripts.test, /--test-timeout=\d+/);
  assert.match(pkg.scripts["test:tools"], /--test-timeout=300000/);
  assert.match(fs.readFileSync(FILE, "utf8"), /timeout-minutes:\s*\d+/);
});

test("the temp project's cleanup never throws: a folder Windows still holds is left, later cleanups still run", (t) => {
  const { project } = require("../helpers/project");
  const after = [];
  const fake = { after: (fn) => after.push(fn) };
  const rm = fs.rmSync;
  t.after(() => { fs.rmSync = rm; });
  const p = project(fake);
  fs.rmSync = (target, ...rest) => { if (target === p.dir) throw Object.assign(new Error("EBUSY: resource busy or locked"), { code: "EBUSY" }); return rm(target, ...rest); };
  for (const fn of after) assert.doesNotThrow(() => fn());
  fs.rmSync = rm;
  rm(p.dir, { recursive: true, force: true });
});

test("the source fixture cleanup retries and never throws when Windows holds its folder", (t) => {
  const after = [];
  const p = require("../helpers/source").sourceRepo({ after: (fn) => after.push(fn) });
  const rm = fs.rmSync;
  t.after(() => { fs.rmSync = rm; rm(p.dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); });
  let options;
  fs.rmSync = (target, opts) => {
    if (fs.realpathSync.native(target) !== fs.realpathSync.native(p.dir)) return rm(target, opts);
    options = opts;
    throw Object.assign(new Error("folder held"), { code: "EBUSY" });
  };
  for (const fn of after) assert.doesNotThrow(fn);
  assert.equal(options.maxRetries, 10);
  assert.equal(options.retryDelay, 200);
});

test("every action is pinned to a full commit SHA, its version in a comment", () => {
  const uses = fs.readFileSync(FILE, "utf8").split(/\r?\n/).filter((line) => /^\s*-?\s*uses:/.test(line));
  assert.ok(uses.length >= 2);
  for (const line of uses) assert.match(line, /uses:\s*[\w-]+\/[\w-]+@[0-9a-f]{40}\s+#\s*v\d+/, line);
});

test("CLAUDE.md for developing trickster: under the 8 KB cap, naming the local gate and CI on every PR", () => {
  const file = path.join(ROOT, "CLAUDE.md");
  assert.ok(fs.existsSync(file), "no CLAUDE.md");
  const text = fs.readFileSync(file, "utf8");
  assert.ok(Buffer.byteLength(text) <= 8 * 1024, "CLAUDE.md is read by every session");
  assert.match(text, /8\.3 short path/);
  assert.match(text, /Ubuntu and Windows on every PR/);
  assert.match(text, /Tests first/);
});
