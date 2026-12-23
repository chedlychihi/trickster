// #1184 (docs/specs/guard-fixes-an-agent-cannot-delete-or-re.md, values 7, 8, 12): codex collect refuses on a failed read. In the
// codex lane: the CPU fake it needs is reached by that lane already. Codex, git faults and the machine's load are faked.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gitIn } = require("../helpers/project");
const { put, read } = require("../helpers/lanes");
const { fixture } = require("../helpers/codex");

const FAULTS = path.join(__dirname, "..", "helpers", "fake-faults.js").split(path.sep).join("/");
const CPU = path.join(__dirname, "..", "helpers", "fake-cpu.js").split(path.sep).join("/");
const lookup = { match: ["--quiet", "main^{commit}"] };
const BOOM = { ...lookup, status: 128, stderr: "fatal: boom é\nsecond line\n" };

/** a Codex job run to `done`, ready to collect; `collect(extra)` runs the CLI, with the faults preloaded when `extra` sets one */
function job(t, { before } = {}) {
  const p = fixture(t, true, "dirty");
  before?.(p);
  p.env = { ...p.env, NODE_OPTIONS: `${process.env.NODE_OPTIONS || ""} --require "${CPU}"`.trim(), FAKE_CPUS: "20/20", FAKE_BUSY: "10", TRICKSTER_SAMPLE_MS: "0" };
  const ran = p.run(["run", "1"]);
  assert.equal(ran.status, 0, ran.stdout + ran.stderr);
  p.job = () => read(path.join(p.store.dir, "codex", "1.json"));
  p.inJob = (...args) => gitIn(p.job().worktree, ...args);
  p.tip = () => p.git("rev-parse", "feature/a-1-value").trim();
  const plain = p.env;
  p.collect = (extra) => {
    p.env = extra ? { ...plain, ...extra, NODE_OPTIONS: `${plain.NODE_OPTIONS} --require "${FAULTS}"` } : plain;
    const done = p.run(["collect", "1", "--yes"], 240000);
    return { status: done.status, text: `${done.stdout}\n${done.stderr}` };
  };
  return p;
}

test("collect stops and names git's error when the base lookup fails, and a second try goes on", { timeout: 600000 }, (t) => {
  const p = job(t);
  const failed = p.collect({ FAKE_GIT_FAIL: JSON.stringify({ ...BOOM, match: ["--no-replace-objects", ...lookup.match] }) });
  assert.equal(failed.status, 1, failed.text);
  assert.match(failed.text, /git could not answer: fatal: boom é/);
  const again = p.collect();
  assert.equal(again.status, 0, again.text);
});

test("collect refuses an agent list it cannot read, before any lane runs", { timeout: 600000 }, (t) => {
  const p = job(t);
  const list = path.join(p.store.dir, "agents-active.json"), mark = path.join(p.dir, "lanes run"), tip = p.tip();
  fs.writeFileSync(list, "{not a list");
  const done = p.collect({ FAKE_LANE_MARK: mark });
  assert.equal(done.status, 1, done.text);
  assert.match(done.text, /the agent list cannot be read: .*agents-active\.json/);
  assert.equal(fs.existsSync(mark), false, "no lane ran");
  assert.equal(p.tip(), tip);
});

test("collect refuses an agent list that became unreadable while the lanes ran, and leaves the branch", { timeout: 600000 }, (t) => {
  const p = job(t);
  const tip = p.tip();
  const done = p.collect({ FAKE_LANE_BREAK: path.join(p.store.dir, "agents-active.json") });
  assert.equal(done.status, 1, done.text);
  assert.match(done.text, /the agent list cannot be read: .*agents-active\.json/);
  assert.equal(p.tip(), tip);
  assert.equal(p.job().state, "done");
});

test("collect refuses a merged commit the source repository does not hold, whatever the job's clone says", { timeout: 600000 }, (t) => {
  const p = job(t, { before: (one) => { put(one.main, "landed.txt", "x\n"); one.git("add", "-A"); one.git("commit", "-qm", "base moves"); } });
  const { worktree, branch, base } = p.job();
  const tip = p.git("rev-parse", "main").trim(), old = p.git("rev-parse", "main~1").trim();
  // X exists only in the job clone; a graft there makes the base branch's tip claim it as a parent
  const x = p.inJob("commit-tree", `${old}^{tree}`, "-p", old, "-m", "smuggled").trim();
  fs.mkdirSync(path.join(worktree, ".git", "info"), { recursive: true });
  fs.writeFileSync(path.join(worktree, ".git", "info", "grafts"), `${tip} ${old} ${x}\n`);
  const tree = p.inJob("merge-tree", "--write-tree", base, x).split("\n")[0].trim();
  p.inJob("update-ref", `refs/heads/${branch}`, p.inJob("commit-tree", tree, "-p", base, "-p", x, "-m", "Merge origin/main").trim());
  const file = path.join(p.store.dir, "codex", "1.json");
  fs.writeFileSync(file, JSON.stringify({ ...p.job(), gitPrint: require("../../scripts/codex/tree").gitPrint(worktree) }));
  const done = p.collect();
  assert.equal(done.status, 1, done.text);
  assert.match(done.text, /Job HEAD moved since start/);
});
