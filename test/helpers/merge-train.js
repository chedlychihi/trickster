// The fixture of the merge train's journeys (spec merge-train, Test plan): the merge gate's project (fake gh,
// a bare remote, gate-lane.js lanes docs/A/B) with N open PRs, PR #i on branch feature/pr<i> from the base, each linked
// to story #i ("other": no tests-first, also with code, #973) with its `approved` fact and a green local-checks status. The fake gh makes real
// merge commits on the remote's base (FAKE_GH_MERGE_COMMIT), so the train's tree check and merge order are real.
const { logCall, storyText } = require("../../scripts/story/call-log");
const fs = require("node:fs");
const path = require("node:path");
const { gitIn, ROOT } = require("./project");
const { gating } = require("./merge-gate");
const { put, read } = require("./ship");
const { claudeHome, laneLock } = require("./dev-pin");

const VERSION_FILES = ["package.json", ".claude-plugin/plugin.json"];
const BODY = "## Changes\nAdded the requested behavior.\n";

/**
 * prs: [{ files: { path: text }, story: { kind, approved, look } }] in PR number order (createdAt one minute apart, PR #1
 * oldest). extra: the config's extra keys; dev: the channel "dev" base on 0.1.2 (version files, tags v0.1.2 and v0.1.2-dev.1);
 * base: files committed on the base before the PR branches; behind: the
 * base moves after the PR branches were made (B/base.txt; dev: also "Version 0.1.3-dev.1", tagged, as a merge before
 * the train did), so every branch is behind the base (#312).
 */
function train(t, prs, { dev = false, behind = false, base = {}, ...extra } = {}) {
  // designProbe off: a risky card on an "other" story then asks for no spec
  const p = helpers(gating(t, { ...(dev ? { channel: "dev" } : {}), designProbe: { kinds: false }, ...extra }));
  p.git("config", "core.autocrlf", "false");
  Object.assign(p.env, { FAKE_GH_FOLLOW: "1", FAKE_GH_MERGE_COMMIT: "1" });
  if (dev) {
    for (const file of VERSION_FILES) put(p.main, file, `${JSON.stringify({ name: "shop", version: "0.1.2" }, null, 2)}\n`);
    p.git("add", "-A"); p.git("commit", "-qm", "base: version files"); p.git("push", "-q", "origin", "main");
    p.git("tag", "v0.1.2"); p.git("tag", "v0.1.2-dev.1"); p.git("push", "-q", "origin", "--tags");
    // a dev merge then updates the main checkout (docs/features/install-and-update.md): the parked lane lock skips it; never the real claude
    const home = claudeHome(t, { main: p.main, from: "0.1.2", to: "0.1.3-dev.1" });
    Object.assign(p.env, home.env);
    laneLock(home.home, p.main);
  }
  p.remoteGit = (...args) => gitIn(p.dir, "--git-dir", p.remote, ...args).trim();
  if (Object.keys(base).length) {
    for (const [file, text] of Object.entries(base)) put(p.main, file, text);
    p.git("add", "-A"); p.git("commit", "-qm", "base: files"); p.git("push", "-q", "origin", "main");
  }
  p.base = p.remoteGit("rev-parse", "refs/heads/main");
  const wtHead = gitIn(p.wt, "rev-parse", "HEAD").trim();
  const entries = [], statuses = {};
  prs.forEach((pr, at) => {
    const number = at + 1, branch = `feature/pr${number}`;
    gitIn(p.wt, "checkout", "-q", "-B", branch, p.base);
    for (const [file, text] of Object.entries(pr.files || { [`A/pr${number}.txt`]: `change ${number}\n` })) put(p.wt, file, text);
    gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", `PR ${number}`);
    const sha = gitIn(p.wt, "rev-parse", "HEAD").trim();
    gitIn(p.wt, "push", "-q", "origin", `HEAD:refs/heads/${branch}`);
    p.remoteGit("update-ref", `refs/pull/${number}/head`, sha);
    entries.push({ number, state: "OPEN", title: `PR ${number} change`, body: BODY, headRefName: branch, headRefOid: sha, baseRefName: "main",
      url: `https://example.test/pr/${number}`, isCrossRepository: false, createdAt: new Date(Date.UTC(2026, 10, 1, 8, number)).toISOString() });
    if (pr.status !== false) statuses[sha] = [{ context: "local checks", state: "success" }];
    const story = { kind: "other", approved: true, ...pr.story };
    const added = beforeProtected(p, extra, () => p.run("story", ["add", `PR ${number} change`, "--kind", story.kind, "--branch", branch]));
    if (added.status !== 0) throw new Error(`story add: ${added.stderr}`);
    if (story.approved) p.fact(number, "approved", "reviewer", { sha }); // the head it stands for (#702: `ready` reads approved at the head)
    if (story.look) p.fact(number, "look-ok", "you");
  });
  gitIn(p.wt, "checkout", "-q", "feature/x");
  if (gitIn(p.wt, "rev-parse", "HEAD").trim() !== wtHead) throw new Error("fixture moved feature/x");
  if (behind) {
    put(p.main, "B/base.txt", "base moved\n");
    if (dev) for (const file of VERSION_FILES) put(p.main, file, `${JSON.stringify({ name: "shop", version: "0.1.3-dev.1" }, null, 2)}\n`);
    p.git("add", "-A"); p.git("commit", "-qm", dev ? "Version 0.1.3-dev.1" : "base: moved");
    p.git("push", "-q", "origin", "main");
    if (dev) { p.git("tag", "v0.1.3-dev.1"); p.git("push", "-q", "origin", "--tags"); }
    p.base = p.remoteGit("rev-parse", "refs/heads/main");
  }
  put(p.dir, "github.json", JSON.stringify(entries));
  put(p.dir, "github.json.statuses", JSON.stringify(statuses));
  p.heads = entries.map((one) => one.headRefOid);
  return p;
}

/** #1109: no story links a protected branch, so a config's `branches.protected` counts only from after the link: `run` sees
 *  the worktree's config without it, then the committed bytes are back */
function beforeProtected(p, extra, run) {
  if (!extra.branches?.protected) return run();
  const file = path.join(p.wt, "trickster.config.json"), bytes = fs.readFileSync(file);
  const config = JSON.parse(bytes);
  delete config.branches.protected;
  fs.writeFileSync(file, JSON.stringify(config));
  try { return run(); } finally { fs.writeFileSync(file, bytes); }
}

const say = (run) => `${run.stdout}\n${run.stderr}`;
const baseHas = (p, file) => p.remoteGit("ls-tree", "-r", "--name-only", "refs/heads/main").split("\n").includes(file);

/** helpers every train fixture has: facts, PR states, the merges on the remote's base, gate runs, comments */
function helpers(p) {
  const facts = path.join(p.state, "facts.jsonl");
  p.fact = (story, kind, by, data = {}) => fs.appendFileSync(facts, `${JSON.stringify({ ts: new Date().toISOString(), story, kind, by, data })}\n`);
  p.facts = (kind) => (fs.existsSync(facts) ? fs.readFileSync(facts, "utf8").split("\n").filter(Boolean).map(JSON.parse) : []).filter((one) => !kind || one.kind === kind);
  p.states = () => Object.fromEntries(read(p.file).map((pr) => [pr.number, pr.state]));
  /** the merge commits on the remote's base since the fixture, oldest first: [{ sha, second parent }] */
  p.merges = () => p.remoteGit("rev-list", "--first-parent", "--merges", "--reverse", "--parents", `${p.base}..refs/heads/main`)
    .split("\n").filter(Boolean).map((line) => { const [sha, , head] = line.split(" "); return { sha, head }; });
  p.gates = (lane = "A") => p.ran().filter((name) => name === lane).length;
  p.comments = () => (fs.existsSync(`${p.file}.comments`) ? fs.readFileSync(`${p.file}.comments`, "utf8").split("\n").filter(Boolean).map(JSON.parse) : []);
  // a train gates several groups (a split reruns lanes per half): on a loaded machine it outlasts p.run's 120 s kill, which
  // left the PRs after the kill OPEN (#439); the budget leaves about 60 s for fixture setup under the journeys' 300 s test timeout; callers with a shorter test
  // timeout (load-safe 120 s, train-skips-green-lanes subtests 200 s) hit their own timeout first, as before
  // the main conversation's own shell call, logged as the live hook does before the CLI runs: in Claude Code a merge --auto without it is refused (#934)
  p.asked = (words) => logCall(p.state, { agent: null, cwd: p.main, cmd: storyText(`trickster merge ${words}`) });
  p.train = (args = [], env = {}) => {
    if (!("TRICKSTER_AGENT" in env)) p.asked(["--train", ...args].join(" "));
    return p.run("merge", ["--train", ...args], { env: { ...p.env, ...env }, timeout: 240000 });
  };
  /** the remote's tip of a branch, null once it is gone (#877: a merged story's branch goes with the merge's cleanup) */
  p.tipOf = (branch) => { try { return p.remoteGit("rev-parse", "--verify", "--quiet", `refs/heads/${branch}`); } catch (error) { return null; } };
  p.lockFile = () => path.join(p.main, ".git", "trickster", "merge");
  return p;
}

module.exports = { train, say, baseHas, VERSION_FILES, ROOT };
