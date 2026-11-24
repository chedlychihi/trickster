// trickster's own CI (the owner, 24-11: Actions minutes on a private repo are limited, Windows counts double):
// `npm test` on pull requests only, Ubuntu only, Node 22, no secrets; documentation changes skip it and a new push cancels
// the run it replaces. Windows is the local gate (CLAUDE.md, "Checks and CI minutes").
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "..", "..");
const FILE = path.join(ROOT, ".github", "workflows", "test.yml");

test("the CI workflow runs npm test on pull requests only, Ubuntu only, Node 22, no secrets", () => {
  assert.ok(fs.existsSync(FILE), "no .github/workflows/test.yml");
  const yml = fs.readFileSync(FILE, "utf8");
  assert.match(yml, /^\s*pull_request:/m);
  assert.doesNotMatch(yml, /^\s*push:/m, "a merge to main runs nothing (the PR already ran)");
  assert.doesNotMatch(yml, /windows-latest|macos-latest/, "Windows is the local gate");
  assert.match(yml, /runs-on:\s*ubuntu-latest/);
  assert.match(yml, /node-version:\s*["']?22["']?/);
  assert.match(yml, /run:\s*npm test/);
  assert.doesNotMatch(yml, /secrets\./, "no secrets");
  assert.match(yml, /permissions:\s*\r?\n\s*contents:\s*read/, "read-only token");
});

test("only docs/**, README.md and CLAUDE.md skip CI; product Markdown runs it; a new push cancels the old run", () => {
  const yml = fs.readFileSync(FILE, "utf8");
  const ignored = [...yml.matchAll(/^\s+- "([^"]+)"\s*$/gm)].map((match) => match[1]);
  assert.deepEqual(ignored.sort(), ["CLAUDE.md", "README.md", "docs/**"], "skills, rules and agents are tested product files");
  assert.match(yml, /concurrency:\s*\r?\n\s*group:.*pull_request\.number[\s\S]*cancel-in-progress:\s*true/);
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

test("CLAUDE.md for developing trickster: under the 8 KB cap, naming the local Windows gate and the CI budget", () => {
  const file = path.join(ROOT, "CLAUDE.md");
  assert.ok(fs.existsSync(file), "no CLAUDE.md");
  const text = fs.readFileSync(file, "utf8");
  assert.ok(Buffer.byteLength(text) <= 8 * 1024, "CLAUDE.md is read by every session");
  assert.match(text, /8\.3 short path/);
  assert.match(text, /Ubuntu only/);
  assert.match(text, /Tests first/);
});
