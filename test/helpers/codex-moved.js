// The story's branch gets commits after `codex run` (test/codex/codex-collect-moved.test.js). Fake codex only.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gitIn } = require("./project");
const { put, read } = require("./lanes");
const { fixture } = require("./codex");

const BRANCH = "feature/a-1-value", REF = `refs/heads/${BRANCH}`, DOOMED = "doomed é.txt";
const WAY_OUT = "Run trickster codex discard 1 --yes, then trickster codex run 1";

/** A done job; `p.advance` commits on the story's branch through its own checkout, kept only when asked */
function doneJob(t, mode = "dirty", prepare = () => {}, extra = {}) {
  const p = fixture(t, true, mode, extra);
  const fake = path.join(__dirname, "..", "helpers", "fake-cpu.js").split(path.sep).join("/");
  p.env = { ...p.env, NODE_OPTIONS: `${process.env.NODE_OPTIONS || ""} --require "${fake}"`.trim(), FAKE_CPUS: "20/20", FAKE_BUSY: "10", TRICKSTER_SAMPLE_MS: "0" };
  p.mine = path.join(p.dir, "story wt é");
  p.advance = (change, keep = false) => {
    p.git("worktree", "add", "-q", p.mine, BRANCH);
    change(p.mine);
    gitIn(p.mine, "add", "-A"); gitIn(p.mine, "commit", "-qm", "story moves");
    const sha = gitIn(p.mine, "rev-parse", "HEAD").trim();
    if (!keep) p.git("worktree", "remove", "--force", p.mine);
    return sha;
  };
  p.advance((dir) => put(dir, DOOMED, "goes later\n"));
  prepare(p);
  const ran = p.run(["run", "1"]); assert.equal(ran.status, 0, ran.stderr);
  p.file = path.join(p.store.dir, "codex/1.json");
  p.job = () => read(p.file);
  p.inJob = (...args) => gitIn(p.job().worktree, ...args).trim();
  p.base = p.job().base;
  p.tip = () => p.git("rev-parse", REF).trim();
  p.both = () => `the story's branch ${BRANCH} is at ${p.tip()}, the job's head is ${p.inJob("rev-parse", "HEAD")}`;
  p.collect = () => p.run(["collect", "1", "--yes"], 100000);
  return p;
}
const specCommit = (dir) => { fs.appendFileSync(path.join(dir, "docs/specs/value.md"), "\nA later line.\n"); put(dir, "moved é.txt", "the story moved on\n"); fs.rmSync(path.join(dir, DOOMED)); };
function collectedOn(p, tip) {
  const run = p.collect();
  assert.equal(run.status, 0, run.stdout + run.stderr);
  const { head, state } = p.job();
  assert.equal(state, "collected");
  assert.equal(p.tip(), head, "the branch is at the collected commit");
  assert.equal(p.git("rev-parse", `${head}^^`).trim(), tip, "the job's two commits stand on the new tip");
  assert.match(p.git("show", `${head}:value.js`), /42/);
  assert.equal(p.inJob("status", "--porcelain"), "", "the job clone shows no change");
  return head;
}

module.exports = { BRANCH, REF, DOOMED, WAY_OUT, doneJob, specCommit, collectedOn };
