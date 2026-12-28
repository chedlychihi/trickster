// The dev channel of `trickster merge` (Flow 5, "Dev channel"): when the base's config has
// `channel: "dev"` and the project publishes dev versions (`publishes`, #764; a new plugin makes its first dev tag by
// hand), the PR's branch gets one commit "Version <next>-dev.<N>" (package.json and .claude-plugin/plugin.json,
// made with git plumbing: no checkout, no hook, never on the base; none when the head is already "Version <v>" or both
// files already carry <v>), pushed only once the merge gate is green on it (#278: a red gate pushes nothing, the PR's
// head stays as it was); the merge then certifies that head itself (the merge gate,
// the prGate status, the PR's checks), and after the merge tag v<version> goes on the merge commit through
// `gh api repos/<r>/git/refs`. A 422 (the tag exists: another merge won) stops, the merge kept. Tests:
// test/ship/setup-install-part3.test.js.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { git } = require("./context");
const Status = require("./status");
const { gh, ghJson } = require("../lib/gh");
const { readChecks, report, refusal, waitChecks } = require("./pr-checks");
const { localGate, versionParent, versionOnly, VERSION_FILES: FILES } = require("./merge-gate");
const { nextDevVersion } = require("../lib/dev-version");
const { isProtected, remoteBase } = require("../lib/branches");

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Channel "dev" only says which trickster versions a project takes: it releases only when its base has the plugin file and origin a dev tag (#764) */
function publishes(root, config, base) {
  return config.channel === "dev" && git(root, "ls-tree", remoteBase(base), "--", ".claude-plugin/plugin.json") !== ""
    && /\trefs\/tags\/v\d+\.\d+\.\d+-dev\.\d+\r?$/m.test(git(root, "ls-remote", "--tags", "origin"));
}

/** The version this merge takes, from the remote's tags (GitHub's, not this clone's) */
function nextVersion(ctx, repo) {
  const refs = ghJson(["api", `repos/${repo}/git/matching-refs/tags/v`], { cwd: ctx.root }) || [];
  return nextDevVersion(refs.map((one) => String(one.ref).replace(/^refs\/tags\//, "")));
}

/** A branch behind `onto` ({ sha, name }) merged up to date (as `git merge origin/<base>`, by plumbing, never a reset) */
function upToDate(root, pr, sha, onto) {
  if (!onto) return sha;
  try { git(root, "merge-base", "--is-ancestor", onto.sha, sha); return sha; } catch { /* behind: merged below */ }
  let tree;
  try { tree = git(root, "merge-tree", "--write-tree", "--name-only", "--no-messages", sha, onto.sha).split("\n")[0]; } catch (error) {
    if (error.status !== 1) throw error; // only status 1 is a conflict; a git error stays one
    const files = String(error.stdout || "").split(/\r?\n/).slice(1).filter(Boolean);
    throw Object.assign(new Error(`PR #${pr.number}'s branch ${pr.headRefName} is behind ${onto.name} and conflicts with it: merge ${onto.name} into it, then ship again. Nothing pushed`), { conflict: { base: onto.name.replace(/^origin\//, ""), files: files.length ? files : ["its files"] } });
  }
  return git(root, "commit-tree", tree, "-p", sha, "-p", onto.sha, "-m", `Merge ${onto.name} into ${pr.headRefName}`);
}

/** The commit "Version <version>" on `parent` (git plumbing, no checkout, no hook): `parent` itself when both files already carry it; `name` says whose head it is in an error */
function versionOn(root, parent, version, name) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster-bump-"));
  const plumb = (args, input) => execFileSync("git", args, { cwd: root, input, encoding: "utf8", windowsHide: true,
    env: { ...process.env, GIT_INDEX_FILE: path.join(dir, "index") }, stdio: ["pipe", "pipe", "pipe"] }).trim();
  try {
    const jsons = FILES.map((file) => {
      try { return JSON.parse(git(root, "show", `${parent}:${file}`)); } catch { throw new Error(`channel "dev" bumps ${FILES.join(" and ")}: ${file} is missing or not JSON on ${name}`); }
    });
    if (jsons.every((json) => json.version === version)) return parent; // the head already carries it: an empty commit would have no green status
    plumb(["read-tree", parent]);
    for (const [i, file] of FILES.entries()) {
      const blob = plumb(["hash-object", "-w", "--stdin"], `${JSON.stringify({ ...jsons[i], version }, null, 2)}\n`);
      plumb(["update-index", "--add", "--cacheinfo", `100644,${blob},${file}`]);
    }
    return plumb(["commit-tree", plumb(["write-tree"]), "-p", parent, "-m", `Version ${version}`]);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

/** The commit "Version <version>" on the PR's head (merged up to date with `onto` first), local only (pushed after a green gate); the head itself when it is one */
function bump(ctx, pr, version, onto) {
  const { root } = ctx, ref = `refs/trickster-merge/${process.pid}`;
  try {
    try { git(root, "fetch", "--quiet", "origin", `+refs/pull/${pr.number}/head:${ref}`); } catch { throw new Error(`could not fetch PR #${pr.number}'s head from origin for the version commit`); }
    const sha = pr.headRefOid.toLowerCase();
    if (git(root, "rev-parse", ref).toLowerCase() !== sha) throw new Error(`PR #${pr.number} head moved during the merge; run trickster merge ${pr.number} again`);
    if (git(root, "log", "-1", "--format=%s", sha) === `Version ${version}`) return sha; // a merge that stopped after its bump
    return versionOn(root, upToDate(root, pr, sha, onto), version, `PR #${pr.number}'s head`);
  } finally { try { git(root, "update-ref", "-d", ref); } catch { /* never fetched */ } }
}

/** Pushes the gated version commit to the PR's branch (a fast-forward: a head that moved since refuses it) */
function push(ctx, pr, commit, version) {
  try { git(ctx.root, "push", "--quiet", "origin", `${commit}:refs/heads/${pr.headRefName}`); } catch (error) {
    throw new Error(`could not push the version commit to ${pr.headRefName} (${error.message.split("\n")[0]}); run trickster merge ${pr.number} again`);
  }
  require("./own-start").moved(ctx, commit);
  console.log(`Version ${version}: committed ${commit.slice(0, 7)} on ${pr.headRefName}`);
}

/** Waits until GitHub shows `sha` as the PR's head */
async function shown(ctx, repo, number, sha) {
  for (let tries = 0; ; tries += 1) {
    if (ghJson(["pr", "view", String(number), "--repo", repo, "--json", "headRefOid"], { cwd: ctx.root }).headRefOid === sha) return;
    if (tries >= 30) throw new Error(`PR #${number} does not show the version commit ${sha.slice(0, 7)} yet; run trickster merge ${number} again`);
    await pause(2000);
  }
}

/** GitHub would merge the PR: no Version commit is left pushed on a branch it refuses (#312). GitHub computes
 * `mergeable` lazily (UNKNOWN at first): asked again for 30 s (TRICKSTER_MERGEABLE_WAIT_MS); still UNKNOWN then is refused too */
async function mergeable(ctx, repo, pr) {
  const wait = Number(process.env.TRICKSTER_MERGEABLE_WAIT_MS) || 30000;
  const end = Date.now() + wait;
  for (;;) {
    const state = ghJson(["pr", "view", String(pr.number), "--repo", repo, "--json", "mergeable"], { cwd: ctx.root })?.mergeable;
    if (state === "MERGEABLE") return;
    if (state === "CONFLICTING") throw new Error(`PR #${pr.number} has merge conflicts with its base on GitHub: the Version commit is not pushed; resolve them on ${pr.headRefName} and ship again`);
    if (Date.now() > end) throw new Error(`PR #${pr.number}'s mergeability is still ${state || "UNKNOWN"} on GitHub after ${wait / 1000} s: the Version commit is not pushed; run trickster merge again`);
    await pause(2000);
  }
}

/** The PR's checks once each required name reported and none of its entries is pending; a non-required check is never waited for (#445) */
async function settled(ctx, repo, number, required, { now = Date.now, sleep = pause, pendingOk = false } = {}) {
  const end = now() + 30 * 60000;
  for (;;) {
    const result = readChecks(ctx, repo, number);
    const waiting = !result.error && required.some((name) => !result.checks.some((one) => one.name === name) || (!pendingOk && result.checks.some((one) => one.name === name && one.bucket === "pending")));
    if (!waiting || now() > end) return result;
    await sleep(15000);
  }
}

/** The version commit on the PR's head, local and ungated: { head, version } (head: the PR's own when it needs none);
 * onto ({ sha, name }): a branch behind it is merged up to date first (#312) */
function versionCommit(ctx, gate, repo, pr, onto) {
  // the bump is pushed to origin's branch of that name: a fork's branch is not there, a protected one is never written
  if (pr.isCrossRepository) throw new Error(`PR #${pr.number} comes from a fork: channel "dev" commits the version on the PR's branch in origin; merge it from a branch of origin. Nothing pushed`);
  if (isProtected(gate.config, pr.headRefName)) throw new Error(`PR #${pr.number}'s head ${pr.headRefName} is a protected branch: channel "dev" never commits the version there; merge it from a work branch. Nothing pushed`);
  const version = nextVersion(ctx, repo);
  const head = bump(ctx, pr, version, onto);
  return { head: head === pr.headRefOid.toLowerCase() ? pr.headRefOid : head, version };
}

/** Value 1 of docs/specs/one-check-per-merge.md: can the version commit `head` carry the PR head's green? null: no; "" case a (versionParent
 * is the PR's head); case b (the merge-in of the judged main commit `since` and the PR's head): the line's tail */
function carrying(root, head, pr, since) {
  const parent = versionParent(root, head), from = pr.headRefOid.toLowerCase();
  if (!parent || head.toLowerCase() === from) return null;
  if (parent === from) return "";
  const parents = git(root, "rev-list", "--parents", "-n", "1", parent).split(" ").slice(1);
  // main's bump may change the version field only: a version file changed in another way by main is no case b (value 3)
  return since && parents.length === 2 && parents[0] === from && parents[1] === since && versionOnly(root, from, parent, FILES) ? ", main merged in (no shared file)" : null;
}

/** Is `commit` in `head`? Unreadable: no */
function holds(root, commit, head) { try { git(root, "merge-base", "--is-ancestor", commit, head); return true; } catch { return false; } }

/** The head to merge and its version: the bump commit, certified (merge gate, status posted, checks read). On the github route a commit that can
 * carry (value 1) waits once on the PR's own head, then pushes and merges without a second wait → { head, version, carried } */
async function devHead(ctx, gate, repo, pr, before, { wait = true } = {}) {
  const base = pr.baseRefName || gate.config.branches.base, route = gate.config.prGate.ci === "github" && !gate.githubFallback;
  const fetchBase = () => git(ctx.root, "fetch", "--quiet", "origin", `+refs/heads/${base}:${remoteBase(base)}`);
  const build = () => {
    fetchBase();
    const onto = { sha: git(ctx.root, "rev-parse", remoteBase(base)), name: `origin/${base}` };
    // #866: a head behind cleanly gets its Version commit on itself: no merge-in, unless main bumped the version files (its bump would clash with ours)
    const github = gate.config.prGate.ci === "github", said = {};
    const clear = github && require("./ci-merge").acceptBehind(ctx, gate, pr, { said }), accepted = route && clear;
    const merged = accepted?.versionTouched ? { ...onto, sha: accepted.since } : onto; // case b merges the commit acceptBehind judged
    const built = versionCommit(ctx, gate, repo, pr, accepted && !accepted.versionTouched ? null : merged);
    // #1232: the story test guards a merge-in acceptBehind did not accept; local only so far, nothing is pushed
    if (github && !clear && !holds(ctx.root, onto.sha, pr.headRefOid)) require("./bring-in").ownerMerges(ctx, gate.config, pr, base, said.why);
    return { ...built, since: merged.sha, carry: route ? carrying(ctx.root, built.head, pr, accepted?.versionTouched ? accepted.since : null) : null }; // a main commit acceptBehind did not accept is never carried
  };
  let built = build();
  const required = gate.config.prGate.requiredChecks;
  if (built.carry !== null) {
    if (wait) await waitChecks(ctx, repo, pr, required, { minutes: gate.config.prGate.ciWaitMinutes, list: required }); // the one wait: the PR's own head, before any push
    else { const why = refusal(readChecks(ctx, repo, pr.number), required, { anyRed: true, repo, list: required, github: repo }); if (why) throw new Error(why); }
    if (pr.isDraft) { // #1157: opened before the push, when the new head's checks are not yet pending
      pr.isDraft = require("./opens-green").open({ ...ctx, config: gate.config }, repo, pr, { required }).isDraft; // only the draft state: a moved head is never adopted
      if (pr.isDraft) throw new Error(`PR ${pr.number} is still a draft, it was not opened: nothing pushed; run trickster merge ${pr.number} again, or open it on GitHub`);
    }
    built = build(); // main may have moved during the wait: judged again, once
    fetchBase();
    if (built.carry && git(ctx.root, "rev-parse", remoteBase(base)) !== built.since) built.carry = null; // moved a second time: the new head waits for its own checks
  }
  const { head, version } = built;
  if (!route) { // the one gate of a dev merge, on the Version commit (#733)
    try { await localGate(ctx, gate, { ...pr, headRefOid: head }, { local: head !== pr.headRefOid }); } catch (error) {
      if (error.red && head !== pr.headRefOid) error.message += `\n(${head.slice(0, 7)} is the Version commit of PR #${pr.number} at ${pr.headRefOid.slice(0, 7)}, not pushed)`;
      throw error;
    }
  }
  if (head === pr.headRefOid) return { head, version };
  if (built.carry === null) return { head: await publish(ctx, gate, repo, pr, { head, version, before }), version };
  await mergeable(ctx, repo, pr);
  if (built.carry) { // case b: the head holds main, so the later "behind" check never marks this merge (value 3)
    try { require("../story/behind-marks").mark(ctx.state, pr.number); } catch (error) { throw new Error(`behind ${base} not accepted: the mark of this merge is not written (${String(error.message).slice(0, 120)}); nothing pushed`); }
  }
  push(ctx, pr, head, version);
  await shown(ctx, repo, pr.number, head);
  await settled(ctx, repo, pr.number, required, { pendingOk: true }); // the new head's checks need only be listed
  console.log(`Version commit ${head.slice(0, 7)}: checks carried from ${pr.headRefOid.slice(0, 7)}, only the version number changed${built.carry}`);
  return { head, version, carried: true };
}

/** Pushes and certifies the gated version commit; a version-only head carries its checked parent's required checks */
async function publish(ctx, gate, repo, pr, { head, version, before }) {
  await mergeable(ctx, repo, pr);
  push(ctx, pr, head, version);
  await shown(ctx, repo, pr.number, head);
  if (require("./proof").byProfile(gate, gate.proof)) return head; // the full local/tip run is the only reader, unless requiredChecks is named (#870)
  const required = gate.config.prGate.requiredChecks;
  if (gate.config.prGate.ci === "github") {
    if (!gate.githubFallback) await waitChecks(ctx, repo, { ...pr, headRefOid: head }, required, { minutes: gate.config.prGate.ciWaitMinutes, list: required });
    return head;
  }
  Status.post({ ...ctx, config: gate.config }, head);
  const kinds = { repo, list: required };
  const carries = versionParent(ctx.root, head) === pr.headRefOid && !refusal(before, required, kinds);
  // carried checks need only be listed: GitHub creates a fresh head's check runs a moment after the push
  const checks = await settled(ctx, repo, pr.number, required, { pendingOk: carries });
  report(checks, required, kinds);
  const red = refusal(checks, required, { anyRed: true, parentGreen: carries ? required : [], ...kinds });
  if (red) throw new Error(`${red} (the version commit ${head.slice(0, 7)} is on ${pr.headRefName})`);
  return head;
}

/** `work`, up to 3 tries 2 s apart (#1484); GitHub's own no (HTTP 4xx) is final */
function again(work) {
  for (let left = 2; ; left -= 1) {
    try { return work(); } catch (error) { if (!left || /HTTP 4\d\d/.test(error.message)) throw error; }
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 2000);
  }
}

/** Tag v<version> on the PR's merge commit; never moved, never retried under another number */
function tagMerge(ctx, repo, number, version) {
  const at = { cwd: ctx.root }, ref = `refs/tags/v${version}`;
  const sha = again(() => {
    const oid = ghJson(["pr", "view", String(number), "--repo", repo, "--json", "mergeCommit"], at)?.mergeCommit?.oid;
    if (!oid) throw new Error(`PR #${number} merged, but GitHub names no merge commit: tag v${version} not created`);
    return oid;
  });
  const made = () => { try { return ghJson(["api", `repos/${repo}/git/matching-refs/tags/v${version}`], at).some((one) => one.ref === ref && one.object.sha === sha); } catch { return false; } };
  try {
    again(() => { try { gh(["api", `repos/${repo}/git/refs`, "--method", "POST", "-f", `ref=${ref}`, "-f", `sha=${sha}`], at); } catch (error) { if (!made()) throw error; } });
  } catch (error) {
    throw new Error(`PR #${number} merged, but tag v${version} was not created: ${error.message}. The merge is kept; the next merge takes the next number`);
  }
  console.log(`Tagged v${version} on ${sha.slice(0, 7)}`);
}

module.exports = { upToDate, publishes, settled, devHead, versionCommit, publish, tagMerge };
