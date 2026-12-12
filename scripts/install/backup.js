// The update's backup (spec Flow 7): <state>/backups/<time>-v<from>/ holds the state folder (all but the saved copies
// and the backups) and the config, so a failed migration restores both and a reverted pin finds the state it left.
// Backups older than the newest go after the next successful update. Tests: test/journeys/update.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { copyTree, readJson, writeJson } = require("../lib/artifacts");
const { SETTINGS } = require("./plugin-settings");

const KEEP = ["pkg", "backups"]; // never backed up, never removed by a restore
const RUNNING = "update-in-progress.json"; // names the backup of an update that has not finished
const isLock = (name) => name.endsWith(".lock"); // a live process's own (#429): never copied, removed or put back
const stateEntries = (state) => (fs.existsSync(state) ? fs.readdirSync(state).filter((name) => !KEEP.includes(name) && !isLock(name)) : []);

/** The backup folder made now: { dir, from, to } */
function backUp(state, configFile, { from, to, now = new Date() }) {
  const dir = path.join(state, "backups", `${now.toISOString().replace(/[:.]/g, "-")}-v${from}`);
  fs.mkdirSync(path.join(dir, "state"), { recursive: true });
  for (const name of stateEntries(state)) copyTree(path.join(state, name), path.join(dir, "state", name), { skipGone: true });
  fs.copyFileSync(configFile, path.join(dir, "trickster.config.json"));
  const settings = path.join(path.dirname(configFile), SETTINGS);
  if (fs.existsSync(settings)) fs.copyFileSync(settings, path.join(dir, "claude-settings.json"));
  // Marker distinguishes a new backup with absent settings from an older backup that did not cover them.
  writeJson(path.join(dir, "plugin-settings.json"), { existed: fs.existsSync(settings) });
  writeJson(path.join(dir, "backup.json"), { from, to, at: now.toISOString() });
  return { dir, from, to };
}

/** The state folder put back as the backup holds it; with `configFile`, the config too */
function restore(state, backup, configFile) {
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
    }
  } catch (error) {
    const settingsHint = marker?.existed ? `, its claude-settings.json over ${settings}` : "";
    throw new Error(`restoring the backup failed (${error.message}): restore by hand from ${backup.dir} (its state/ folder into ${state}${configFile ? `, its trickster.config.json over ${configFile}` : ""}${settingsHint})`);
  }
}

/** Every backup, newest first: [{ dir, from, to, at }] */
function backups(state) {
  const root = path.join(state, "backups");
  if (!fs.existsSync(root)) return [];
  return fs.readdirSync(root).map((name) => ({ dir: path.join(root, name), ...readJson(path.join(root, name, "backup.json"), {}, { warn: () => {} }) }))
    .filter((one) => one.from).sort((a, b) => String(b.at).localeCompare(String(a.at)));
}

/** Removes every backup but `kept` */
function prune(state, kept) {
  for (const one of backups(state)) if (path.resolve(one.dir) !== path.resolve(kept.dir)) fs.rmSync(one.dir, { recursive: true, force: true });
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

module.exports = { backUp, restore, backups, prune, markRunning, finished, recoverRunning };
