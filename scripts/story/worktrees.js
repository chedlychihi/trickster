// `trickster worktree add|remove` (value 1 of docs/specs/own-cleanup.md): a story's own folder with the project's shared
// folders linked in, and its removal (links first, never through them; refused under value 3, worktree-rule.js).
// Tests: test/ship/own-cleanup.test.js, own-cleanup-remove.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { context } = require("../ship/context");
const { remoteBase } = require("../lib/branches");
const { isInside } = require("../lib/config");
const { openStore } = require("./store");
const { parseRef, refOf, slug } = require("./clone");
const { judge, local, net, statusOf, unsavedDrawings } = require("./worktree-rule");
const { removeFolder } = require("./worktree-do");

const MAX_PATH = 180; // as trickster doctor warns today: 60 stay for the project's own files

const USAGE = "worktree add <story> [--at <folder>] | worktree remove <story> | worktree add|remove <story> --review <sha> --as <role> [--lens <name>] | worktree repair <folder>";
const norm = (text) => String(text).replace(/\\/g, "/");

/** The worktrees git lists: [{ path, branch }] (the main folder first) */
function listed(root) {
  return local(root, "worktree", "list", "--porcelain").split(/\r?\n\r?\n/)
    .map((block) => ({ path: /^worktree (.*)$/m.exec(block)?.[1], branch: /^branch refs\/heads\/(.*)$/m.exec(block)?.[1] })).filter((one) => one.path);
}

/** The story of `arg` in this clone's list; throws a reason */
function storyOf(ctx, arg) {
  const store = openStore(ctx.root, { config: ctx.config }), ref = parseRef(arg);
  if (!ref) throw new Error(`worktree: ${arg} is not a story (its number, or a-7 with the clone letter)`);
  if (ref.clone && ref.clone !== store.clone()) throw new Error(`story ${arg} belongs to another clone`);
  const story = store.read().items.find((one) => one.id === ref.id);
  if (!story) throw new Error(`No story #${arg}`);
  return { story, store };
}

/** The shared folders of devEnv.linkDirs, linked from the main checkout into `folder` */
function link(ctx, main, folder) {
  for (const name of (ctx.config.devEnv.linkDirs || []).filter(isInside)) {
    const source = path.join(main, name), target = path.join(folder, name);
    if (!fs.existsSync(source) || fs.existsSync(target)) continue;
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.symlinkSync(source, target, "junction");
  }
}

/** The hand-off folder as a path inside any checkout: the profile's own setting, asked once, for the move and the status */
const handoffsIn = (ctx, main) => path.relative(main, require("./handoff-folder").handoffDir(main, ctx.config)).split(path.sep).join("/");
/** Is `file` of `folder`, or a folder on the way to it, a link? git lists what lies behind a junction as if it were there */
const linked = (folder, file) => { let at = folder; return file.split("/").some((name) => fs.lstatSync(at = path.join(at, name)).isSymbolicLink()); };

/**
 * The copy's hand-offs moved to the main checkout's folder, never over one (`-2`) → where each went. All are copied
 * before any is deleted: a move that fails takes its copies back and throws, so nothing is lost
 */
function takeHandoffs(main, folder, handoffs) {
  const files = local(folder, "ls-files", "--others", "-z", "--", handoffs).split("\0").filter((file) => file && !linked(folder, file));
  const made = [];
  for (const file of files) {
    const { dir, name, ext } = path.parse(path.join(main, file));
    try {
      fs.mkdirSync(dir, { recursive: true });
      let to = path.join(dir, `${name}${ext}`);
      for (let n = 2; fs.existsSync(to); n += 1) to = path.join(dir, `${name}-${n}${ext}`);
      fs.copyFileSync(path.join(folder, file), to, fs.constants.COPYFILE_EXCL);
      made.push(to);
    } catch (error) {
      for (const one of made) fs.rmSync(one, { force: true });
      throw new Error(`${norm(folder)} stays: ${file} could not be moved to the main checkout (${error.code || error.message}); nothing was removed`);
    }
  }
  for (const file of files) fs.rmSync(path.join(folder, file));
  return files.map((file, at) => `Moved ${file} to ${norm(made[at])}`);
}

const went = (ignored) => (ignored ? `: ${ignored} ignored file${ignored === 1 ? "" : "s"} went with it` : "");

/** The one way out for a detached copy, `remove --review` and `trickster cleanup`: hand-offs moved, then removed → { moved, ignored } */
function dropFolder(ctx, main, folder, handoffs = handoffsIn(ctx, main)) {
  const unsaved = unsavedDrawings(folder); // #1252: git deletes an ignored file without a word, and `status` does not show it
  if (unsaved.length) throw new Error(`${norm(folder)} stays: a drawing never saved in it: ${unsaved.join(", ")} (trickster story drawings save <spec> <file>)`);
  const moved = takeHandoffs(main, folder, handoffs);
  try {
    const { ignored } = statusOf(folder);
    removeFolder(ctx.root, folder);
    return { moved, ignored };
  } catch (error) { throw Object.assign(new Error([error.message, ...moved].join("\n")), { moved }); } // moved is moved: say where
}

/**
 * #1208: a reviewer's own detached copy, `<ref>-review-<role>[-<lens>]`, so the builder can go on committing. `remove` is
 * refused only for changed files or a commit no branch has; a forgotten one goes with `trickster cleanup`, as any folder
 */
function review(ctx, command, args) {
  const option = (name) => { const at = args.indexOf(name); return at < 0 ? undefined : args[at + 1]; };
  const sha = option("--review"), role = option("--as"), lens = option("--lens");
  const arg = args.find((one, i) => !one.startsWith("--") && !String(args[i - 1]).startsWith("--"));
  const word = /^[a-z][a-z0-9-]{0,39}$/;
  if (!arg || !/^[0-9a-f]{7,40}$/i.test(sha || "") || !word.test(role || "") || (args.includes("--lens") && !word.test(lens || ""))) throw new Error(`usage: ${USAGE}`);
  const { story, store } = storyOf(ctx, arg), trees = listed(ctx.root), main = trees[0].path;
  const folder = path.resolve(main, ctx.config.devEnv.worktreeRoot, `${refOf(story.id, store.clone())}-review-${role}${lens ? `-${lens}` : ""}`);
  const same = (a, b) => { try { return fs.realpathSync.native(a).toLowerCase() === fs.realpathSync.native(b).toLowerCase(); } catch { return false; } };
  const held = trees.some((one) => same(one.path, folder));
  if (command === "remove") {
    if (!held) throw new Error(`#${story.id} has no review copy at ${norm(folder)}`);
    const handoffs = handoffsIn(ctx, main);
    if (local(folder, "status", "--porcelain", "--", ".", `:(exclude)${handoffs}`).trim()) throw new Error(`${norm(folder)} stays: it holds changed files; commit them on a branch or delete them, then remove again`);
    if (local(folder, "rev-list", "HEAD", "--not", "--branches", "--remotes", "--max-count=1").trim()) throw new Error(`${norm(folder)} stays: it holds a commit no branch has; keep it with git branch <name> in that folder, then remove again`);
    const gone = dropFolder(ctx, main, folder, handoffs);
    for (const line of gone.moved) console.log(line);
    console.log(`Removed ${norm(folder)}${went(gone.ignored)}`);
    return 0;
  }
  if (held) {
    const at = local(folder, "rev-parse", "HEAD").trim();
    // never moved silently: a second round would approve commits it did not read
    if (!at.startsWith(sha.toLowerCase())) throw new Error(`${norm(folder)} stands at ${at}, not ${sha}: read git diff ${at.slice(0, 9)}..${sha.slice(0, 9)} and move it (git -C "${norm(folder)}" switch --detach ${sha}), or trickster worktree remove ${story.id} --review ${at.slice(0, 9)} --as ${role}${lens ? ` --lens ${lens}` : ""} and add it again`);
    console.log(`Review copy of #${story.id}: ${norm(folder)} (at ${at})`);
    return 0;
  }
  if (folder.length > MAX_PATH) throw new Error(`${folder} is ${folder.length} characters: over ${MAX_PATH}, so Windows paths in it break; choose a shorter devEnv.worktreeRoot`);
  const known = () => { try { local(ctx.root, "cat-file", "-e", `${sha}^{commit}`); return true; } catch { return false; } };
  let why = "";
  if (!known()) try { net(ctx.root, "fetch", "--quiet", "origin"); } catch (error) { why = `: ${String(error.stderr || error.message).split(/\r?\n/)[0]}`; }
  if (!known()) throw new Error(`worktree: no commit ${sha} here or on origin${why}`);
  fs.mkdirSync(path.dirname(folder), { recursive: true });
  local(ctx.root, "worktree", "add", "--detach", folder, sha);
  link(ctx, main, folder);
  console.log(`Review copy of #${story.id}: ${norm(folder)} (at ${sha})`);
  return 0;
}

function add(ctx, args) {
  if (args.includes("--review")) return review(ctx, "add", args);
  const at = args.indexOf("--at"), arg = args.find((one, i) => !one.startsWith("--") && args[i - 1] !== "--at");
  if (!arg || (at >= 0 && !args[at + 1])) throw new Error(`usage: ${USAGE}`);
  const { story, store } = storyOf(ctx, arg), branch = story.link?.branch;
  if (!branch) throw new Error(`story #${story.id} has no branch: trickster story set ${story.id} --branch <name>`);
  const trees = listed(ctx.root), main = trees[0].path, held = trees.find((one) => one.branch === branch);
  const drawings = (folder) => require("./drawings").restoreStory(store, story, folder); // #1252
  if (held) { console.log(`Worktree of #${story.id}: ${norm(held.path)} (${branch} is checked out there)`); drawings(held.path); return 0; }
  const folder = path.resolve(at >= 0 ? args[at + 1] : path.join(main, ctx.config.devEnv.worktreeRoot, `${refOf(story.id, store.clone())}-${slug(story.title).slice(0, 24)}`));
  if (folder.length > MAX_PATH) throw new Error(`${folder} is ${folder.length} characters: over ${MAX_PATH}, so Windows paths in it break; choose a shorter --at or devEnv.worktreeRoot`);
  const base = ctx.config.branches.base;
  try { net(ctx.root, "fetch", "--quiet", "origin", `+refs/heads/${base}:${remoteBase(base)}`); } catch (error) { throw new Error(`could not fetch origin/${base}: ${String(error.stderr || error.message).split(/\r?\n/)[0]}`); }
  const known = local(ctx.root, "for-each-ref", "--format=%(refname)", `refs/heads/${branch}`, `refs/remotes/origin/${branch}`).split(/\r?\n/).filter(Boolean);
  const [from] = known.includes(`refs/heads/${branch}`) ? [null] : known.length ? [`origin/${branch}`] : [remoteBase(base)];
  fs.mkdirSync(path.dirname(folder), { recursive: true });
  local(ctx.root, "worktree", "add", ...(from ? ["-b", branch, folder, from] : [folder, branch]));
  link(ctx, main, folder);
  console.log(`Worktree of #${story.id}: ${norm(folder)} (${branch})`);
  drawings(folder);
  if (ctx.config.devEnv.perWorktree) console.log(`Per-worktree setup, in that folder once you approve it: ${ctx.config.devEnv.perWorktree}`);
  return 0;
}

function remove(ctx, args) {
  if (args.includes("--review")) return review(ctx, "remove", args);
  if (args.length !== 1) throw new Error(`usage: ${USAGE}`);
  const verdict = judge(ctx, args[0]);
  if (!verdict.tree.exists && verdict.tree.exists !== undefined) throw new Error(`#${verdict.id} has no worktree`);
  if (!verdict.tree.go) throw new Error(`#${verdict.id}: its worktree stays (${verdict.tree.why})`);
  removeFolder(ctx.root, verdict.tree.dir);
  console.log(`Removed ${norm(verdict.tree.dir)}${verdict.tree.ignored ? `: ${verdict.tree.ignored} ignored file${verdict.tree.ignored === 1 ? "" : "s"} went with it` : ""}; its branch stays`);
  return 0;
}

/** #919: `worktree repair <folder>`: git's own repair for a folder git lists, then the branch and the changed files found there */
function repair(ctx, args) {
  if (args.length !== 1) throw new Error(`usage: ${USAGE}`);
  const trees = listed(ctx.root), main = trees[0].path;
  const same = (a, b) => { try { return fs.realpathSync.native(a).toLowerCase() === fs.realpathSync.native(b).toLowerCase(); } catch { return false; } };
  const folder = trees.slice(1).find((one) => same(one.path, args[0]))?.path;
  if (!folder) throw new Error(`worktree repair: ${norm(args[0])} is not a worktree of this repository (git lists none there)`);
  const dir = norm(fs.realpathSync.native(folder));
  if (fs.existsSync(path.join(folder, ".git"))) { console.log(`${dir} needs no repair`); return 0; }
  const around = require("../hooks/lost-worktree").mainOf(folder); // a junction can put the folder inside another repository
  if (around && !same(around, main)) throw new Error(`worktree repair: ${dir} is inside another repository (${norm(around)}): not repaired`);
  // git 2.54 repairs a missing .git file but exits 1 with "unable to locate repository": the file itself says whether it worked
  try { local(main, "worktree", "repair", folder); } catch (error) { if (!fs.existsSync(path.join(folder, ".git"))) throw new Error(`worktree repair: git could not repair ${dir}: ${String(error.stderr || error.message).trim().split(/\r?\n/)[0]}`); }
  const changed = local(folder, "-c", "core.quotepath=false", "status", "--porcelain").split(/\r?\n/).filter(Boolean);
  console.log(`Repaired ${dir}: branch ${local(folder, "branch", "--show-current").trim() || "(detached)"}; ${changed.length ? `${changed.length} changed or untracked:\n${changed.join("\n")}` : "no changed files"}`);
  return 0;
}

function main(args, cwd = process.cwd()) {
  const [command, ...rest] = args;
  if (!["add", "remove", "repair"].includes(command)) throw new Error(`usage: ${USAGE}`);
  const ctx = context(cwd);
  return ({ add, remove, repair })[command](ctx, rest);
}

module.exports = { dropFolder, went, main, add, remove };
