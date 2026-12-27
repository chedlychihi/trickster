// #973 (docs/specs/short-route.md): one rule reads the branch's diff and names the path, short | normal | risky. It never
// reads a story's kind, route or card; an unread diff or base is normal. Read by next, ship, merge, the approval and the
// in-flight caps. Tests: test/unit/short-path.test.js, test/ship/short-path.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { git } = require("../ship/context");
const { branchCommits, isDocsFile, baseRef } = require("./feature-tests");
const { slash, names } = require("./files");
const { riskyHit } = require("../story/route");
const { parseConfig, loadConfig, CONFIG_FILE } = require("../lib/config");
const { profileOf } = require("../lib/workflow-mode");
const { diskPaths } = require("../../hooks/stub-parts");

const STEERING = /(?:^|\/)(?:claude|claude\.local|agents)\.md$|^(?:\.claude|agents|skills|rules|docs\/rules)\/|(?:^|\/)\.claude\/commands\/.+\.md$|^commands\/.+\.md$/;
const LOADS = /(?:^|[\s(])@(?:~?\.{0,2}\/|[\w-]+\/|[\w./-]*\.[A-Za-z0-9]+)[^\s)`'"]*|!`[^`]*`?/g;

const lower = (file) => slash(String(file)).replace(/^\.\//, "").toLowerCase();
const show = (root, rev, file) => { try { return git(root, "show", `${rev}:${file}`).replace(/\r\n/g, "\n"); } catch { return ""; } };
const loads = (lines) => lines.flatMap((line) => line.match(LOADS) || []).map((one) => one.trim().replace(/^\(/, "").replace(/[.,;:]+$/, "")).sort();
/** A text that does not run: any .md, or a document or picture under docs/ */
const isText = (file, config) => /\.md$/i.test(file) || isDocsFile(file, config);

/** The base's config at its fetched ref; the clone's own shortLines counts when lower */
function baseOf(root, store) {
  const { base, live } = store.config.branches;
  let ref, name = base;
  try { ref = baseRef(root, base); } catch (error) { if (!/^base branch not found/.test(error.message)) throw error; ref = baseRef(root, name = live); } // a single-branch repository keeps the default base
  const at = { ...store, config: { ...store.config, branches: { ...store.config.branches, base: name } } };
  const config = parseConfig(git(root, "show", `${ref}:${CONFIG_FILE}`), `${ref}:${CONFIG_FILE}`);
  const limit = Math.min(...[config, loadConfig(root) || config].map((one) => profileOf(root, one).shortLines ?? 0));
  return { ref, config, limit, at };
}

/** The reviewer roles that read a change: the one list */
const READERS = ["card", "security"];
/** readersOf's null (today's rule) asks the card-reviewer: read one way by merge and settle */
const askedOf = (readers) => readers || ["card"];
/** Whether the story was reviewed before: a card verdict, or one of another reader given where named(sha), the diff, asked for a reader */
function reviewedBefore(list, refs, named) {
  const of = (role) => list.filter((one) => one.kind === "verdict" && refs.includes(String(one.story)) && one.data?.role === `${role}-reviewer`);
  return of("card").length > 0 || READERS.some((role) => of(role).some((one) => named(String(one.data.sha))));
}

const real = (file) => { try { return fs.realpathSync.native(file); } catch { return file; } };
const within = (top, file) => { const rel = path.relative(top, file); return rel.split(path.sep)[0] !== ".." && !path.isAbsolute(rel); };
// a missing file (the change deletes it) resolves through its nearest existing parent
const realNear = (file) => { try { return fs.realpathSync.native(file); } catch { const up = path.dirname(file); return up === file ? file : path.join(realNear(up), path.basename(file)); } };
/** #1230: a configured path's repository-relative names; none outside every checkout (git refuses such a path). Its own
 * checkout is read from disk (main or any worktree, nested ones too), so no git starts */
function repoNames(root, file) {
  const at = path.resolve(root, slash(file)), to = realNear(at);
  let dir = path.dirname(to);
  while (!fs.existsSync(dir) && path.dirname(dir) !== dir) dir = path.dirname(dir); // a folder the change deletes
  const there = diskPaths(dir, {}), here = diskPaths(root, {});
  const names = within(root, at) ? [path.relative(root, at)] : [];
  if (there && here && real(there.common) === real(here.common)) names.push(path.relative(there.top, to));
  return names.filter(Boolean);
}

/** The lower-case names of the steering texts: the fixed places, the config's files, and all they import with @path at any of `revs` */
function steeringSet(root, config, revs, files, run = git) {
  const named = [config.playbook?.team, config.playbook?.owner, config.traps?.file, ...(config.extensions || []).filter((one) => one.kind === "override").map((one) => one.file)]
    .filter(Boolean).flatMap((file) => repoNames(root, file)).map(lower);
  const direct = (file) => STEERING.test(file) || named.includes(file);
  const set = new Set(files.map(lower).filter(direct));
  for (const rev of revs) {
    let out = "";
    try { out = run(root, "grep", "-I", "-z", "-F", "--no-line-number", "--no-column", "--no-color", "@", rev, "--", ...[":(icase)*.md", ...named.map((one) => `:(icase)${one}`)]); } catch (error) { if (error.status !== 1) throw error; } // 1: no match; texts only, a large data file overran the output limit
    const imports = new Map();
    for (const row of out.split("\n")) {
      const [name, line] = row.split("\0");
      if (line === undefined) continue;
      const file = lower(name.slice(rev.length + 1));
      const found = loads([line]).filter((one) => one.startsWith("@")).flatMap((one) => [path.posix.join(path.posix.dirname(file), one.slice(1)), path.posix.normalize(one.slice(1))]).map(lower);
      imports.set(file, [...(imports.get(file) || []), ...found]);
    }
    const queue = [...imports.keys()].filter((file) => direct(file) || set.has(file));
    for (let at = 0; at < queue.length; at += 1) for (const next of imports.get(queue[at]) || []) {
      if (!set.has(next)) { set.add(next); queue.push(next); }
    }
  }
  return (file) => direct(lower(file)) || set.has(lower(file));
}

/** The version files a base sync did not take from git's own clean merge of its parents (a conflict: all of them) */
function handSolved(root, merge) {
  const [, one, two, more] = git(root, "rev-list", "--parents", "-n", "1", merge).split(" ");
  const { VERSION_FILES } = require("../lib/source");
  let tree;
  try { if (!more) tree = git(root, "merge-tree", "--write-tree", one, two).split("\n")[0].trim(); } catch { tree = null; } // strict: not proven
  const blob = (rev, file) => git(root, "ls-tree", rev, "--", file);
  return VERSION_FILES.filter((file) => !tree || blob(tree, file) !== blob(merge, file));
}

function read(root, store, branch) {
  const { ref, config, limit, at } = baseOf(root, store);
  const commits = branchCommits(root, at, branch);
  if (!commits.length) return { path: "normal", why: "no commits yet" };
  const fork = git(root, "merge-base", ref, branch).trim();
  // the Version commit of a dev merge is left out only by its proven diff
  const { versionParent } = require("../ship/merge-gate");
  const versions = new Set(), other = new Set(), own = [];
  for (const one of commits) {
    if (!one.merge && versionParent(root, one.hash)) { one.files.forEach((file) => versions.add(file)); continue; }
    own.push(one);
    (one.merge ? handSolved(root, one.hash) : one.files).forEach((file) => other.add(file));
  }
  const left = new Set([...versions].filter((file) => !other.has(file)));
  const raw = names(git(root, "diff", "--raw", "--no-renames", "-z", fork, branch, "--"));
  const net = new Map();
  for (let at = 0; at + 1 < raw.length; at += 2) if (!left.has(raw[at + 1])) net.set(raw[at + 1], raw[at].split(" ")[4]?.[0]);
  const files = [...new Set([...own.flatMap((one) => (one.merge ? one.own : one.files)), ...net.keys()])].filter((file) => !left.has(file));
  const links = own.flatMap((one) => one.links).filter((file) => !left.has(file));
  const steers = steeringSet(root, config, [ref, branch], files);
  const facts = { steering: files.some(steers), text: !links.length && files.every((file) => isText(file, config)) };
  const answer = (name, why) => ({ path: name, why, ...facts });

  const SD = require("../ship/settings-diff"); // #1265 value 7
  const risky = riskyHit(files, config, root, { settings: files.includes(SD.FILE) && SD.sinceFork(root, fork, branch) });
  if (risky) return answer("risky", `${risky} is on the risky list`);
  if (links.length) return answer("normal", `${links[0]} is a link, submodule or executable file`);
  const { VERSION_FILES } = require("../lib/source"); // a version file is named last: another file says more
  const runs = files.filter((file) => !isText(file, config)).sort((a, b) => VERSION_FILES.indexOf(a) - VERSION_FILES.indexOf(b))[0];
  if (runs) return answer("normal", `${runs} runs`);
  const template = lower(config.prGate.prTemplate);
  for (const file of files) {
    if (lower(file) === template) return answer("normal", `${file} is the PR template`);
    const status = net.get(file);
    if (!status) continue;
    if (status === "D" && steers(file)) return answer("normal", `${file} is a steering text deleted or renamed`);
    const hunks = git(root, "diff", "--no-ext-diff", "--no-textconv", "--no-renames", "--unified=0", fork, branch, "--", file).split(/\r?\n/);
    const body = hunks.slice(hunks.findIndex((line) => line.startsWith("@@")));
    const side = (sign) => loads(body.filter((line) => line.startsWith(sign)).map((line) => line.slice(1))).join("\n");
    if (side("-") !== side("+")) return answer("normal", `${file} adds or removes an @path or !\` line`);
    const front = (rev) => /^﻿?---\n[\s\S]*?\n---[ \t]*(?:\n|$)/.exec(show(root, rev, file))?.[0].trimEnd() || "";
    if (front(fork) !== front(branch)) return answer("normal", `${file} changes its frontmatter`);
  }
  const lines = git(root, "diff", "--numstat", "--no-renames", "-z", fork, branch, "--").split("\0").filter(Boolean)
    .reduce((sum, row) => { const [added, removed, file] = row.split("\t"); return left.has(file) ? sum : sum + (Number(added) || 0) + (Number(removed) || 0); }, 0);
  if (!limit) return answer("normal", "shortLines is 0: the short path is off");
  if (lines > limit) return answer("normal", `${lines} changed lines, over shortLines ${limit}`);
  return answer("short", `text only, ${lines} of ${limit} lines`);
}

/** Is the branch's path short: the in-flight caps ask it for every story in flight, so a branch whose net diff already says no
 * (a file that runs, or too many lines) costs no walk over its commits */
function isShort(root, store, branch) {
  try {
    const { ref, config, limit } = baseOf(root, store);
    const { VERSION_FILES } = require("../lib/source");
    const rows = git(root, "diff", "--numstat", "--no-renames", "-z", `${ref}...${branch}`, "--").split("\0").filter(Boolean).map((row) => row.split("\t"))
      .filter(([, , file]) => !VERSION_FILES.includes(file));
    if (rows.some(([, , file]) => !isText(file, config)) || rows.reduce((sum, [added, removed]) => sum + (Number(added) || 0) + (Number(removed) || 0), 0) > limit) return false;
  } catch { return false; } // unread: not short, as pathOf says
  return pathOf(root, store, branch).path === "short";
}

/** → { path: "short"|"normal"|"risky", why, steering?, text? } of `branch` (a branch, ref or commit) */
function pathOf(root, store, branch) {
  try { return read(root, store, branch); } catch (error) { return { path: "normal", why: `diff not read: ${String(error.message).split("\n")[0]}` }; }
}

/** Who must read a change (value 5), one rule for merge, train, --auto and next; the risky route asks card and security; null: today's rule */
function readersOf(verdict, story) {
  if (story?.route?.path === "risky") return [...READERS];
  if (verdict?.path === "short") return [verdict.steering ? "security" : "card"];
  return verdict?.text && verdict.steering ? [...READERS] : null;
}

/** `trickster next`'s line on a docs or chore story, else null (value 3) */
function nextText(root, store, item) {
  if (!["docs", "chore"].includes(item.kind) || item.stage === "done") return null;
  const branch = item.link?.branch;
  const found = branch ? pathOf(root, store, branch) : null;
  if (!found || found.why === "no commits yet" || found.why.startsWith("diff not read")) {
    let limit = 0;
    try { limit = baseOf(root, store).limit; } catch { return null; } // unread base: no path is promised
    return limit ? `short path open: text only, at most ${limit} lines; no card, no builder` : null;
  }
  const readers = readersOf(found, item) || (found.path === "risky" ? READERS : askedOf(null));
  return `${found.path}: ${found.why}; reader: ${readers.map((role) => `${role}-reviewer`).join(" and ")}`;
}

module.exports = { steeringSet, isShort, pathOf, readersOf, askedOf, reviewedBefore, READERS, nextText };
