// #1276: a backlog of merged PRs costs git a handful of starts and at most one fetch, not three starts for each PR; what
// each merge changed is still read (a merged fact knows its files, #1192).
const { test, assert, fs, path, project, lib, fakeGh, mergedPr, NOW } = require("../helpers/legacy-phase3-shared");
const { bareRemote, gitIn } = require("../helpers/project");

/** what git ran while `work` ran, one line a command, read from git's own trace */
function gitRuns(dir, work) {
  const trace = path.join(dir, "git trace.txt"), before = process.env.GIT_TRACE;
  process.env.GIT_TRACE = trace;
  try { work(); } finally { if (before === undefined) delete process.env.GIT_TRACE; else process.env.GIT_TRACE = before; }
  return fs.existsSync(trace) ? fs.readFileSync(trace, "utf8").split("\n").filter((line) => line.includes("trace: built-in:")) : [];
}

test("60 merged PRs whose commits are not here: one fetch, few git starts, and the merges git can read keep their files", { timeout: 120000 }, (t) => {
  const p = project(t);
  const remote = bareRemote(p), other = path.join(p.dir, "other clone é");
  // one merge this clone has, one that only a fetch brings
  const commit = (dir, file) => {
    fs.mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    fs.writeFileSync(path.join(dir, file), "x\n");
    gitIn(dir, "add", "-A"); gitIn(dir, "-c", "user.name=t", "-c", "user.email=t@example.com", "commit", "-qm", file);
    return gitIn(dir, "rev-parse", "HEAD").trim();
  };
  const here = commit(p.main, "src/work.js");
  p.git("push", "-q", "origin", "main");
  gitIn(p.dir, "clone", "-q", "-b", "main", remote, other);
  const there = commit(other, "docs/specs/only.md");
  gitIn(other, "push", "-q", "origin", "main");

  const store = lib("store").openStore(p.wt, { now: () => NOW });
  store.setClone("b");
  const shas = [here, there, ...Array.from({ length: 58 }, (_, at) => (at + 1).toString(16).padStart(40, "e"))];
  const at = new Date(NOW - 60000).toISOString();
  const prs = shas.map((oid, i) => ({ ...mergedPr(i + 1, "a-1: Backlog", "feature/a-1-backlog"), mergedAt: at, closedAt: at, mergeCommit: { oid } }));
  const env = fakeGh(p.dir, prs);
  let done;
  const runs = gitRuns(p.dir, () => { done = lib("watcher").tick(store, { env }); });
  assert.equal(done.status, 200, done.error);
  assert.equal(done.recorded, 60);
  const facts = lib("facts").readFacts(store.factsFile).facts.filter((fact) => fact.kind === "merged");
  assert.deepEqual([1, 2, 3].map((number) => facts.find((fact) => fact.data.pr === number).data.files), ["work", "specs", undefined]);
  assert.equal(facts.length, 60);
  assert.equal(runs.filter((line) => /built-in: git fetch /.test(line)).length, 1, "one fetch for all of them");
  assert.ok(runs.length < 60, `${runs.length} git starts for 60 PRs`);
});
