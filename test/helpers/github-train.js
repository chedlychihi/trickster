// The fixture of the merge train on the GitHub CI route (docs/specs/github-merge-train-tests.md): the merge train's project
// (test/helpers/merge-train.js) with prGate.ci "github", the generated workflow on the base, the saved pin, a fast clock for
// the CI wait, and the fake gh's train hooks (test/helpers/fake-gh-train.js). Members are PRs 1..N, so the first train PR is
// #N+1. `p.pushes()` is every push the remote received (a pre-receive hook), `p.trainRefs()` the train branches on it.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { train } = require("./merge-train");
const { savedPin, publicEnv, flowFiles } = require("./ci-flow");
const { fastClock, NAMES } = require("./ci-clock");
const { put, read } = require("./ship");

const GITHUB = { ci: "github", requiredChecks: NAMES, ciWaitMinutes: 3 };
const T = { timeout: 300000 };
const ZERO = "0".repeat(40);
const say = (run) => `${run.stdout}\n${run.stderr}`;
const needs = (run) => say(run).split(/\r?\n/).filter((line) => /Needs you/.test(line));

const merged = (p) => p.facts("merged").map((one) => one.data.pr).sort();
// a branch that holds a member's own head is the member's (a PR from a trickster-train/* head): the train never deletes it
const gone = (p) => { assert.deepEqual(p.trainRefs().filter((ref) => !p.heads.includes(p.remoteGit("rev-parse", ref))), [], "no train branch of ours left"); assert.ok(!fs.existsSync(p.stateFile), "the state file is gone"); };

function gtrain(t, prs, { prGate = GITHUB, on, base = {}, ...opts } = {}) {
  const p = train(t, prs, { prGate, base: { ...flowFiles(), ...base }, ...opts });
  savedPin(p.main);
  Object.assign(p.env, publicEnv(), { FAKE_GH_CI: "1", FAKE_GH_STATE_FILE: path.join(p.state, "train-github.json") });
  fastClock(p, on);
  p.stateFile = path.join(p.state, "train-github.json");
  p.all = () => read(p.file);
  p.edit = (number, fields) => { const list = p.all(); Object.assign(list.find((one) => one.number === number), fields); put(p.dir, "github.json", JSON.stringify(list)); };
  p.trainPrs = () => p.all().filter((one) => /^trickster-train\//i.test(one.headRefName));
  p.trainRefs = () => p.remoteGit("for-each-ref", "--format=%(refname)", "refs/heads/trickster-train").split("\n").filter(Boolean);
  p.tags = () => p.remoteGit("for-each-ref", "--format=%(refname)", "refs/tags").split("\n").filter(Boolean).map((ref) => ref.replace("refs/tags/", ""));
  p.calledGh = (...words) => p.calls().filter((args) => words.every((word, at) => args[at] === word));
  p.created = () => p.calledGh("pr", "create").filter((args) => args.includes("--draft"));
  p.mergeCalls = () => p.calledGh("pr", "merge");
  /** every text GitHub got for PR #n: its comments and the comment of its close */
  p.notes = (number) => [...p.comments().filter((one) => one.pr === number).map((one) => one.body), p.all().find((one) => one.number === number)?.closeComment].filter(Boolean);
  p.baseFiles = () => p.remoteGit("ls-tree", "-r", "--name-only", "refs/heads/main").split("\n");
  p.ancestor = (sha) => { try { p.remoteGit("merge-base", "--is-ancestor", sha, "refs/heads/main"); return true; } catch { return false; } };
  // every push the remote received: { old, new, ref }
  const hook = path.join(p.remote, "hooks", "pre-receive"), log = path.join(p.remote, "hooks", "pushes.log");
  fs.mkdirSync(path.dirname(hook), { recursive: true });
  fs.writeFileSync(hook, "#!/bin/sh\ncat >> \"$(dirname \"$0\")/pushes.log\"\n", { mode: 0o755 });
  p.pushes = () => (fs.existsSync(log) ? fs.readFileSync(log, "utf8").split("\n").filter(Boolean).map((line) => { const [old, now, ref] = line.split(" "); return { old, new: now, ref }; }) : []);
  p.trainPushes = () => p.pushes().filter((one) => one.ref.startsWith("refs/heads/trickster-train/"));
  /** a branch of the train's name made on the remote at the moment our push starts (a second machine, a pre-made branch): the base commit */
  p.raceBranch = () => {
    const js = path.join(p.dir, "pre push.js"), seen = path.join(p.dir, "pre-push seen");
    fs.writeFileSync(js, `const fs = require("node:fs"), { execFileSync } = require("node:child_process");
for (const line of fs.readFileSync(0, "utf8").split("\\n").filter(Boolean)) {
  const ref = line.split(" ")[2];
  if (!/^refs\\/heads\\/trickster-train\\//.test(ref)) continue;
  fs.writeFileSync(${JSON.stringify(seen)}, String(fs.existsSync(${JSON.stringify(p.stateFile)})));
  execFileSync("git", ["--git-dir", ${JSON.stringify(p.remote)}, "update-ref", ref, ${JSON.stringify(p.base)}]);
}
`);
    const hooks = path.resolve(p.main, p.git("rev-parse", "--git-path", "hooks").trim());
    fs.mkdirSync(hooks, { recursive: true });
    fs.writeFileSync(path.join(hooks, "pre-push"), `#!/bin/sh\nexec "${process.execPath.replace(/\\/g, "/")}" "${js.replace(/\\/g, "/")}"\n`, { mode: 0o755 });
    return () => (fs.existsSync(seen) ? fs.readFileSync(seen, "utf8") : null); // "true": our state file existed when the push began
  };
  return p;
}

module.exports = { gtrain, GITHUB, NAMES, T, ZERO, say, needs, merged, gone };
