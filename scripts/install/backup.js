// The update's backup (spec Flow 7): <state>/backups/<time>-v<from>/ holds the state folder (all but the saved copies
// and the backups) and the config, so a failed migration restores both and a reverted pin finds the state it left.
// Backups older than the newest go after the next successful update. Tests: test/journeys/update.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { copyTree, readJson, writeJson } = require("../lib/artifacts");

const KEEP = ["pkg", "backups"]; // never backed up, never removed by a restore
const stateEntries = (state) => (fs.existsSync(state) ? fs.readdirSync(state).filter((name) => !KEEP.includes(name)) : []);

/** The backup folder made now: { dir, from, to } */
function backUp(state, configFile, { from, to, now = new Date() }) {
  const dir = path.join(state, "backups", `${now.toISOString().replace(/[:.]/g, "-")}-v${from}`);
  fs.mkdirSync(path.join(dir, "state"), { recursive: true });
  for (const name of stateEntries(state)) copyTree(path.join(state, name), path.join(dir, "state", name));
  fs.copyFileSync(configFile, path.join(dir, "trickster.config.json"));
  writeJson(path.join(dir, "backup.json"), { from, to, at: now.toISOString() });
  return { dir, from, to };
}

/** The state folder put back as the backup holds it; with `configFile`, the config too */
function restore(state, backup, configFile) {
  for (const name of stateEntries(state)) fs.rmSync(path.join(state, name), { recursive: true, force: true });
  const saved = path.join(backup.dir, "state");
  for (const name of fs.readdirSync(saved)) copyTree(path.join(saved, name), path.join(state, name));
  if (configFile) fs.copyFileSync(path.join(backup.dir, "trickster.config.json"), configFile);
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

module.exports = { backUp, restore, backups, prune };
