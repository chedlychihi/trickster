// #56 part 1: lanes by area, and a green codex collect certifies its commit like a green check.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, gitIn } = require("../helpers/project");
const lanes = require("../helpers/lanes");
const { fixture: codexFixture, testCommand } = require("../helpers/codex");
const { makePlan } = require("../../scripts/lanes/plan");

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
  assert.match(byName.unit.command, /^node --test /, "unit names the files no other lane runs (#291 split)");
  for (const name of ["docs", "dashboard", "codex", "story"]) assert.notEqual(byName[name].command, "npm test", `${name} is narrower than the full suite`);
  const expect = { "skills/a/SKILL.md": "docs", "rules/r.md": "docs", "agents/a.md": "docs", "docs/specs/x.md": "docs", "README.md": "docs",
    "scripts/dashboard/page.js": "dashboard", "scripts/codex/collect.js": "codex", "scripts/story/handoffs.js": "story" };
  for (const [file, lane] of Object.entries(expect)) assert.deepEqual(pick(config, [file]), [lane], file);
  // #1391: the ship and merge checks use these story files too
  for (const name of ["links", "store", "stories", "sync"])
    assert.deepEqual(pick(config, [`scripts/story/${name}.js`]), ["story", "ship", "merge"], name);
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
    for (const ref of require("../../scripts/lanes/globs").expandLane(ROOT, lane).command.match(/test\/[\w./-]+\.js/g) || []) assert.ok(fs.existsSync(path.join(ROOT, ref)), `${lane.name}: ${ref}`);
});

// spawnSync waits for the check's own end; the limit only guards a hang (20 s was hit with parallel suites running)
const runCheck = (cwd, env) => spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "check"], {
  cwd, env, encoding: "utf8", shell: false, windowsHide: true, timeout: 240000 });
const checkSaid = (out) => `trickster check: status ${out.status}, signal ${out.signal}, ${out.error?.code || "no spawn error"}\n${out.stdout}${out.stderr}`;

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
  const out = runCheck(p.main, p.env);
  assert.equal(out.status, 0, checkSaid(out));
  assert.match(out.stdout, new RegExp(`Reused green check of ${sha}`));
  assert.doesNotMatch(out.stdout, /running/);
});

// Review fixes: a certificate vouches for the commands that ran, never for a config the lanes did not run from.
const setCommand = (dir, name, text) => {
  const file = path.join(dir, "trickster.config.json");
  const raw = JSON.parse(fs.readFileSync(file, "utf8"));
  raw.lanes.find((lane) => lane.name === name).command = text;
  fs.writeFileSync(file, JSON.stringify(raw));
};

test("a codex patch that changes a lane command is not certified: check runs the lanes", (t) => {
  const p = codexFixture(t, true, "dirty");
  const changed = `${testCommand("test/value.test.js")} extra`;
  const script = path.join(p.bin, "codex");
  fs.writeFileSync(script, fs.readFileSync(script, "utf8").replace("fs.rmSync('obsolete.txt'",
    `{const c = JSON.parse(fs.readFileSync('trickster.config.json','utf8')); c.lanes[0].command = ${JSON.stringify(changed)}; fs.writeFileSync('trickster.config.json', JSON.stringify(c));}\n fs.rmSync('obsolete.txt'`));
  lanes.seed(p, [testCommand("test/value.test.js"), changed]);
  assert.equal(p.run(["run", "1"]).status, 0);
  const collected = p.run(["collect", "1", "--yes"]); assert.equal(collected.status, 0, collected.stderr);
  const job = JSON.parse(fs.readFileSync(path.join(p.store.dir, "codex/1.json"), "utf8"));
  gitIn(p.main, "fetch", "-q", job.worktree, job.branch);
  gitIn(p.main, "checkout", "-q", "-B", job.branch, "FETCH_HEAD");
  const out = runCheck(p.main, p.env);
  assert.doesNotMatch(out.stdout, /Reused green check/, checkSaid(out));
  assert.match(out.stdout, /running/, checkSaid(out));
});

test("a lane command edited after a green check is not reused", (t) => {
  const p = lanes.fixture(t);
  lanes.seed(p);
  assert.equal(lanes.check(p).status, 0);
  const sha = gitIn(p.wt, "rev-parse", "HEAD").trim();
  const edited = `${lanes.command("B.js")} extra`;
  lanes.seed(p, [...p.config.lanes.map((lane) => lane.command), edited]);
  setCommand(p.wt, "B", edited);
  gitIn(p.wt, "update-index", "--assume-unchanged", "trickster.config.json"); // the same commit, a hand-edited command
  assert.equal(gitIn(p.wt, "rev-parse", "HEAD").trim(), sha);
  const out = lanes.check(p);
  assert.equal(out.status, 0, out.stdout + out.stderr);
  assert.doesNotMatch(out.stdout, /Reused green check/);
});

test("this repo's lanes select tests by testGlob: none names a test file in its command, and a release runs all (#667 PR 1)", () => {
  const config = repoConfig();
  for (const lane of config.lanes) {
    assert.ok(lane.testGlob, `${lane.name}: has a testGlob`);
    assert.doesNotMatch(lane.command, /test\//, `${lane.name}: command is the runner only`);
  }
  assert.equal(config.releaseRunsAll, true);
});

test("the test-quality baseline is empty: the audit's findings are fixed, not recorded (#667 PR 1)", () => {
  const baseline = JSON.parse(fs.readFileSync(path.join(ROOT, ".trickster-baselines", "test-quality.json"), "utf8"));
  assert.deepEqual(baseline, {});
});
