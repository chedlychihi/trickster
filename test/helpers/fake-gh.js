#!/usr/bin/env node
// A fake `gh` for the tests (spec Test plan: GitHub is faked), run through TRICKSTER_GH: `pr list` prints the PRs of
// the JSON file FAKE_GH_FILE, filtered by --state, --search closed: ranges and --limit, newest closures first.
// Each call is appended to FAKE_GH_FILE.calls (one line of arguments) so a test can count them. With FAKE_GH_REMOTE
// (a bare repository), an open PR's head follows its branch there (a fork PR, `fork: true`, keeps its own) and a
// status for a commit the remote lacks is refused with GitHub's 422, and `pr create` makes the PR's refs/pull/<n>/head
// there (the ref the merge gate fetches). FAKE_GH_MOVED_HEAD=<sha>: the PR's head on GitHub is now <sha> (a push after
// `pr view` answered), so a `pr merge --match-head-commit` naming any other commit is refused, as GitHub does.
const fs = require("node:fs");
const { execFileSync } = require("node:child_process");

const args = process.argv.slice(2);
const option = (name) => { const at = args.indexOf(name); return at < 0 ? undefined : args[at + 1]; };
const file = process.env.FAKE_GH_FILE;
const remote = process.env.FAKE_GH_REMOTE;
const inRemote = (...argv) => {
  try { return execFileSync("git", ["--git-dir", remote, ...argv], { encoding: "utf8", windowsHide: true, stdio: ["ignore", "pipe", "ignore"] }).trim(); } catch { return null; }
};
const headOf = (pr) => (remote && pr.state === "OPEN" && !pr.fork && !pr.stale ? inRemote("rev-parse", "--verify", "--quiet", `refs/heads/${pr.headRefName}`) || pr.headRefOid : pr.headRefOid);
if (file) fs.appendFileSync(`${file}.calls`, `${JSON.stringify(args)}\n`); // a scrubbed child (the watcher) has none
if (process.env.FAKE_GH_DOWN) { process.stderr.write("fake gh: could not connect\n"); process.exit(1); }
if (args[0] === "auth" && args[1] === "status") return;
if (args[0] !== "pr" || args[1] !== "list") { other(); return; }
if (fs.existsSync(`${file}.listdown`)) { process.stderr.write("fake gh: HTTP 502\n"); process.exitCode = 1; return; } // FAKE_GH_AFTER_MERGE=listdown
const prs = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : [];
// FAKE_GH_RACE: the first pr list shows nothing (the PR appears between list and create)
if (process.env.FAKE_GH_RACE && !fs.existsSync(`${file}.raced`)) { fs.writeFileSync(`${file}.raced`, "1"); process.stdout.write("[]"); return; }
const state = option("--state") || "open";
const ranges = [...(option("--search") || "").matchAll(/closed:(>=|<=|>|<)(\S+)/g)];
const closedAt = (pr) => Date.parse(pr.closedAt || pr.mergedAt || "");
const shown = prs.filter((pr) => !option("--head") || pr.headRefName === option("--head"))
  .filter((pr) => !option("--base") || pr.baseRefName === option("--base"))
  .filter((pr) => state === "all" || (state === "closed" ? pr.state !== "OPEN" : pr.state === state.toUpperCase()))
  .filter((pr) => ranges.every(([, op, date]) => {
    const at = closedAt(pr), bound = Date.parse(date);
    return op === ">=" ? at >= bound : op === "<=" ? at <= bound : op === ">" ? at > bound : at < bound;
  }))
  .sort((a, b) => closedAt(b) - closedAt(a) || b.number - a.number)
  .map((pr) => ({ isCrossRepository: false, ...pr, headRefOid: headOf(pr) })); // real gh always gives the field (#866: a missing one counts as a fork)
process.stdout.write(JSON.stringify(shown.slice(0, Number(option("--limit") || 30))));

function other() {
  if (require("./fake-gh-labels")(args, file)) return;
  const load = (name, fallback) => fs.existsSync(name) ? JSON.parse(fs.readFileSync(name, "utf8")) : fallback;
  const save = (name, value) => fs.writeFileSync(name, JSON.stringify(value));
  const answer = (value) => process.stdout.write(JSON.stringify(value));
  const git = (...argv) => execFileSync("git", argv, { encoding: "utf8", windowsHide: true }).trim();
  const c = { file, remote, args, option, inRemote, remoteGit, foreignCommit, headOf, load, save };
  const R = require("./fake-gh-runs");
  if (R(c)) return;
  if (args[0] === "run" && args[1] === "view") { R.headView(c); return; }
  if (args[0] === "api" && /^repos\/[^/]+\/[^/]+\/git\/(?:matching-)?refs\b/.test(args[1])) { refs(); return; }
  // #957: a repository with no variables, as GitHub answers for one; fake-gh-vars.js holds them
  // #1512: the login gh is signed in with, also the author of every PR that names none; FAKE_GH_LOGIN_DOWN: it cannot be read
  if (args[0] === "api" && args[1] === "user") {
    if (process.env.FAKE_GH_LOGIN_DOWN) { process.stderr.write("gh: Bad credentials (HTTP 401)\n"); process.exitCode = 1; return; }
    if (args.includes("-q") || args.includes("--jq")) process.stdout.write("me\n"); else answer({ login: "me" });
    return;
  }
  if (args[0] === "api" && /actions\/variables\//.test(args[1])) { process.stderr.write("gh: Not Found (HTTP 404)\n"); process.exitCode = 1; return; }
  if (args[0] === "api") {
    const sha = args[1].match(/(?:statuses|commits)\/([a-f0-9]+)/)?.[1];
    const name = `${file}.statuses`;
    const statuses = load(name, {});
    if (args.includes("--method") || args.includes("-X")) {
      if (process.env.FAKE_GH_POST_DOWN) { process.stderr.write("status post failed"); process.exitCode = 1; return; }
      if (remote && inRemote("cat-file", "-e", `${sha}^{commit}`) === null) {
        process.stderr.write("gh: No commit found for SHA: " + sha + " (HTTP 422)\n"); process.exitCode = 1; return;
      }
      const field = (key) => args.find((arg) => arg.startsWith(`${key}=`))?.slice(key.length + 1);
      const status = { context: field("context"), state: field("state"), description: field("description") };
      statuses[sha] = [status, ...(statuses[sha] || [])]; save(name, statuses); answer(status);
      // FAKE_GH_FOREIGN_ON_STATUS=<base>: the first status posted lets another merge land on <base> (a move while certifying)
      if (process.env.FAKE_GH_FOREIGN_ON_STATUS && remote && !fs.existsSync(`${file}.foreign-done`)) { fs.writeFileSync(`${file}.foreign-done`, "1"); foreignCommit(process.env.FAKE_GH_FOREIGN_ON_STATUS); }
    } else answer(statuses[sha] || []);
    return;
  }
  // gh issue list: the issues of FAKE_GH_FILE.issues ([{ number, title, state }]), open ones unless --state says else
  if (args[0] === "issue" && args[1] === "list") {
    const state = (option("--state") || "open").toUpperCase();
    answer(load(`${file}.issues`, []).filter((one) => state === "ALL" || (one.state || "OPEN") === state)); return;
  }
  if (args[0] === "issue" && args[1] === "comment") return;
  // gh pr comment <n> --body <text> | --body-file <f>: recorded in FAKE_GH_FILE.comments ({ pr, body } per line)
  if (args[0] === "pr" && args[1] === "comment") {
    const body = option("--body-file") ? fs.readFileSync(option("--body-file"), "utf8") : option("--body");
    fs.appendFileSync(`${file}.comments`, `${JSON.stringify({ pr: Number(args[2]), body })}\n`); return;
  }
  const prs = load(file, []);
  if (args[0] === "pr" && args[1] === "create") {
    if (process.env.FAKE_GH_RACE) { process.stderr.write(`a pull request for branch "${option("--head")}" into branch "${option("--base")}" already exists:\n`); process.exitCode = 1; return; }
    const branch = option("--head") || git("branch", "--show-current");
    const number = Math.max(0, ...prs.map((pr) => pr.number)) + 1;
    const head = (remote && inRemote("rev-parse", "--verify", "--quiet", `refs/heads/${branch}`)) || git("rev-parse", "HEAD");
    const pr = { number, state: "OPEN", title: option("--title"), body: option("--body-file") ? fs.readFileSync(option("--body-file"), "utf8") : option("--body") || "",
      headRefName: branch, headRefOid: head, baseRefName: option("--base"), url: `https://example.test/pr/${number}`, isCrossRepository: false, isDraft: args.includes("--draft") };
    if (remote) inRemote("update-ref", `refs/pull/${number}/head`, head);
    prs.push(pr); save(file, prs); process.stdout.write(`${pr.url}\n`); return;
  }
  const pr = prs.find((one) => String(one.number) === args[2] || one.headRefName === args[2]);
  // FAKE_GH_FOLLOW: as on GitHub, an open PR's head (pr view, checks, merge) and refs/pull/<n>/head follow a push to its branch
  if (pr && process.env.FAKE_GH_FOLLOW && remote) { pr.headRefOid = headOf(pr); if (pr.state === "OPEN") inRemote("update-ref", `refs/pull/${pr.number}/head`, pr.headRefOid); }
  if (args[0] === "pr" && args[1] === "edit" && pr) {
    if (option("--title")) pr.title = option("--title");
    if (option("--body-file")) pr.body = fs.readFileSync(option("--body-file"), "utf8");
    save(file, prs); return;
  }
  // mergeable: MERGEABLE; FAKE_GH_MERGE_REFUSE=<n> (below): CONFLICTING for PR #n, as GitHub's view says;
  // FAKE_GH_MERGEABLE=<n>:<state>,<state>…: PR #n's `--json mergeable` answers in turn (the last repeats), counted in FAKE_GH_FILE.mergeable
  if (args[0] === "pr" && args[1] === "view" && pr) {
    let mergeable = process.env.FAKE_GH_MERGE_REFUSE === String(pr.number) ? "CONFLICTING" : "MERGEABLE";
    const [number, states = ""] = (process.env.FAKE_GH_MERGEABLE || "").split(":");
    if (option("--json") === "mergeable" && number === String(pr.number)) {
      const seen = fs.existsSync(`${file}.mergeable`) ? Number(fs.readFileSync(`${file}.mergeable`, "utf8")) : 0;
      fs.writeFileSync(`${file}.mergeable`, String(seen + 1));
      const list = states.split(",");
      mergeable = list[Math.min(seen, list.length - 1)];
    }
    // as gh, labels only when --json asks for them (#957)
    answer({ isCrossRepository: false, author: { login: "me" }, ...pr, mergeable, labels: option("--json")?.split(",").includes("labels") ? pr.labels : undefined }); return;
  }
  // gh pr checks --json: FAKE_GH_FILE.checks maps a PR number to its checks; like gh, exit 1 when one failed or none
  // exist, 8 when one is pending (the JSON still printed)
  if (args[0] === "pr" && args[1] === "checks" && pr) {
    const name = `${file}.checks`;
    const text = fs.existsSync(name) ? fs.readFileSync(name, "utf8") : "{}";
    let checks;
    try { checks = JSON.parse(text)[pr.number] || (process.env.FAKE_GH_CI ? R.derivedChecks(c, pr) : []); } catch { process.stdout.write(text); process.exitCode = 1; return; }
    if (!checks.length) { process.stderr.write(`no checks reported on the '${pr.headRefName}' branch\n`); process.exitCode = 1; return; }
    // as gh, only the fields --json asks for
    const fields = option("--json")?.split(",");
    answer(fields ? checks.map((one) => Object.fromEntries(fields.filter((key) => key in one).map((key) => [key, one[key]]))) : checks);
    process.exitCode = checks.some((one) => one.bucket === "fail") ? 1 : checks.some((one) => one.bucket === "pending") ? 8 : 0;
    return;
  }
  // gh pr close <n> --comment <text>: the PR is CLOSED, its comment kept (the round-cap question's drop, #84)
  if (args[0] === "pr" && args[1] === "close" && pr) { pr.state = "CLOSED"; pr.closedAt = new Date().toISOString(); pr.closeComment = option("--comment"); save(file, prs); return; }
  if (args[0] === "pr" && args[1] === "ready" && pr) { pr.isDraft = false; save(file, prs); return; }
  if (args[0] === "pr" && args[1] === "merge" && pr) {
    if (pr.isDraft) { process.stderr.write("GraphQL: Pull request is still a draft (mergePullRequest)\n"); process.exitCode = 1; return; }
    const match = option("--match-head-commit"), current = process.env.FAKE_GH_MOVED_HEAD || pr.headRefOid;
    if (match && match !== current) { process.stderr.write("GraphQL: Head branch was modified. Review and try the merge again. (mergePullRequest)\n"); process.exitCode = 1; return; }
    // FAKE_GH_MERGE_REFUSE=<n>: GitHub refuses PR #n's merge (a conflict GitHub sees, as the 28-11 train met)
    if (process.env.FAKE_GH_MERGE_REFUSE === String(pr.number)) { process.stderr.write("GraphQL: Pull Request has merge conflicts (mergePullRequest)\n"); process.exitCode = 1; return; }
    let made = null;
    if (process.env.FAKE_GH_MERGE_COMMIT && remote) {
      made = mergeCommit(pr.baseRefName, current, `Merge pull request #${pr.number}`);
      if (!made) { process.stderr.write("GraphQL: Pull request is not mergeable (mergePullRequest)\n"); process.exitCode = 1; return; }
      if (process.env.FAKE_GH_FOREIGN_AFTER === String(pr.number)) foreignCommit(pr.baseRefName);
    }
    pr.state = "MERGED"; pr.mergedAt = new Date().toISOString(); pr.closedAt = pr.mergedAt;
    pr.mergeCommit = { oid: made || (process.env.FAKE_GH_FOLLOW ? current : pr.headRefOid) };
    pr.mergeBody = option("--body-file") ? fs.readFileSync(option("--body-file"), "utf8") : option("--body");
    // FAKE_GH_MERGE_BASE: the base branch in FAKE_GH_REMOTE moves to the merged head (what a clone then pulls)
    if (process.env.FAKE_GH_MERGE_BASE && remote) inRemote("update-ref", `refs/heads/${pr.baseRefName}`, pr.mergeCommit.oid);
    save(file, prs);
    if (process.env.FAKE_GH_AFTER_MERGE === "listdown") fs.writeFileSync(`${file}.listdown`, "1"); // `pr list` then fails: the post-merge repair cannot read GitHub
    if (process.env.FAKE_GH_MERGE_FAIL_AFTER) { process.stderr.write("fake gh: HTTP 502 after the merge\n"); process.exitCode = 1; }
    return;
  }
  // as GitHub: a PR number it does not know
  if (args[0] === "pr" && args[1] === "view") { process.stderr.write(`GraphQL: Could not resolve to a PullRequest with the number of ${args[2]}. (repository.pullRequest)\n`); process.exitCode = 1; return; }
  process.stderr.write(`fake gh: no ${args.join(" ")}\n`); process.exitCode = 1;
}

// FAKE_GH_MERGE_COMMIT: `pr merge --merge` makes GitHub's merge commit (base, then head) on the remote's base, null on a
// conflict; FAKE_GH_FOREIGN_AFTER=<n>: right after PR #n merges, another merge lands on the base (a commit adding foreign.txt)
function remoteGit(argv, extra = {}) {
  return execFileSync("git", ["--git-dir", remote, ...argv], { encoding: "utf8", windowsHide: true, stdio: ["pipe", "pipe", "ignore"],
    env: { ...process.env, GIT_AUTHOR_NAME: "gh", GIT_AUTHOR_EMAIL: "gh@example.test", GIT_COMMITTER_NAME: "gh", GIT_COMMITTER_EMAIL: "gh@example.test", ...extra } }).trim();
}
function mergeCommit(base, head, message) {
  const before = remoteGit(["rev-parse", `refs/heads/${base}`]);
  let tree;
  try { tree = remoteGit(["merge-tree", "--write-tree", before, head]).split("\n")[0]; } catch { return null; }
  const sha = remoteGit(["commit-tree", tree, "-p", before, "-p", head, "-m", message]);
  remoteGit(["update-ref", `refs/heads/${base}`, sha, before]);
  return sha;
}
function foreignCommit(base) {
  const before = remoteGit(["rev-parse", `refs/heads/${base}`]);
  const index = { GIT_INDEX_FILE: `${file}.foreign-index` };
  remoteGit(["read-tree", before], index);
  const blob = execFileSync("git", ["--git-dir", remote, "hash-object", "-w", "--stdin"], { input: "another merge\n", encoding: "utf8", windowsHide: true }).trim();
  remoteGit(["update-index", "--add", "--cacheinfo", `100644,${blob},foreign.txt`], index);
  const sha = remoteGit(["commit-tree", remoteGit(["write-tree"], index), "-p", before, "-m", "Merge pull request #99"]);
  remoteGit(["update-ref", `refs/heads/${base}`, sha, before]);
}

// gh api repos/<r>/git/refs: a POST (-f ref=… -f sha=…) creates the ref in FAKE_GH_REMOTE, GitHub's 422 when it exists
// (or FAKE_GH_TAG_TAKEN: another merge made it first); a GET of git/refs/<prefix> or git/matching-refs/<prefix> lists them
function refs() {
  const field = (key) => args.find((arg) => arg.startsWith(`${key}=`))?.slice(key.length + 1);
  const fail = (text) => { process.stderr.write(`gh: ${text} (HTTP 422)\n`); process.exitCode = 1; };
  if (args.includes("--method") || args.includes("-X") || field("ref")) {
    const ref = field("ref"), sha = field("sha");
    if (process.env.FAKE_GH_TAG_TAKEN || inRemote("rev-parse", "--verify", "--quiet", ref) !== null) return fail("Reference already exists");
    if (!sha || inRemote("cat-file", "-e", `${sha}^{commit}`) === null) return fail("Object does not exist");
    inRemote("update-ref", ref, sha);
    process.stdout.write(JSON.stringify({ ref, object: { sha, type: "commit" } })); return;
  }
  const prefix = `refs/${args[1].replace(/^repos\/[^/]+\/[^/]+\/git\/(?:matching-)?refs\/?/, "")}`;
  const listed = (inRemote("for-each-ref", "--format=%(refname) %(objectname)") || "").split("\n").filter(Boolean)
    .map((line) => line.split(" ")).filter(([ref]) => ref.startsWith(prefix));
  process.stdout.write(JSON.stringify(listed.map(([ref, sha]) => ({ ref, object: { sha, type: "commit" } }))));
}
