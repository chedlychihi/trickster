// #885: synchronize a main checkout before update writes anything. Only leftovers
// whose bytes the base already has may be reset, after their diff is saved in the clone's trust folder.
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { redact } = require("../lib/address");
const { trustDir } = require("../lib/main-checkout");
const { UpdateError } = require("./update-parts");
const { ownFiles, foreign, trickstersSettings } = require("./own-writes");
const { prepareSettings, SETTINGS, ALLOW, OLDER } = require("./plugin-settings");
const { readJson } = require("../lib/artifacts");
const { CONFIG_FILE } = require("../lib/config");

// Keep stdout as bytes: decoding git show as UTF-8 would make distinct binary contents compare equal.
const git = (cwd, ...args) => spawnSync("git", args, { cwd, windowsHide: true, timeout: 120000, maxBuffer: 64 * 1024 * 1024 });
const refuse = (message) => { throw new UpdateError(message); };

function checked(main, ...args) {
  const ran = git(main, ...args);
  if (ran.error || ran.status !== 0) {
    const reason = redact(ran.stderr?.toString("utf8").trim() || ran.error?.message || `exit ${ran.status}`);
    refuse(`git ${args.join(" ")} failed: ${reason.split(/\r?\n/).pop()}`);
  }
  return ran.stdout;
}

/** The tracked files with uncommitted changes (-z keeps spaces and non-ASCII names whole); shared with #880. */
function dirtyFiles(main) {
  const parts = checked(main, "status", "--porcelain", "-z", "--untracked-files=no").toString("utf8").split("\0");
  const files = [];
  for (let i = 0; i < parts.length; i += 1) {
    if (parts[i].length < 4) continue;
    files.push(parts[i].slice(3));
    if (/[RC]/.test(parts[i].slice(0, 2))) i += 1; // a rename's next entry is its old name (X or Y column: `git add -N`)
  }
  return files;
}

/** Resolve both paths first: Windows can name the same checkout by case or an 8.3 short path. */
function sameCheckout(where) {
  const real = (dir) => { const found = fs.realpathSync.native(dir); return process.platform === "win32" ? found.toLowerCase() : found; };
  try { return real(where.top) === real(where.main); } catch { return false; }
}

function equalsBase(main, base, file) {
  try {
    const local = path.join(main, file);
    if (!fs.lstatSync(local).isFile()) return false;
    const shown = git(main, "show", `${base}:${file}`), staged = git(main, "show", `:${file}`);
    if (shown.error || shown.status !== 0 || staged.error || staged.status !== 0) return false;
    // Worktree AND index bytes must equal the base, and no mode (exec bit) change may be hidden.
    const mode = (...args) => git(main, ...args).stdout.toString("utf8").split(/\s/)[0];
    const raw = git(main, "diff", "--raw", "--no-renames", "HEAD", "--", file).stdout.toString("utf8").split(/\s/);
    const current = raw[0] ? raw[1] : mode("ls-tree", "HEAD", "--", file);
    // An index entry equal to HEAD's holds nothing staged (the backup covers the worktree); any other index content must equal the base's.
    const head = git(main, "show", `HEAD:${file}`), baseMode = mode("ls-tree", base, "--", file), indexMode = mode("ls-files", "-s", "--", file);
    const indexOk = staged.stdout.equals(shown.stdout) || (head.status === 0 && staged.stdout.equals(head.stdout));
    return fs.readFileSync(local).equals(shown.stdout) && indexOk && baseMode === current
      && (indexMode === baseMode || indexMode === mode("ls-tree", "HEAD", "--", file));
  } catch { return false; }
}

/** The checkout's changes saved in a diff backup, then `names` put back to HEAD (`everything`: reset --hard) */
function reset(main, names, everything, out) {
  const diff = Buffer.concat([checked(main, "diff", "--binary", "HEAD"), checked(main, "diff", "--cached", "--binary")]);
  let backup;
  try {
    const dir = path.join(trustDir(main), "update-reset");
    fs.mkdirSync(dir, { recursive: true });
    backup = path.join(dir, `${new Date().toISOString().replace(/[:.]/g, "-")}.diff`);
    fs.writeFileSync(backup, diff, { flag: "wx" });
  } catch (error) { refuse(`could not back up the main checkout's changes before reset: ${error.message}`); }
  out(`Saved the main checkout's changes in ${backup}.`);
  if (everything) checked(main, "reset", "--hard");
  else checked(main, "checkout", "HEAD", "--", ...names);
}

/** #1193 value 6: the settings file holding only trickster's lines goes back to HEAD before a pull (in reset's backup);
 * the returned call writes the rules again into what was pulled, and the allow rules this checkout had beyond the old HEAD:
 * one HEAD had is the pulled text's to keep or remove */
function rulesAgain(main) {
  if (!trickstersSettings(main)) return null;
  const allows = (text) => JSON.parse(text.trimStart()).permissions?.allow ?? [];
  const had = allows(fs.readFileSync(path.join(main, SETTINGS), "utf8")), old = allows(checked(main, "show", `HEAD:${SETTINGS}`).toString("utf8"));
  return () => { prepareSettings(main, undefined, readJson(path.join(main, CONFIG_FILE), {})?.channel, [...ALLOW, ...OLDER].filter((rule) => had.includes(rule) && !old.includes(rule)))(); };
}

/** #1126, before afterMerge's pull: the update's own writes equal to origin/<base>'s version go back to HEAD (diff backup
 * first), so the pull does not abort. Returns the call to make after the pull. */
function restoreOwn(main, base, out = console.log) {
  const dirty = dirtyFiles(main), mine = ownFiles(main, dirty);
  if (!mine.length) return () => {};
  git(main, "fetch", "origin", base);
  const again = dirty.includes(SETTINGS) && rulesAgain(main);
  const same = mine.filter((file) => (again && file === SETTINGS) || equalsBase(main, `refs/remotes/origin/${base}`, file));
  if (same.length) reset(main, same, false, out);
  return again || (() => {});
}

/** Every reason a pull would refuse, with nothing pulled, reset or written (#1193 value 5: asked before the plugin moves);
 * null for a different checkout/branch or no origin, which retain update's existing behaviour */
function checkFirst(where, config) {
  if (!sameCheckout(where)) return null;
  const main = where.main, base = config?.branches?.base ?? "main";
  if (checked(main, "branch", "--show-current").toString("utf8").trim() !== base) return null;
  if (!checked(main, "remote").toString("utf8").split(/\r?\n/).includes("origin")) return null;
  checked(main, "fetch", "origin", base);
  const remote = `origin/${base}`, ref = `refs/remotes/${remote}`; // a tag named origin/main cannot shadow the branch
  const [ahead, behind] = checked(main, "rev-list", "--left-right", "--count", `HEAD...${ref}`).toString("utf8").trim().split(/\s+/).map(Number);
  // Refuse divergence before even backing up or resetting leftovers. A local branch ahead of origin is already current.
  if (ahead && behind) refuse(`the main checkout has diverged from ${remote}: cannot fast-forward; reconcile the branches, then run trickster update`);
  if (git(main, "rev-parse", "-q", "--verify", "MERGE_HEAD").status === 0) refuse("a merge is in progress in the main checkout; finish or abort it, then run trickster update");
  const files = dirtyFiles(main);
  let all = [];
  if (files.length) {
    // Include a rename's deleted source too, while keeping #880's displayed dirty-file list unchanged.
    const changed = checked(main, "diff", "--name-only", "--no-renames", "-z", "HEAD").toString("utf8").split("\0").filter(Boolean);
    all = [...new Set([...files, ...changed])];
    const mine = ownFiles(main, files); // #1126: the update's own writes never block
    if (!all.every((file) => mine.includes(file) || equalsBase(main, ref, file))) {
      const left = foreign(main, files), shown = left.slice(0, 10).map((name) => name.replace(/[\u0000-\u001f\u007f]/g, "?")).join(", ") + (left.length > 10 ? ` and ${left.length - 10} more` : "");
      refuse(`uncommitted files in the main checkout: ${shown}; commit or stash them, then run trickster update`);
    }
  }
  return { main, ref, remote, all };
}

/** checkFirst, then the leftovers reset and the base pulled */
function pullFirst(where, config, out = console.log) {
  const found = checkFirst(where, config);
  if (!found) return;
  const { main, ref, remote, all } = found;
  const again = all.includes(SETTINGS) && rulesAgain(main);
  const same = all.filter((file) => (again && file === SETTINGS) || equalsBase(main, ref, file));
  if (same.length) reset(main, same, same.length === all.length, out);
  try { checked(main, "merge", "--ff-only", ref); } finally { if (again) again(); }
  out(`Pulled the main checkout from ${remote} (fast-forward only).`);
}

module.exports = { checkFirst, pullFirst, dirtyFiles, restoreOwn };
