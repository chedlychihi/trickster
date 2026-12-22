// #888 security: the job clone's own origin/<base> ref is the agent's to write; collect trusts only the source repo's base.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gitIn } = require("../helpers/project");
const { put, read } = require("../helpers/lanes");
const { fixture } = require("../helpers/codex");

test("a merge of a forged origin/<base> ref in the job clone is refused", { timeout: 120000 }, (t) => {
  const p = fixture(t, true, "dirty");
  const fake = path.join(__dirname, "..", "helpers", "fake-cpu.js").split(path.sep).join("/");
  p.env = { ...p.env, NODE_OPTIONS: `${process.env.NODE_OPTIONS || ""} --require "${fake}"`.trim(), FAKE_CPUS: "20/20", FAKE_BUSY: "10", TRICKSTER_SAMPLE_MS: "0" };
  assert.equal(p.run(["run", "1"]).status, 0);
  const file = path.join(p.store.dir, "codex/1.json"), job = () => read(file), inJob = (...args) => gitIn(job().worktree, ...args);
  const start = inJob("rev-parse", "HEAD").trim();
  // a commit that exists in no real base, planted as the clone's origin/main, then merged
  inJob("switch", "-q", "-c", "forge"); put(job().worktree, "test/smuggled.test.js", "// smuggled\n"); inJob("add", "-A"); inJob("commit", "-qm", "smuggled");
  inJob("update-ref", "refs/remotes/origin/main", inJob("rev-parse", "HEAD").trim());
  inJob("switch", "-q", job().branch); inJob("merge", "-q", "--no-ff", "-m", "Merge origin/main", "origin/main");
  assert.notEqual(inJob("rev-parse", "HEAD").trim(), start);
  fs.writeFileSync(file, JSON.stringify({ ...job(), gitPrint: require("../../scripts/codex/tree").gitPrint(job().worktree) }));
  const run = p.run(["collect", "1", "--yes"], 240000);
  assert.equal(run.status, 1, run.stdout + run.stderr);
  assert.match(run.stderr, /Job HEAD moved since start/);
  assert.equal(job().state, "done");
});

test("a replace ref in the job clone that makes the base 'contain' a smuggled commit is refused", { timeout: 120000 }, (t) => {
  const p = fixture(t, true, "dirty");
  put(p.main, "landed.txt", "x\n"); p.git("add", "-A"); p.git("commit", "-qm", "base moves");
  const fake = path.join(__dirname, "..", "helpers", "fake-cpu.js").split(path.sep).join("/");
  p.env = { ...p.env, NODE_OPTIONS: `${process.env.NODE_OPTIONS || ""} --require "${fake}"`.trim(), FAKE_CPUS: "20/20", FAKE_BUSY: "10", TRICKSTER_SAMPLE_MS: "0" };
  assert.equal(p.run(["run", "1"]).status, 0);
  const file = path.join(p.store.dir, "codex/1.json"), job = () => read(file), inJob = (...args) => gitIn(job().worktree, ...args);
  const tip = p.git("rev-parse", "HEAD").trim(), old = p.git("rev-parse", "HEAD~1").trim();
  // X: a smuggled commit off the older base commit; T': the base tip with X as an extra parent, laid over the tip by a replace ref
  inJob("switch", "-q", "-c", "forge", old); put(job().worktree, "test/smuggled.test.js", "// smuggled\n"); inJob("add", "-A"); inJob("commit", "-qm", "smuggled");
  const x = inJob("rev-parse", "HEAD").trim();
  const fake2 = inJob("commit-tree", `${tip}^{tree}`, "-p", old, "-p", x, "-m", "T prime").trim();
  inJob("replace", tip, fake2);
  inJob("switch", "-q", job().branch); inJob("merge", "-q", "--no-ff", "-m", "Merge origin/main", x);
  fs.writeFileSync(file, JSON.stringify({ ...job(), gitPrint: require("../../scripts/codex/tree").gitPrint(job().worktree) }));
  const run = p.run(["collect", "1", "--yes"], 240000);
  assert.equal(run.status, 1, run.stdout + run.stderr);
  assert.match(run.stderr, /Job HEAD moved since start/);
  assert.equal(job().state, "done");
});
