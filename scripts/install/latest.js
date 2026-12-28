// `trickster update --latest` and the merge's update of the main checkout (docs/specs/dev-pin.md, Flow 2-4, "Busy
// main", "Locks", "update --latest"). The newest tag of the project's channel (`newestFor`, from `git ls-remote --tags`
// of --source or the default source, never gh) moves the clone through `update --from-chat` (the claude CLI, then the
// new plugin's update), under the clone's update lock (<git common dir>/trickster/update): a lock held prints the skip
// line. After `trickster merge` tags a dev version, the main checkout is pulled and updated, unless it is busy: then
// one line names why, and the merge and the tag stand. Tests: test/install/dev-pin.test.js, test/merge/dev-pin-merge.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { gitPaths, devVersion, ownVersion } = require("../../hooks/pinned");
const { readJson, withLock, lockFolder } = require("../lib/artifacts");
const { pidAlive } = require("../lib/parent-watch");
const { trustDir } = require("../lib/main-checkout");
const { CONFIG_FILE } = require("../lib/config");
const { saveCause, causeTrust } = require("../lib/causes");
const { pickUpdate, compareVersions } = require("../lib/dev-version");
const { defaultSource, checkSource, listTags, redact } = require("./source");
const { updateFromChat } = require("./plugin-update");
const { dirtyFiles, restoreOwn } = require("./pull-first");
const { ownFiles, foreign } = require("./own-writes");
const { reloadNeeded } = require("../lib/reload-needed");

const ANOTHER = "another trickster update is running in this clone";
const DIRTY = "the main checkout has uncommitted changes";
const git = (cwd, ...args) => spawnSync("git", args, { cwd, encoding: "utf8", windowsHide: true, timeout: 120000 });
const printable = (text) => String(text).replace(/[\p{C}\p{Zl}\p{Zp}]/gu, "?").slice(0, 400); // a child's text on one line: no control or direction characters
const lastLine = (ran) => redact((ran.stderr || ran.error?.message || `exit ${ran.status}`).trim().split(/\r?\n/).pop());

/** fn() under the clone's update lock (held for the new plugin's update too: update.js HELD); null when another holds it */
function locked(main, fn) {
  const file = path.join(trustDir(main), "update");
  try { return withLock(file, fn, { timeoutMs: 0 }); } catch (error) {
    if (error.message.startsWith(`${file} is locked`)) return null;
    throw error;
  }
}

/** Two folders are one when their real paths are (8.3 short names, case on Windows) */
function same(a, b) {
  const real = (dir) => { const found = fs.realpathSync.native(dir); return process.platform === "win32" ? found.toLowerCase() : found; };
  try { return real(a) === real(b); } catch { return false; }
}

/** A live lane lock (artifacts.js acquireLane) whose worktree is `main`: a check runs there */
function checkRunning(main) {
  let names = [];
  try { names = fs.readdirSync(lockFolder()).filter((name) => /^lane-.+\.json$/.test(name)); } catch { return false; }
  return names.some((name) => {
    const lock = readJson(path.join(lockFolder(), name), null, { warn: () => {} });
    return Number.isInteger(lock?.pid) && pidAlive(lock.pid) && typeof lock.worktree === "string" && same(lock.worktree, main);
  });
}

/** Why the main checkout cannot be updated now, or null; untracked files do not count */
function busyReason(main, base) {
  const branch = git(main, "branch", "--show-current").stdout?.trim();
  if (branch !== base) return `the main checkout is on ${branch || "a detached HEAD"}, not ${base}`;
  let dirty = [];
  try { dirty = dirtyFiles(main); } catch { dirty = []; } // git failed: as before, nothing dirty
  if (foreign(main, dirty).length) return DIRTY; // #1126: the update's own writes are not the owner's work
  if (checkRunning(main)) return "a check is running in the main checkout";
  return null;
}

/** #880 (docs/specs/pin-update-dirty.md): a dirty main checkout names its files, the rerun command and a cause record */
function namedDirty(main, out) {
  const files = foreign(main, dirtyFiles(main));
  if (!files.length) return;
  const shown = files.slice(0, 10).map((name) => name.replace(/[\u0000-\u001f\u007f]/g, "?")).join(", ") + (files.length > 10 ? ` and ${files.length - 10} more` : "");
  const reason = `pin update skipped: uncommitted files in the main checkout: ${shown}; commit or stash them, then run trickster update --latest`;
  out(reason);
  saveCause(causeTrust(main), { command: "merge", reason, output: `${reason}\n` }, { err: () => {} });
}

/** After `trickster merge` tagged dev `version`: the main checkout pulled and moved to it, or one skip line; exit 0 */
function afterMerge(root, { version, base, out = console.log }) {
  const skip = (reason) => { out(`Update skipped: ${reason}; run /trickster:update`); return 0; };
  const main = gitPaths(root)?.main;
  if (!main) return skip(`no main checkout found from ${root}`);
  const busy = busyReason(main, base);
  if (busy) { skip(busy); if (busy === DIRTY) namedDirty(main, out); return 0; }
  const ran = locked(main, () => {
    let again;
    try { again = restoreOwn(main, base, out); } catch (error) { return skip(String(error.message).split("\n")[0]); }
    const pulled = git(main, "pull", "--ff-only", "--quiet");
    again(); // #1193: trickster's settings lines, back in what was pulled (or what stayed)
    if (pulled.error || pulled.status !== 0) return skip(`git pull --ff-only failed in the main checkout (${lastLine(pulled)})`);
    if (ownFiles(main, dirtyFiles(main)).length) out("migrated by the last update, left uncommitted: nothing to do");
    const raw = readJson(path.join(main, CONFIG_FILE), null, { warn: () => {} });
    const state = path.join(main, raw?.state?.dir ?? ".trickster");
    const pin = raw && ownVersion(raw, state);
    let newer;
    try { newer = !pin || compareVersions(version, pin) > 0; } catch { newer = true; /* a pin that is no version: the update decides */ }
    if (!newer) return skip(`trickster ${version} is not newer than this clone's pin ${pin}: the pin never moves back`);
    let why = "", on = version; // the last line said, or the new plugin's own reason; the version that landed
    const code = updateFromChat(main, { version, out: (line) => { why = line; out(line); }, failed: (line) => { why = line; }, landed: (found) => { on = found; } });
    if (code === 0) {
      const { needed, area } = reloadNeeded(state, pin, on);
      out(`Updated this clone to ${on}: ${needed ? `type /reload-plugins (${area} changed)` : "no reload needed for this update"}`);
    } else out(`Update of this clone to ${version} failed (${printable(why)}): run /trickster:update`);
    return 0;
  });
  return ran === null ? skip(ANOTHER) : ran;
}

/** `trickster update --latest [--source <repository>]`: session start and /sync, without asking */
function main(args, { cwd = process.cwd(), out = console.log, err = (line) => process.stderr.write(`${line}\n`) } = {}) {
  const at = args.indexOf("--source");
  if (at >= 0 && !args[at + 1]) { err("trickster update: --source needs a repository (a URL or a folder)"); return 1; }
  try {
    const where = gitPaths(cwd);
    if (!where) throw new Error(`not in a git checkout: ${cwd}`);
    const raw = readJson(path.join(where.main, CONFIG_FILE), null, { warn: () => {} });
    if (!raw) throw new Error(`no readable ${CONFIG_FILE} in ${where.main}: run /trickster:setup first`);
    const ran = locked(where.main, () => {
      const state = path.join(where.main, raw.state?.dir ?? ".trickster"), current = ownVersion(raw, state);
      if (raw.pin) { out(`Held at trickster ${raw.pin} by the config's pin: update it with /trickster:update`); return 0; }
      let tags;
      try { tags = listTags(checkSource(at >= 0 ? args[at + 1] : defaultSource())); } catch (error) { out(`Update skipped: ${String(error.message).trim().split("\n")[0].trim()}; run /trickster:update`); return 0; }
      const { auto, ask } = pickUpdate(raw.channel === "dev" ? "dev" : "stable", current || "0.0.0", tags); // the policy (spec value 1)
      if (ask) out(`needs the owner: trickster ${ask.version} is a new ${ask.why}; run /trickster:update --from-chat ${ask.version}`);
      if (ask) return 0; // the plugin follows a branch: any update now would land on the new major
      if (!auto) { out(`On trickster ${current || "(none installed)"}, the newest.`); return 0; }
      let on = auto;
      const code = updateFromChat(where.main, { version: auto, out, auto: true, tags, landed: (found) => { on = found; } });
      if (code === 0 && devVersion(state) === on) {
        const { needed, area } = reloadNeeded(state, current, on);
        out(`Updated to ${on}: ${needed ? `type /reload-plugins (${area} changed)` : "no reload needed for this update"}`);
      }
      return code;
    });
    if (ran === null) out(`Update skipped: ${ANOTHER}`);
    return ran ?? 0;
  } catch (error) { err(`trickster update: ${error.message}`); return 1; }
}

module.exports = { main, afterMerge, busyReason };
