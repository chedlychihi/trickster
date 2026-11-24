// #56 part 1: lanes by area, and a green codex collect certifies its commit like a green check.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, gitIn } = require("./helpers/project");
const lanes = require("./helpers/lanes");
const { fixture: codexFixture } = require("./helpers/codex");
const { makePlan } = require("../scripts/lanes/plan");

const repoConfig = () => JSON.parse(fs.readFileSync(path.join(ROOT, "trickster.config.json"), "utf8"));
const pick = (config, files) => makePlan(config, files).lanes.map((lane) => lane.name);

function areaFixture(t) {
  const names = ["docs", "unit"];
  const p = lanes.fixture(t, {
    lanes: names.map((name) => ({ name, command: lanes.command(`${name}.js`), files: name === "docs" ? ["skills/**", "*.md"] : ["test/**"] })),
    fallbackLane: "unit",
  });
  for (const name of names) lanes.put(p.wt, `${name}.js`, `require('node:fs').appendFileSync('.trickster-count-${name}', 'run\\n');`);
  lanes.seed(p, names.map((name) => lanes.command(`${name}.js`)));
  gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", "area lane scripts");
  gitIn(p.main, "merge", "-q", "--ff-only", "feature/x"); // the fixture files are the base, not the change
  return p;
}
const change = (p, file) => {
  lanes.put(p.wt, file, "changed\n");
  gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", `change ${file}`);
};

// Guard: lane picking by area already works; the config just needs the lanes.
test("a change only under skills/ runs only the docs lane", (t) => {
  const p = areaFixture(t);
  change(p, "skills/one/SKILL.md");
  const out = lanes.check(p); assert.equal(out.status, 0, out.stdout + out.stderr);
  assert.equal(lanes.count(p, "docs"), 1);
  assert.equal(lanes.count(p, "unit"), 0);
});

test("a change under scripts/ that no area covers runs the fallback lane", (t) => {
  const p = areaFixture(t);
  change(p, "scripts/other/x.js");
  const out = lanes.check(p); assert.equal(out.status, 0, out.stdout + out.stderr);
  assert.equal(lanes.count(p, "unit"), 1);
  assert.equal(lanes.count(p, "docs"), 0);
});

test("this repo's config has lanes by area and a full fallback", () => {
  const config = repoConfig();
  const byName = Object.fromEntries(config.lanes.map((lane) => [lane.name, lane]));
  for (const name of ["docs", "dashboard", "codex", "story", "unit"]) assert.ok(byName[name], `lane ${name}`);
  assert.equal(config.fallbackLane, "unit");
  assert.equal(byName.unit.command, "npm test");
  for (const name of ["docs", "dashboard", "codex", "story"]) assert.notEqual(byName[name].command, "npm test", `${name} is narrower than the full suite`);
  const expect = { "skills/a/SKILL.md": "docs", "rules/r.md": "docs", "agents/a.md": "docs", "docs/specs/x.md": "docs", "README.md": "docs",
    "scripts/dashboard/page.js": "dashboard", "scripts/codex/collect.js": "codex", "scripts/story/store.js": "story" };
  for (const [file, lane] of Object.entries(expect)) assert.deepEqual(pick(config, [file]), [lane], file);
  assert.deepEqual(pick(config, ["scripts/lanes/check.js"]), ["unit"]);
});

test("no file under test/ is orphaned: each belongs to a lane, and an area lane's tests exist", () => {
  const config = repoConfig();
  const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(path.join(dir, e.name)) : [path.relative(ROOT, path.join(dir, e.name)).replace(/\\/g, "/")]);
  const files = walk(path.join(ROOT, "test"));
  assert.ok(files.length > 20);
  for (const file of files) assert.ok(pick(config, [file]).length, `${file} runs in no lane`);
  assert.ok(config.lanes.length >= 5, "area lanes exist");
  for (const lane of config.lanes.filter((one) => one.name !== "unit"))
    for (const ref of lane.command.match(/test\/[\w./-]+\.js/g) || []) assert.ok(fs.existsSync(path.join(ROOT, ref)), `${lane.name}: ${ref}`);
});

test("a green codex collect certifies its commit: check reuses it without running lanes", (t) => {
  const p = codexFixture(t, true, "dirty");
  assert.equal(p.run(["run", "1"]).status, 0);
  const collected = p.run(["collect", "1", "--yes"]); assert.equal(collected.status, 0, collected.stderr);
  const job = JSON.parse(fs.readFileSync(path.join(p.store.dir, "codex/1.json"), "utf8"));
  // what a person does next: the job's branch in the main checkout
  gitIn(p.main, "fetch", "-q", job.worktree, job.branch);
  gitIn(p.main, "checkout", "-q", "-B", job.branch, "FETCH_HEAD");
  const sha = gitIn(p.main, "rev-parse", "HEAD").trim();
  assert.equal(sha, job.head);
  const out = spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "check"], {
    cwd: p.main, env: p.env, encoding: "utf8", shell: false, windowsHide: true, timeout: 20000 });
  assert.equal(out.status, 0, out.stdout + out.stderr);
  assert.match(out.stdout, new RegExp(`Reused green check of ${sha}`));
  assert.doesNotMatch(out.stdout, /running/);
});
