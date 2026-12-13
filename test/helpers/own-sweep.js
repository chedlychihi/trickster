// The fixture of the sweep's journeys (docs/specs/own-cleanup.md, part 2: values 4 and 5): the part 1 fixture
// (test/helpers/own-cleanup.js) plus what the sweep reads: PRs merged on "GitHub" by hand, Batch done, saved versions in
// <state>/pkg, the list of running agents, an unattended run. Temp folders and the fake gh only; nothing here writes
// outside the temp project (HOME is the fake home of test/helpers/project.js).
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { put, read } = require("./ship");
const { cleaning, J } = require("./own-cleanup");

const hoursAgo = (n) => new Date(Date.now() - n * 3600e3).toISOString();

/** `cleaning(t, opts)` with sweep helpers: `p.sweep(...args)` is `trickster cleanup`, `p.batchDone()` ends a batch of story #1 */
function sweeping(t, opts = {}) {
  const p = cleaning(t, opts);
  /** PR #n is merged on GitHub (not by this command); `move: false`: its head is not in the base (a squash merge) */
  p.mergedOn = (n, { move = true } = {}) => {
    const prs = read(p.file), at = new Date().toISOString();
    prs[n - 1] = { ...prs[n - 1], state: "MERGED", mergedAt: at, closedAt: at, mergeCommit: { oid: p.heads[n - 1] } };
    put(p.dir, "github.json", J(prs));
    if (move) p.remoteGit("update-ref", "refs/heads/main", p.heads[n - 1]);
  };
  p.sweep = (...args) => p.run("cleanup", args);
  /** Batch done for stories 1..n (a story that is neither Done nor waiting would refuse it: the test names the PRs it merged) */
  p.batchDone = (...ids) => {
    const list = (ids.length ? ids : [1]).map(String);
    const set = p.run("story", ["batch", "set", "sweep", ...list]);
    if (set.status !== 0) throw new Error(`batch set: ${p.say(set)}`);
    for (const id of list) { // the merge happened on GitHub: the story's fact is what Batch done waits for
      const fact = p.run("story", ["fact", id, "merged", "--force", "test setup: merged on GitHub, no tool wrote it", "--data", J({ pr: Number(id) })]);
      if (fact.status !== 0) throw new Error(`story fact: ${p.say(fact)}`);
    }
    return p.run("story", ["batch", "done"]);
  };
  /** an unattended run: the clone's own settings say Away, as `trickster work away` leaves them */
  p.away = () => { p.git("config", "trickster.mode", "away"); p.git("config", "trickster.awayStarted", new Date().toISOString()); };
  /** everything of PR #n is still there: its folder, its two branches */
  p.stays = (n = 1) => {
    assert.ok(fs.existsSync(path.join(p.treeOf(n), "A", `pr${n}.txt`)), `the folder of #${n}`);
    assert.ok(p.branches().includes(`feature/pr${n}`), `the local branch of #${n}`);
    assert.ok(p.remoteBranches().includes(`feature/pr${n}`), `the GitHub branch of #${n}`);
  };
  /** everything of PR #n is gone */
  p.gone = (n = 1) => {
    assert.equal(fs.existsSync(p.treeOf(n)), false, `the folder of #${n}`);
    assert.ok(!p.branches().includes(`feature/pr${n}`), `the local branch of #${n}`);
    assert.ok(!p.remoteBranches().includes(`feature/pr${n}`), `the GitHub branch of #${n}`);
  };
  /** the saved versions of the clone: <state>/pkg/v<version>/ (a file in it) and v<version>.json, and current.json */
  p.saveVersions = (versions, { current, previous } = {}) => {
    const pkg = path.join(p.state, "pkg");
    for (const version of versions) {
      put(pkg, `v${version}/plugin.json`, J({ version }));
      put(pkg, `v${version}.json`, J({ version, sha: "x" }));
    }
    if (current) put(pkg, "current.json", J({ version: current, at: hoursAgo(1), ...(previous ? { previous } : {}) }));
    p.versions = () => fs.readdirSync(pkg, { withFileTypes: true }).filter((one) => one.isDirectory() && /^v\d/.test(one.name)).map((one) => one.name.slice(1)).sort();
  };
  /** <state>/agents-active.json as the agents-status hook keeps it */
  p.listAgents = (entries) => put(p.state, "agents-active.json", J(entries));
  p.agents = () => read(path.join(p.state, "agents-active.json"));
  p.hoursAgo = hoursAgo;
  return p;
}

module.exports = { sweeping, hoursAgo };
