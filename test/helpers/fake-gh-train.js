// The fake gh's part for the GitHub merge train (docs/specs/github-merge-train-tests.md, "The fake gh gains"). Only the
// train's journeys switch it on, each by an env hook, so every other test sees the fake gh as before.
//   FAKE_GH_CI=1: a PR without a row in FAKE_GH_FILE.checks gets the two required checks derived from the files its head
//     holds: A/ci-red (fail), A/ci-winred (Windows alone fails), A/ci-cancel (cancel), A/ci-pending (pending forever), A/ci-none (no checks), A/ci-otherflow
//     (another workflow), A/ci-otherrepo (a run of another repository); `gh run view <id> --json headSha` answers the head of
//     PR <id> (the run id of every link is the PR number), or a wrong sha with A/ci-badsha.
//   FAKE_GH_AFTER_PUSH / FAKE_GH_AFTER_READY / FAKE_GH_AFTER_CHECKS (the first checks read, before the train is built) = action[,action]: run before the train PR is created (after the push), and at the end
//     of `pr ready` (the open window); FAKE_GH_AFTER_MERGE: right after `pr merge` merged; `_N`: how many times (default 1). Actions: base (another merge lands on main), member:<n>
//     (a code commit on feature/pr<n>), merged:<n> / closed:<n> (by hand), trainpush (a commit on the train branch), snap:<name> (FAKE_GH_STATE_FILE copied to <file>.snap-<name>), hold (until <file>.release), foreignpr (an open PR
//     of that branch by someone else), checks:red|cancel|winred (the train PR's checks turn).
//   FAKE_GH_AFTER_REREAD = the same actions, run at the first `pr view <member> --json state,headRefOid` (the re-read after the CI wait:
//     after certify, before `pr ready`); more actions: retarget:<branch> (the train PR's base becomes <branch>), checks:pending (a rerun).
//   FAKE_GH_CREATE_HEAD=other: the train PR is created with a head that is not the pushed tip.
//   FAKE_GH_MERGE_FAIL_AFTER=1: `pr merge` merges, then exits 1; FAKE_GH_UNREADABLE=1: a merged train PR cannot be viewed.
const fs = require("node:fs");
const { execFileSync } = require("node:child_process");

const NAMES = ["check (ubuntu-latest)", "check (windows-latest)"];
const isTrain = (pr) => String(pr.headRefName).startsWith("trickster-train/");

function derivedChecks(c, pr) {
  const files = (c.inRemote("ls-tree", "-r", "--name-only", c.headOf(pr)) || "").split("\n");
  const has = (name) => files.includes(`A/ci-${name}`);
  if (has("none")) return [];
  const repo = has("otherrepo") ? "other/shop" : c.option("--repo") || "acme/shop";
  const bucket = has("red") ? "fail" : has("cancel") ? "cancel" : has("pending") ? "pending" : "pass";
  return NAMES.map((name) => ({ name, bucket: has("winred") && name === NAMES[1] ? "fail" : bucket, workflow: has("otherflow") ? "other" : "trickster-ci", event: "pull_request", link: `https://github.com/${repo}/actions/runs/${pr.number}/job/1` }));
}

function runView(c) {
  const pr = c.load(c.file, []).find((one) => String(one.number) === c.args[2]);
  if (!pr) { process.stderr.write("fake gh: no such run\n"); process.exitCode = 1; return; }
  const files = (c.inRemote("ls-tree", "-r", "--name-only", c.headOf(pr)) || "").split("\n");
  process.stdout.write(JSON.stringify({ headSha: files.includes("A/ci-badsha") ? "0".repeat(40) : c.headOf(pr) }));
}

const trainBranch = (c) => (c.inRemote("for-each-ref", "--sort=-creatordate", "--format=%(refname)", "refs/heads/trickster-train/") || "").split("\n")[0];
const push = (c, ref, tree) => { const head = c.inRemote("rev-parse", ref); c.remoteGit(["update-ref", ref, c.remoteGit(["commit-tree", `${tree || head}^{tree}`, "-p", head, "-m", "pushed meanwhile"]), head]); };
/** `ref`'s tree plus a code file (an empty or harmless commit keeps an approval, #1089) → the tree */
function withCode(c, ref, name) {
  const env = { ...process.env, GIT_INDEX_FILE: `${c.file}.member-index` };
  const git = (argv, input) => execFileSync("git", ["--git-dir", c.remote, ...argv], { encoding: "utf8", windowsHide: true, env, input }).trim();
  git(["read-tree", ref]);
  git(["update-index", "--add", "--cacheinfo", `100644,${git(["hash-object", "-w", "--stdin"], "module.exports = 1;\n")},${name}`]);
  return git(["write-tree"]);
}
const retarget = (c, base) => { const prs = c.load(c.file, []); prs.filter(isTrain).at(-1).baseRefName = base; c.save(c.file, prs); };
const setState = (state) => (c, n) => { const prs = c.load(c.file, []); const pr = prs.find((one) => String(one.number) === n); pr.state = state; c.save(c.file, prs); };
const ACTIONS = {
  base: (c) => c.foreignCommit("main"),
  member: (c, n) => { const ref = `refs/heads/feature/pr${n}`; push(c, ref, withCode(c, ref, `A/pushed-${n}.js`)); c.remoteGit(["update-ref", `refs/pull/${n}/head`, c.inRemote("rev-parse", `refs/heads/feature/pr${n}`)]); },
  merged: setState("MERGED"),
  closed: setState("CLOSED"),
  retarget,
  trainpush: (c) => push(c, trainBranch(c)),
  foreignpr: (c) => {
    const prs = c.load(c.file, []);
    prs.push({ number: Math.max(0, ...prs.map((pr) => pr.number)) + 1, state: "OPEN", title: "someone else's", body: "", headRefName: trainBranch(c).replace("refs/heads/", ""),
      headRefOid: c.inRemote("rev-parse", "refs/heads/main"), baseRefName: "main", url: "https://example.test/pr/foreign", stale: true, isCrossRepository: false });
    c.save(c.file, prs);
  },
  listdown: (c) => fs.writeFileSync(`${c.file}.listdown`, "1"), // from now on `pr list` fails (the post-merge repair cannot read GitHub)
  snap: (c, name) => { try { fs.copyFileSync(process.env.FAKE_GH_STATE_FILE, `${c.file}.snap-${name}`); } catch { /* none yet */ } },
  hold: (c) => { // FAKE_GH_AFTER_PUSH=hold: wait (polling, 60 s at most) until <file>.release exists
    fs.writeFileSync(`${c.file}.held`, "1");
    for (let i = 0; i < 1200 && !fs.existsSync(`${c.file}.release`); i += 1) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50);
  },
  checks: (c, kind) => {
    const pr = c.load(c.file, []).filter(isTrain).at(-1), table = c.load(`${c.file}.checks`, {});
    table[pr.number] = NAMES.map((name) => ({ name, bucket: kind === "winred" ? (name === NAMES[1] ? "fail" : "pass") : { red: "fail", pending: "pending" }[kind] || "cancel", workflow: "trickster-ci", event: "pull_request", link: `https://github.com/acme/shop/actions/runs/${pr.number}/job/1` }));
    c.save(`${c.file}.checks`, table);
  },
};

function after(c, when) {
  const spec = process.env[`FAKE_GH_AFTER_${when}`];
  if (!spec) return;
  const mark = `${c.file}.after-${when}`, seen = fs.existsSync(mark) ? Number(fs.readFileSync(mark, "utf8")) : 0;
  if (seen >= Number(process.env[`FAKE_GH_AFTER_${when}_N`] || 1)) return;
  fs.writeFileSync(mark, String(seen + 1));
  for (const action of spec.split(",")) { const [name, arg] = action.split(":"); ACTIONS[name](c, arg); }
}

/** a train branch's PR already open, or another head asked for: the pr create entry as GitHub makes it */
function createdAs(c, prs, entry) {
  if (isTrain(entry) && prs.some((pr) => pr.state === "OPEN" && pr.headRefName === entry.headRefName)) {
    process.stderr.write(`a pull request for branch "${entry.headRefName}" into branch "${entry.baseRefName}" already exists:\n`); process.exitCode = 1; return null;
  }
  return { ...entry, isCrossRepository: false, isDraft: c.args.includes("--draft"),
    ...(process.env.FAKE_GH_CREATE_HEAD ? { headRefOid: c.inRemote("rev-parse", "refs/heads/main"), stale: true } : {}) };
}

module.exports = { derivedChecks, runView, after, createdAs, isTrain };
