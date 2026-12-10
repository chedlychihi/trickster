// trickster's own CI (#672, the GitHub route): the generated trickster-ci workflow runs trickster check on every PR,
// by hand and nightly, on Ubuntu and Windows, Node 22, no secrets; a new run cancels the one it replaces. The Ubuntu
// run is required, Windows is not a gate yet (CLAUDE.md, "Checks and CI minutes").
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "..", "..");
const FILE = path.join(ROOT, ".github", "workflows", "trickster-ci.yml");

test("the CI workflow runs trickster check on every PR, by hand and nightly, on Ubuntu and Windows, Node 22, no secrets", () => {
  assert.ok(fs.existsSync(FILE), "no .github/workflows/trickster-ci.yml");
  const yml = fs.readFileSync(FILE, "utf8");
  assert.match(yml, /^\s*pull_request:/m, "every PR runs CI");
  assert.match(yml, /^\s*workflow_dispatch:/m);
  assert.match(yml, /^\s*schedule:/m, "a nightly run");
  assert.doesNotMatch(yml, /pull_request_target/, "never pull_request_target: a PR's code never gets the base's token");
  assert.match(yml, /^  push:\r?\n    branches: \[main\]$/m, "a push runs only on main (#865)");
  // the serial form picks the systems in a matrix; the parallel form (#705) gives Windows its own job with an `if`
  const serialPick = /os: \$\{\{ fromJSON\(github\.event_name == 'pull_request' && '\["ubuntu-latest"\]' \|\| '\["ubuntu-latest","windows-latest"\]'\) \}\}/;
  const windowsJobs = yml.split(/\r?\n(?=  [\w-]+:\r?\n)/).filter((job) => /runs-on:\s*windows-latest/.test(job));
  assert.ok(serialPick.test(yml) || (windowsJobs.length > 0 && windowsJobs.every((job) => /^\s*if: (?:always\(\) && )?github\.event_name != 'pull_request'\r?$/m.test(job))), "Windows never runs on a pull request (#865)");
  assert.match(yml, /fail-fast:\s*false/, "each system reports on its own");
  assert.match(yml, /persist-credentials:\s*false/, "the checkout keeps no token for later steps");
  assert.doesNotMatch(fs.readFileSync(path.join(ROOT, "README.md"), "utf8"), /runs only by hand/, "README follows the workflow");
  assert.ok(/runs-on:\s*\$\{\{\s*matrix\.os\s*\}\}/.test(yml) || (/runs-on:\s*ubuntu-latest/.test(yml) && windowsJobs.length > 0), "both systems have a job");
  assert.match(yml, /node-version:\s*["']?22["']?/);
  assert.match(yml, /run:\s*node \.\.\/pin\/bin\/trickster\.js check (?:--lane \$\{\{ matrix\.lane \}\} )?--no-post/);
  assert.doesNotMatch(yml, /secrets\./, "no secrets");
  assert.match(yml, /permissions:\s*\r?\n\s*contents:\s*read/, "read-only token");
});

test("the legacy test workflow is gone: trickster-ci.yml is the only workflow that runs on pull requests", () => {
  const dir = path.join(ROOT, ".github", "workflows");
  assert.ok(!fs.existsSync(path.join(dir, "test.yml")), ".github/workflows/test.yml must not exist");
  const onPr = fs.readdirSync(dir).filter((f) => /\.ya?ml$/.test(f) && /^\s*pull_request:/m.test(fs.readFileSync(path.join(dir, f), "utf8")));
  assert.deepEqual(onPr, ["trickster-ci.yml"]);
});

test("a new run cancels the one it replaces", () => {
  const yml = fs.readFileSync(FILE, "utf8");
  assert.match(yml, /concurrency:\s*\r?\n\s*group:.*github\.ref.*github\.run_id[\s\S]*cancel-in-progress:\s*true/);
});

test("a stuck test or job cannot burn hours: a per-test timeout in npm test, a job timeout in CI", () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
  assert.match(pkg.scripts.test, /--test-timeout=\d+/);
  assert.match(pkg.scripts["test:tools"], /--test-timeout=300000/);
  // one number, or one per system (#699): windows-latest && <w> || <l>
  assert.match(fs.readFileSync(FILE, "utf8"), /timeout-minutes:\s*(\d+\s*$|\$\{\{ matrix\.os == 'windows-latest' && \d+ \|\| \d+ \}\})/m);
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

test("every action is pinned to a full commit SHA", () => {
  const uses = fs.readFileSync(FILE, "utf8").split(/\r?\n/).filter((line) => /^\s*-?\s*uses:/.test(line));
  assert.ok(uses.length >= 2);
  for (const line of uses) assert.match(line, /uses:\s*[\w-]+\/[\w-]+@[0-9a-f]{40}\s*$/, line);
});

test("CLAUDE.md for developing trickster: under the 8 KB cap, naming the GitHub CI route and the local check", () => {
  const file = path.join(ROOT, "CLAUDE.md");
  assert.ok(fs.existsSync(file), "no CLAUDE.md");
  const text = fs.readFileSync(file, "utf8");
  assert.ok(Buffer.byteLength(text) <= 8 * 1024, "CLAUDE.md is read by every session");
  assert.match(text, /8\.3 short path/);
  assert.match(text, /trickster-ci/);
  assert.match(text, /Ubuntu run/);
  assert.match(text, /Tests first/);
});
