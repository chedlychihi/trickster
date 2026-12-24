// The update's backup (spec Flow 7): <state>/backups/<time>-v<from>/ holds the state folder (all but the saved copies
// and the backups), the config and this computer's own settings (#1255), so a failed migration restores them and a reverted
// pin finds the state it left. This computer's settings go back only in the run that failed: later the user may have changed them.
// Backups older than the newest go after the next successful update, but the newest one of an older format stays (the way
// back, #1191), and so does the copy made before going back (`keep`). Tests: test/install/update.test.js, list-update.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { copyTree, readJson, writeJson } = require("../lib/artifacts");
const { SETTINGS } = require("./plugin-settings");
const { cloneSettings } = require("../lib/main-checkout");

const KEEP = ["pkg", "backups"]; // never backed up, never removed by a restore
const RUNNING = "update-in-progress.json"; // names the backup of an update that has not finished
const isLock = (name) => name.endsWith(".lock"); // a live process's own (#429): never copied, removed or put back
const stateEntries = (state) => (fs.existsSync(state) ? fs.readdirSync(state).filter((name) => !KEEP.includes(name) && !isLock(name)) : []);

/** The backup folder made now: { dir, from, to } */
function backUp(state, configFile, { from, to, keep, now = new Date() }) {
  const dir = path.join(state, "backups", `${now.toISOString().replace(/[:.]/g, "-")}-v${from}`);
  fs.mkdirSync(path.join(dir, "state"), { recursive: true });
  for (const name of stateEntries(state)) copyTree(path.join(state, name), path.join(dir, "state", name), { skipGone: true });
  fs.copyFileSync(configFile, path.join(dir, "trickster.config.json"));
  const settings = path.join(path.dirname(configFile), SETTINGS);
  if (fs.existsSync(settings)) fs.copyFileSync(settings, path.join(dir, "claude-settings.json"));
  const own = cloneSettings.fileOf(path.dirname(configFile)), owned = !!own && !!fs.lstatSync(own, { throwIfNoEntry: false });
  if (owned) copyTree(own, path.join(dir, "clone-settings.json")); // refuses a link
  // Marker distinguishes a new backup with absent settings from an older backup that did not cover them.
  writeJson(path.join(dir, "plugin-settings.json"), { existed: fs.existsSync(settings), clone: owned });
  writeJson(path.join(dir, "backup.json"), { from, to, at: now.toISOString(), ...(keep ? { keep } : {}) });
  return { dir, from, to };
}

/** The state folder put back as the backup holds it; with `configFile`, the config too; `ownSettings`: this computer's settings too */
function restore(state, backup, configFile, { ownSettings = false } = {}) {
  const settings = configFile && path.join(path.dirname(configFile), SETTINGS);
  let marker;
  try {
    if (configFile) marker = readJson(path.join(backup.dir, "plugin-settings.json"), null);
    const saved = path.join(backup.dir, "state");
    const names = fs.readdirSync(saved).filter((name) => !isLock(name)); // a backup that cannot be read: nothing removed yet
    for (const name of stateEntries(state)) fs.rmSync(path.join(state, name), { recursive: true, force: true });
    for (const name of names) copyTree(path.join(saved, name), path.join(state, name));
    require("../story/copies").baseline(state, "update");
    if (configFile) {
      fs.copyFileSync(path.join(backup.dir, "trickster.config.json"), configFile);
      if (marker?.existed) {
        fs.mkdirSync(path.dirname(settings), { recursive: true });
        fs.copyFileSync(path.join(backup.dir, "claude-settings.json"), settings);
      } else if (marker) fs.rmSync(settings, { force: true });
      const own = cloneSettings.fileOf(path.dirname(configFile));
      if (ownSettings && own && typeof marker?.clone === "boolean") { // an older backup did not cover it
        if (marker.clone) {
          fs.mkdirSync(path.dirname(own), { recursive: true });
          fs.copyFileSync(path.join(backup.dir, "clone-settings.json"), own);
        } else fs.rmSync(own, { force: true });
        cloneSettings.forget(path.dirname(configFile));
      }
    }
  } catch (error) {
    const settingsHint = (marker?.existed ? `, its claude-settings.json over ${settings}` : "") + (ownSettings && marker?.clone ? `, its clone-settings.json over ${cloneSettings.fileOf(path.dirname(configFile))}` : "");
    throw new Error(`restoring the backup failed (${error.message}): restore by hand from ${backup.dir} (its state/ folder into ${state}${configFile ? `, its trickster.config.json over ${configFile}` : ""}${settingsHint})`);
  }
}

/** A backup folder's backup.json, {} when it cannot be read; never moved aside: a moved one would read as a broken backup */
function metaOf(dir) {
  try { return JSON.parse(fs.readFileSync(path.join(dir, "backup.json"), "utf8").replace(/^\uFEFF/, "")) || {}; } catch { return {}; }
}

/** Every backup, newest first: [{ dir, from, to, at }] */
function backups(state) {
  const root = path.join(state, "backups");
  if (!fs.existsSync(root)) return [];
  return fs.readdirSync(root).map((name) => ({ dir: path.join(root, name), ...metaOf(path.join(root, name)) }))
    .filter((one) => one.from).sort((a, b) => String(b.at).localeCompare(String(a.at)));
}

const NAMED = /^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z-v\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/; // backUp's own folder names
const isFolder = (dir) => { try { return fs.lstatSync(dir).isDirectory(); } catch { return false; } }; // a link is not one

/**
 * The backups of a stopped or failed update, which lack their backup.json (docs/specs/keep-light.md, value 8)
 * → { broken: [names to remove], kept: [[name, why]] }. None without a complete backup; only under the update's lock.
 */
function broken(state) {
  const root = path.join(state, "backups");
  const out = { broken: [], kept: [] };
  if (!isFolder(root)) return out;
  let running = null;
  try { running = path.basename(String(JSON.parse(fs.readFileSync(path.join(state, RUNNING), "utf8")).backup)); } catch (error) {
    if (error.code !== "ENOENT") return { broken: [], kept: [[RUNNING, "cannot be read: no backup goes"]] };
  }
  let complete = false;
  for (const name of fs.readdirSync(root).filter((one) => NAMED.test(one) && isFolder(path.join(root, one)))) {
    if (fs.existsSync(path.join(root, name, "backup.json"))) {
      if (metaOf(path.join(root, name)).from) complete = true;
      else out.kept.push([name, "its backup.json cannot be read"]);
    } else if (name !== running) out.broken.push(name);
  }
  if (!complete && out.broken.length) return { broken: [], kept: [...out.kept, ...out.broken.map((name) => [name, "no complete backup exists yet"])] };
  return out;
}

/** The state format a backup holds: its format.json, else its config's */
function formatOf(dir) {
  const read = (file) => { try { return JSON.parse(fs.readFileSync(path.join(dir, file), "utf8").replace(/^\uFEFF/, "")); } catch { return null; } };
  return read(path.join("state", "format.json"))?.format ?? read("trickster.config.json")?.version ?? 0;
}

const remove = (one) => fs.rmSync(one.dir, { recursive: true, force: true });
const others = (state, kept) => backups(state).filter((one) => !one.keep && path.resolve(one.dir) !== path.resolve(kept.dir));

/** Removes every backup but `kept`, the newest one of a format older than `format` and the copies made before going back */
function prune(state, kept, format) {
  const rest = others(state, kept);
  const older = rest.find((one) => formatOf(one.dir) < format);
  rest.filter((one) => one !== older).forEach(remove);
}

/** Going back: the backups of a newer format are superseded by `kept`, the newer state as it is now */
function dropNewer(state, kept, format) {
  others(state, kept).filter((one) => formatOf(one.dir) > format).forEach(remove);
}

/** Marks an update as running on `backup`: a crash before `finished` leaves the marker for the next run */
const markRunning = (state, backup) => writeJson(path.join(state, RUNNING), { backup: backup.dir, from: backup.from, to: backup.to });
const finished = (state) => fs.rmSync(path.join(state, RUNNING), { force: true });

/** An update that stopped halfway: its backup (state and config) restored first; true when there was one */
function recoverRunning(state, configFile, out) {
  const running = readJson(path.join(state, RUNNING), null, { warn: () => {} });
  if (!running) return false;
  const dir = path.resolve(String(running.backup || ""));
  // only a backup folder of this state: the marker is a file anyone could edit
  const real = (file) => fs.realpathSync.native(file).toLowerCase(); // an 8.3 name and the long one are one folder
  if (!fs.existsSync(dir) || !fs.existsSync(path.join(state, "backups")) || real(path.dirname(dir)) !== real(path.join(state, "backups"))) throw new Error(`${path.join(state, RUNNING)} names no backup of this clone (${running.backup}): restore by hand from ${path.join(state, "backups")}, then delete it`);
  restore(state, { dir }, configFile);
  finished(state);
  out(`An earlier update (${running.from} to ${running.to}) stopped halfway: restored its backup ${dir}.`);
  return true;
}

module.exports = { backUp, restore, backups, broken, prune, dropNewer, markRunning, finished, recoverRunning };
