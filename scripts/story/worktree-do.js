// Values 2 and 9 of docs/specs/own-cleanup.md: what goes after a merge, in this order: the story's worktree (its links
// first, never through them), its local branch, its GitHub branch, each by the sha the rule (worktree-rule.js) read,
// never `branch -d`, `branch -D` or `worktree remove --force`. A failed step is one line; it never changes the merge's
// exit code. Tests: test/*/own-cleanup*.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { judge, scan, first, keep, local, net, staleLock, statusOf, unsavedDrawings } = require("./worktree-rule");
const { isLink, unlink } = require("../lanes/base-worktree");
const { gitWith } = require("../ship/context");
const { withLock, writeJson } = require("../lib/artifacts");

const files = (n) => `${n} ignored file${n === 1 ? "" : "s"}`;
const here = (part) => part && part.exists !== false;
const norm = (text) => String(text).replace(/\\/g, "/");
const worktree = gitWith(600000);

/** The main checkout's current profile chooses the destination for every hand-off. */
const handoffsIn = (ctx, main) => norm(path.relative(main, require("./handoff-folder").handoffDir(main, ctx.config)));
/** Git can list files behind a junction; neither source nor destination may be followed through one. */
const linked = (folder, file) => { let at = folder; return norm(file).split("/").some((name) => fs.lstatSync(at = path.join(at, name), { throwIfNoEntry: false })?.isSymbolicLink()); };

/**
 * The names on disk that are `source`, in any letter case and either Unicode form (git's `icase` folds ASCII only). Asked
 * of the disk, so a folder without one costs no git start; what cannot be told is git's to list, as written.
 */
function present(folder, source) {
  const names = source.split("/"), fold = (name) => name.normalize("NFC").toLowerCase();
  if (!source || names.includes("..") || path.isAbsolute(source)) return [source];
  try {
    return names.reduce((dirs, name) => dirs.flatMap((dir) => (fs.statSync(dir).isDirectory() ? fs.readdirSync(dir) : [])
      .filter((one) => fold(one) === fold(name)).map((one) => path.join(dir, one))), [folder]).map((dir) => norm(path.relative(folder, dir)));
  } catch { return [source]; }
}

/** The source folders as `folder` names them, the longest first */
const onDisk = (folder, sources) => [...new Set(sources.flatMap((source) => present(folder, source)))].sort((a, b) => b.length - a.length);

/** The hand-offs git does not track in `folder`, below the folders `there` */
function handoffsOf(folder, there) {
  if (!there.length) return [];
  return local(folder, "ls-files", "--others", "-z", "--", ...there.map((source) => (source ? `:(literal)${source}/` : "."))).split("\0").filter((file) => file && !linked(folder, file));
}

/**
 * Hand-offs from every profile moved to the current folder, never over one (`-2`). All are copied before any is
 * deleted: a failed copy takes its copies back and keeps every source; links are never followed.
 */
function takeHandoffs(main, folder, sources, handoffs) {
  const there = onDisk(folder, sources), found = handoffsOf(folder, there);
  const made = [];
  const back = () => { for (const one of made) fs.rmSync(one, { force: true }); };
  for (const file of found) {
    const source = there.find((one) => !one || file.startsWith(`${one}/`));
    const { dir, name, ext } = path.parse(path.join(main, handoffs, file.slice(source ? source.length + 1 : 0)));
    try {
      if (linked(main, path.relative(main, dir))) throw new Error("the destination is a link");
      fs.mkdirSync(dir, { recursive: true });
      let to = path.join(dir, `${name}${ext}`);
      for (let n = 2; fs.existsSync(to); n += 1) to = path.join(dir, `${name}-${n}${ext}`);
      fs.copyFileSync(path.join(folder, file), to, fs.constants.COPYFILE_EXCL);
      made.push(to);
    } catch (error) {
      back();
      throw new Error(`${file} could not be moved to the main checkout (${error.code || error.message}); nothing was removed`);
    }
  }
  const late = found.find((file, at) => !fs.readFileSync(path.join(folder, file)).equals(fs.readFileSync(made[at])));
  if (late) { back(); throw new Error(`${late} was written while it was moved; nothing was removed`); }
  const moved = found.map((file, at) => `Moved ${file} to ${norm(made[at])}`);
  let gone = 0;
  try { for (const file of found) { fs.rmSync(path.join(folder, file)); gone += 1; } }
  catch (error) {
    for (const one of made.slice(gone)) fs.rmSync(one, { force: true }); // its source stays: a copy kept would be doubled next time
    throw Object.assign(new Error([error.message, ...moved.slice(0, gone)].join("\n")), { moved: moved.slice(0, gone) });
  }
  return moved;
}

const went = (ignored) => (ignored ? `: ${files(ignored)} went with it` : "");

/** Windows: git deletes half of a folder a program works in, then forgets it. Such a folder cannot be renamed: asked before anything moves */
function askInUse(dir) {
  if (!fs.existsSync(dir)) return;
  const aside = `${dir}.in-use-${process.pid}`;
  try { fs.renameSync(dir, aside); } catch (error) { throw new Error(`the folder is in use (${error.code}); nothing was deleted`); }
  try { fs.renameSync(aside, dir); } catch (error) { throw new Error(`${dir} could not be renamed back (${error.code}): it is now ${aside}; nothing was deleted`); }
}

/** Every removal takes the hand-offs along first; a failed move keeps the folder. */
function dropFolder(ctx, main, folder, handoffs, { unlock = false, ignored } = {}) {
  askInUse(folder);
  const unsaved = unsavedDrawings(folder); // #1252: git deletes an ignored file without a word
  if (unsaved.length) throw new Error(`${norm(folder)} stays: a drawing never saved in it: ${unsaved.join(", ")} (trickster story drawings save <spec> <file>)`);
  // Git lists ./reports as reports; nested profile folders need the longest match first.
  const sources = [...new Set([".trickster/handoffs", "handoff", handoffs, ...Object.values(ctx.config.work?.profiles || {}).map((one) => one.handoffDir)].filter(Boolean)
    .map((one) => path.posix.normalize(norm(one)).replace(/\/+$/, "").replace(/^\.$/, "")))];
  // the profile's destination is asked only when something is there to move (a git start)
  const to = handoffs ?? (onDisk(folder, sources).length ? handoffsIn(ctx, main) : "");
  const moved = takeHandoffs(main, folder, sources, to);
  try {
    // the verdict's count holds while nothing moved out
    const left = moved.length || ignored === undefined ? statusOf(folder).ignored : ignored;
    if (handoffsOf(folder, onDisk(folder, sources)).length) throw new Error(`${norm(folder)} stays: a hand-off was written while it was moved`);
    removeFolder(ctx.root, folder, { unlock });
    return { moved, ignored: left };
  } catch (error) { throw Object.assign(new Error([error.message, ...moved].join("\n")), { moved }); } // moved is moved: say where
}

/** The folder of a worktree removed: every link in it unlinked first (a junction too), then git removes the rest; throws with a reason, the folder then stays */
function removeFolder(root, dir, { unlock = false } = {}) {
  for (const link of scan(dir).links) if (isLink(link)) unlink(link);
  if (unlock) {
    if (!staleLock(dir)) throw new Error("its initializing lock changed: kept locked");
    local(root, "worktree", "unlock", dir);
  }
  worktree(root, "worktree", "remove", dir);
  if (fs.existsSync(dir)) throw new Error("the folder is still there (in use?)");
}

/** The local branch deleted at `sha` only: a branch that moved since is kept by git itself */
const removeBranch = (root, name, sha) => local(root, "update-ref", "-d", `refs/heads/${name}`, sha);
/** The GitHub branch deleted if it is still at `sha` */
const removeRemote = (root, name, sha) => net(root, "push", "--quiet", `--force-with-lease=refs/heads/${name}:${sha}`, "origin", `:${name}`);

/** Carries out a verdict of `judge` in order (`dry`: only says what would go) → { went: [what], kept: [[what, why]], ignored, moved: [line] } */
function carryOut(ctx, verdict, { remote = true, dry = false } = {}) {
  const went = [], kept = [], moved = [];
  let ignored = 0, stays = null;
  const step = (what, part, run, why) => {
    if (!here(part)) return;
    if (!part.go) { kept.push([what, part.why]); return; }
    if (why) { kept.push([what, why]); return; }
    try { if (!dry) run(); went.push(what); return true; } catch (error) { moved.push(...(error.moved || [])); kept.push([what, `${what === "worktree" ? "not removed" : "not deleted"}: ${first(error)}`]); }
  };
  const removed = step("worktree", verdict.tree, () => {
    const gone = dropFolder(ctx, verdict.main, verdict.tree.dir, undefined, verdict.tree);
    moved.push(...gone.moved);
    ignored = gone.ignored;
  });
  if (removed && dry) ignored = verdict.tree.ignored || 0;
  if (!removed && here(verdict.tree)) stays = `its worktree ${verdict.tree.dir} stays`;
  step("branch", verdict.local, () => removeBranch(ctx.root, verdict.branch, verdict.local.sha), stays);
  if (!remote && here(verdict.remote)) kept.push(["GitHub branch", "cleanup: local"]);
  else step("GitHub branch", verdict.remote, () => removeRemote(ctx.root, verdict.branch, verdict.remote.sha));
  return { went, kept, ignored, moved };
}

/** `Cleaned up #1: worktree, branch[; 1 ignored file went with the folder]` and `Kept #1: worktree, branch (why); GitHub branch (why)`: nothing to say prints nothing */
function lines(id, { went, kept, ignored, moved = [] }) {
  const out = [...moved];
  if (went.length) out.push(`Cleaned up #${id}: ${went.join(", ")}${ignored ? `; ${files(ignored)} went with the folder` : ""}`);
  const why = [...new Set(kept.map(([, reason]) => reason))];
  if (kept.length) out.push(`Kept #${id}: ${why.map((reason) => `${kept.filter((one) => one[1] === reason).map((one) => one[0]).join(", ")} (${reason})`).join("; ")}`);
  return out;
}

const keptFile = (ctx) => path.join(ctx.state, "cleanup-kept.json");

/** A dry run only reads; an unreadable record must never widen the removal allowance. */
function readKept(ctx) {
  let records;
  try { records = JSON.parse(fs.readFileSync(keptFile(ctx), "utf8")); }
  catch (error) { if (error.code === "ENOENT") return []; records = null; }
  const sha = (one) => typeof one === "string" && /^[0-9a-f]{40}$/i.test(one);
  if (!Array.isArray(records) || records.some((one) => !one || !Number.isInteger(one.story) || one.story < 1 || !Number.isInteger(one.pr) || one.pr < 1 || !sha(one.head) || !sha(one.from))) throw Object.assign(new Error(`cannot read ${norm(keptFile(ctx))} (it may be deleted)`), { whole: true });
  return records;
}

function editKept(ctx, change) {
  const file = keptFile(ctx);
  return withLock(file, () => {
    const records = change(readKept(ctx));
    if (records.length) writeJson(file, records);
    else fs.rmSync(file, { force: true });
  });
}

/** A crash during cleanup leaves the merge's exact allowance for the next sweep. */
function remember(ctx, story, merged) {
  const record = { story, pr: merged.number, head: merged.head, from: merged.from || merged.head };
  editKept(ctx, (records) => [...records.filter((one) => one.story !== story), record]);
  return record;
}

const drop = (ctx, done) => editKept(ctx, (records) => records.filter((one) => !done.some((record) => ["story", "pr", "head", "from"].every((key) => one[key] === record[key]))));

/** Drop only this completed record; another merge may have recorded the story meanwhile. */
function finishKept(ctx, record, verdict, result, { remote = true, dry = false } = {}) {
  if (!record || dry || verdict.unread) return;
  const parts = [["worktree", verdict.tree], ["branch", verdict.local], ...(remote ? [["GitHub branch", verdict.remote]] : [])];
  if (parts.some(([what, part]) => here(part) && !result.went.includes(what))) return;
  drop(ctx, [record]);
}

/**
 * After a merge that is on the base: for each `{ number, head, from }` (the PR, the head that merged, its head before the
 * Version commit) the story linked to it is cleaned up as far as value 3 allows, one line for what went and one for
 * what stayed. The knob `cleanup` (off: not even read; local: no GitHub branch). Never throws, never changes an exit code.
 */
function afterMerge(ctx, merges, config = ctx.config) {
  if (!merges.length) return;
  try { require("../lib/cost").afterMerge(ctx, merges); } catch (error) { console.log(`Costs not measured: ${first(error)}`); }
  let knob = "on";
  try { knob = require("../lib/workflow-mode").profileOf(ctx.root, ctx.config).cleanup || "on"; } catch (error) { knob = "on"; } // an unreadable setting is the default
  if (knob === "off") return;
  for (const merged of merges) {
    try {
      // the story whose link names this PR (the rule then matches its number and branch); none in this clone: not ours to clean
      const found = require("./store").openStore(ctx.root, { config: ctx.config }).read().items.find((one) => one.link?.pr === merged.number);
      if (!found) continue;
      const record = remember(ctx, found.id, merged);
      const verdict = judge(ctx, String(found.id), { merged, config });
      const result = verdict.unread ? { went: [], kept: [["worktree, branch, GitHub branch", verdict.tree.why]], ignored: 0 } : carryOut(ctx, verdict, { remote: knob === "on" });
      for (const line of lines(found.id, result)) console.log(line);
      finishKept(ctx, record, verdict, result, { remote: knob === "on" });
    } catch (error) { console.log(`Cleanup of PR #${merged.number} stopped: ${first(error)}`); }
  }
}

module.exports = { afterMerge, carryOut, dropFolder, takeHandoffs, handoffsIn, went, worktree, readKept, finishKept, drop, lines, keep };
