// Value 3 of docs/specs/own-cleanup.md: may a story's worktree, local branch and GitHub branch go, and if not, why. One
// function, read only, used by `trickster worktree remove` and by the cleanup after a merge (worktree-do.js). Anything
// that cannot be read keeps everything of that story. Tests: test/*/own-cleanup*.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { gitWith } = require("../ship/context");
const { ghJson } = require("../lib/gh");
const { isProtected } = require("../lib/branches");
const { clean } = require("../ship/pr-checks");
const { openStore } = require("./store");
const { parseRef } = require("./clone");
const { reposBelow, repoHolds, agentsOf } = require("./worktree-below");
const { PICS, linked, unheld } = require("../lib/shelf");

const local = gitWith(20000), net = gitWith(60000); // the fetch and the pushes are network calls
const HOURS = 3600000;
const real = (dir) => { try { return fs.realpathSync.native(dir); } catch { return path.resolve(dir); } };
const same = (a, b) => process.platform === "win32" ? real(a).toLowerCase() === real(b).toLowerCase() : real(a) === real(b);
const inside = (dir, folder) => { const rel = path.relative(real(dir), real(folder)); return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel)); };
const first = (error) => clean(String(error.stderr || error.message).trim().split(/\r?\n/)[0]).slice(0, error.whole ? undefined : 120); // whole: it names a file to act on
const s7 = (sha) => String(sha).slice(0, 7);
const keep = (why) => ({ go: false, why });
/** every part kept for one reason (what could not be read, or why the story does not count): the parts are not known to exist */
const none = (id, why) => ({ id, unread: true, tree: keep(why), local: keep(why), remote: keep(why) });

/** The folders git lists: [{ path, branch (short name or null), locked (its reason, "" without one, or null) }], the main folder first */
const listTrees = (root) => local(root, "worktree", "list", "--porcelain").split(/\r?\n\r?\n/).map((block) => ({ path: /^worktree (.*)$/m.exec(block)?.[1],
  branch: /^branch refs\/heads\/(.*)$/m.exec(block)?.[1] || null, locked: /^locked(?: (.*))?$/m.exec(block)?.[1] ?? (/^locked/m.test(block) ? "" : null) })).filter((one) => one.path);

/** What is in a folder, links never followed: { links, files, newest } (`.git` skipped) */
function scan(dir, found = { links: [], files: 0, newest: 0 }) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === ".git") continue;
    const file = path.join(dir, entry.name);
    if (entry.isSymbolicLink()) { found.links.push(file); continue; }
    found.newest = Math.max(found.newest, fs.lstatSync(file).mtimeMs);
    if (entry.isDirectory()) scan(file, found); else found.files += 1;
  }
  return found;
}

/** `git status` of a folder: { changed, deleted, untracked, ignored (files, links left out), dirs (the ignored folders, links left out) }; a link is never work */
function statusOf(dir) {
  const out = local(dir, "status", "--porcelain=v1", "-z", "--untracked-files=all", "--ignored=matching").split("\0").filter(Boolean);
  const found = { changed: 0, deleted: 0, untracked: 0, ignored: 0, dirs: [] };
  for (let at = 0; at < out.length; at += 1) {
    const mark = out[at].slice(0, 2), name = out[at].slice(3).replace(/\/$/, "");
    if (/^[RC]/.test(mark)) at += 1; // a rename lists its old name after it
    const file = path.join(dir, name);
    let stat = null;
    try { stat = fs.lstatSync(file); } catch (error) { stat = null; } // deleted: a change
    if (stat?.isSymbolicLink()) continue;
    if (mark === "!!") {
      found.ignored += stat?.isDirectory() ? scan(file).files : 1;
      if (stat?.isDirectory()) found.dirs.push(file);
    } else if (mark === "??") found.untracked += 1;
    else {
      found.changed += 1;
      if (/^( D|D |DD)$/.test(mark)) found.deleted += 1;
    }
  }
  return found;
}

/** Only git's interrupted initialization lock expires; an unreadable or linked lock stays. */
function staleLock(dir) {
  try {
    const file = path.join(local(dir, "rev-parse", "--absolute-git-dir"), "locked"), stat = fs.lstatSync(file);
    return stat.isFile() && Date.now() - stat.mtimeMs > HOURS && fs.readFileSync(file, "utf8").replace(/\r?\n$/, "") === "initializing";
  } catch { return false; }
}

/** The ignored drawings of a folder whose bytes git does not hold, links left out */
function unsavedDrawings(dir) {
  if (!fs.existsSync(path.join(dir, PICS))) return [];
  const listed = local(dir, "-c", "core.quotepath=false", "ls-files", "-z", "--others", "--ignored", "--exclude-standard", "--", PICS).split("\0").filter(Boolean);
  return unheld(dir, listed.filter((file) => !linked(dir, file)));
}

/** A Claude session active in the folder (or below it) in the last 12 hours, from <state>/transcript-path.json ({ "<cwd>": { at } }, written at every prompt) → the reason, or null; a record that cannot be read keeps */
function sessionIn(ctx, dir) {
  const file = path.join(ctx.state, "transcript-path.json");
  if (!fs.existsSync(file)) return null;
  try {
    const seen = Object.entries(JSON.parse(fs.readFileSync(file, "utf8")) || {}).some(([cwd, one]) => inside(dir, path.resolve(cwd)) && Date.now() - Date.parse(one?.at) < 12 * HOURS);
    return seen ? "a Claude session is open in it" : null;
  } catch (error) { return "the record of Claude sessions cannot be read"; }
}

/** Where `<dir>/.git` points: itself when it is a folder, else its `gitdir:` line */
function gitDirOf(dir) {
  const at = path.join(dir, ".git");
  return fs.lstatSync(at).isDirectory() ? at : path.resolve(dir, fs.readFileSync(at, "utf8").replace(/^gitdir:\s*/, "").trim());
}

/** Is `dir` a worktree of the repository of `main`, told by its own files with no git start: its `.git` and git's record point at each other */
function ownWorktree(dir, main) {
  try {
    const admin = gitDirOf(dir), back = path.resolve(admin, fs.readFileSync(path.join(admin, "gitdir"), "utf8").trim());
    // a submodule or --separate-git-dir: git lists the git folder itself as main
    const common = fs.existsSync(path.join(main, ".git")) ? gitDirOf(main) : main;
    return same(path.dirname(admin), path.join(common, "worktrees")) && same(path.dirname(back), dir);
  } catch { return false; }
}

/** May the folder `held` of the story go? → { go, why, dir, ignored, unlock } (unlock is only permission to recheck a stale lock) */
function judgeTree(ctx, held, main, { story, facts, wait, trees }) {
  const dir = held.path, out = (why) => ({ go: false, why, dir });
  if (!fs.existsSync(dir)) return out("its folder is missing: run git worktree prune");
  if (fs.lstatSync(dir).isSymbolicLink()) return out("it is a link");
  if (same(dir, main)) return out("it is the main folder");
  if (!ownWorktree(dir, main)) return out("it is not a worktree of this repository");
  const unlock = held.locked === "initializing" && staleLock(dir);
  if (held.locked !== null && held.locked !== undefined && !unlock) return out(`it is locked${held.locked ? `: ${clean(held.locked).slice(0, 80)}` : ""}`);
  const all = (why) => ({ ...out(why), all: true }); // all: the GitHub branch stays too
  if (inside(dir, process.cwd()) || same(dir, ctx.root)) return out("the command runs from it");
  const at = story.agent ? require("./history").agentAtOf(story, facts) : null;
  if (at && Date.now() - Date.parse(at) < 12 * HOURS) return out("an agent works on it");
  const running = agentsOf(ctx); // a worktree of the story a listed agent younger than 12 hours works on stays (sync.js clears story.agent once the story is resolved)
  if (!running) return out("the list of running agents cannot be read");
  if (story.id && running.some((one) => Number(/^#(\d+)/.exec(one.job || "")?.[1]) === story.id && !(Date.now() - Date.parse(one.since) >= 12 * HOURS))) return out("an agent works on it"); // a time that cannot be read counts as young
  const open = sessionIn(ctx, dir);
  if (open) return out(open);
  const status = statusOf(dir);
  if (status.changed > status.deleted) return out("a changed file in it");
  if (status.untracked) return out("an untracked file in it");
  if (status.deleted) return out("only deleted files in it (a removal or checkout stopped halfway): restore or delete it by hand");
  const unsaved = unsavedDrawings(dir); // #1252: git deletes an ignored file without a word
  if (unsaved.length) return out(`a drawing never saved in it: ${unsaved.join(", ")} (trickster story drawings save <spec> <file>)`);
  const inner = (trees || listTrees(ctx.root)).find((one) => !same(one.path, dir) && inside(dir, one.path));
  if (inner) return all(`the worktree ${path.basename(inner.path)} lies inside it`);
  for (const below of status.dirs) { // work below an ignored folder: a repository of its own at any depth
    let repos;
    try { repos = reposBelow(below); } catch (error) { return all(`the ignored folder ${path.basename(below)} cannot be read`); }
    for (const repo of repos) {
      const holds = repoHolds(repo);
      if (holds === "cannot be read") return all(`the git repository in ${path.basename(repo)} cannot be read`);
      if (holds) return all(`an ignored folder holds a git repository (${path.basename(repo)}) with ${holds}`);
    }
  }
  if (wait && scan(dir).newest > Date.now() - 2 * HOURS) return out("a file in it changed in the last 2 hours");
  return { go: true, dir, ignored: status.ignored, unlock };
}

/**
 * The verdict for one story (`arg`: its id or ref). `merged` ({ number, head, from }): this command's merge or its retry record;
 * `head` is what it merged, `from` the PR's head before its Version commit, so a local branch one commit behind may go
 * at `from`. A local tip that is in the base may go too (docs/specs/tidy-once.md). `wait` keeps the sweep's 2-hour wait on even with a record.
 * → { id, branch, number, local, remote, tree } each { go, why, sha | dir, exists }; `unread`: nothing was read far enough
 */
function judge(ctx, arg, { merged = null, wait = !merged, config = ctx.config } = {}) {
  let store, story;
  try {
    store = openStore(ctx.root, { config: ctx.config });
    const ref = parseRef(arg), items = store.read().items;
    if (!ref) return none(arg, `${arg} is not a story`);
    if (ref.clone && ref.clone !== store.clone()) return none(arg, `story ${arg} belongs to another clone`);
    story = items.find((one) => one.id === ref.id);
    if (!story) return none(arg, `no story ${arg}`);
  } catch (error) { return none(arg, `the story list cannot be read (${first(error)})`); }
  const id = story.id, { branch, pr: number } = story.link || {};
  if (!branch) return none(id, "the story has no branch");
  if (!number) return none(id, "no PR is linked to the story");
  if (merged && merged.number !== number) return none(id, `PR #${merged.number} is not the story's linked PR #${number}`);
  if (!ctx.repo) return none(id, "git cannot be read (origin is not a GitHub owner/repo URL)");
  const github = (args) => ghJson(["pr", args[0], ...(args[0] === "view" ? [String(number)] : []), "--repo", ctx.repo, ...args.slice(1)], { cwd: ctx.root, timeout: 30000 });
  let pr;
  try { pr = github(["view", "--json", "state,headRefName,headRefOid,baseRefName,author"]); } catch (error) { return none(id, `GitHub cannot be read (${first(error)})`); }
  if (pr?.state !== "MERGED") return none(id, `PR #${number} is not merged on GitHub`);
  if (branch === `pull/${number}/head`) return { id, branch, number, merged: true, tree: { exists: false }, local: { exists: false }, remote: { exists: false } }; // #1512: GitHub's ref, nothing to clean
  if (pr.headRefName !== branch) return none(id, `PR #${number}'s branch ${clean(pr.headRefName)} does not match the story's branch ${branch}`);
  const head = String(pr.headRefOid).toLowerCase(), base = pr.baseRefName;
  let have, trees;
  try {
    net(ctx.root, "fetch", "--quiet", "origin", `+refs/heads/${base}:refs/remotes/origin/${base}`);
    const remote = net(ctx.root, "ls-remote", "--heads", "origin", `refs/heads/${branch}`).split(/\r?\n/).map((line) => line.split("\t")).find(([, name]) => name === `refs/heads/${branch}`);
    have = { local: local(ctx.root, "for-each-ref", "--format=%(objectname)", `refs/heads/${branch}`).toLowerCase() || null, remote: remote?.[0].toLowerCase() || null };
    trees = listTrees(ctx.root);
  } catch (error) { return none(id, `git cannot be read (${first(error)})`); }
  const held = trees.find((one) => one.branch === branch);
  const parts = (why) => ({ id, branch, number, merged: true, tree: held ? keep(why) : { exists: false }, local: have.local ? keep(why) : { exists: false }, remote: have.remote ? keep(why) : { exists: false } });
  const mine = new Set([head]);
  if (merged?.from && String(merged.head).toLowerCase() === head) mine.add(String(merged.from).toLowerCase()); // the Version commit this merge made
  if (have.remote && have.remote !== head) return parts(`GitHub branch moved since the merge (at ${s7(have.remote)}, the PR's last commit is ${s7(head)})`);
  try {
    const inBase = (sha) => {
      try { local(ctx.root, "merge-base", "--is-ancestor", sha, `refs/remotes/origin/${base}`); return true; } catch (error) {
        if (error.status === 1) return false;
        throw error;
      }
    };
    if (have.local && !mine.has(have.local) && !inBase(have.local)) return parts(`local branch moved since the merge (at ${s7(have.local)}, the PR's last commit is ${s7(head)})`);
    for (const sha of new Set([have.local, have.remote].filter(Boolean))) if (!inBase(sha)) return parts("merged as a new commit, remove by hand");
  } catch (error) { return none(id, `git cannot be read (${first(error)})`); }
  if (isProtected(config, branch)) return parts("a protected branch");
  let open;
  try { open = github(["list", "--state", "open", "--limit", "200", "--json", "number,headRefName,baseRefName"]); } catch (error) { return none(id, `GitHub cannot be read (${first(error)})`); }
  if (!Array.isArray(open) || open.length >= 200) return none(id, "GitHub cannot be read (the list of open PRs is not complete)");
  const built = open.find((one) => one.number !== number && (one.baseRefName === branch || one.headRefName === branch));
  if (built) return parts(`open PR #${built.number} is built on it`);
  let tree = { exists: false };
  if (held) {
    try {
      const facts = require("./facts").readFacts(store.factsFile).facts.filter((one) => [String(id), require("./clone").refOf(id, store.clone())].includes(String(one.story)));
      tree = { exists: true, ...judgeTree(ctx, held, trees[0].path, { story, facts, wait, trees }) };
    } catch (error) { tree = { exists: true, ...keep(`git cannot be read (${first(error)})`) }; }
  }
  const stays = held && !tree.go ? keep(tree.why) : null;
  // #1512: a branch goes only when the PR is the user's own (the question the merge asks before a push)
  let theirs = null;
  if (have.local || have.remote) try {
    if (!require("../ship/behind-ok").isOwn(ctx, { number, headRefName: branch, author: pr.author })) theirs = keep(`PR #${number} is ${clean(pr.author?.login || "another person")}'s`);
  } catch { theirs = keep("your GitHub login cannot be read"); }
  return { id, branch, number, base, main: trees[0].path, merged: true, tree,
    local: have.local ? (theirs || stays || { go: true, sha: have.local }) : { exists: false }, remote: have.remote ? (theirs || (tree.all ? stays : { go: true, sha: have.remote })) : { exists: false } };
}

module.exports = { unsavedDrawings, statusOf, staleLock, judge, judgeTree, listTrees, scan, first, keep, local, net, same };
