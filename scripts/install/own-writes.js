// #1126 (docs/specs/update-own-migration.md): what `trickster update` wrote into the committed files (config, settings,
// workflow) is never the owner's uncommitted work. The update records the sha256 of each file it wrote in
// <state>/own-writes.json; a dirty file whose bytes still equal its record is the update's own write (a hand edit changes
// the bytes, so it blocks as before). The record goes once the file equals HEAD. Tests: test/unit/update-own-migration.test.js.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { spawnSync } = require("node:child_process");
const { readJson, writeJson } = require("../lib/artifacts");
const { CONFIG_FILE } = require("../lib/config");

const RECORDS = "own-writes.json";
const quiet = { warn: () => {} };
const sha = (bytes) => crypto.createHash("sha256").update(bytes).digest("hex");
const key = (top, file) => path.relative(top, file).split(path.sep).join("/");
const bytes = (file) => (fs.existsSync(file) ? fs.readFileSync(file) : null);
const stateOf = (main) => path.join(main, readJson(path.join(main, CONFIG_FILE), null, quiet)?.state?.dir ?? ".trickster");

/** The dirty `files` (names relative to `main`, as git prints them) that are the update's own writes */
function ownFiles(main, files) {
  if (!files.length) return [];
  const records = readJson(path.join(stateOf(main), RECORDS), {}, quiet);
  return files.filter((name) => { try { return records[name] === sha(fs.readFileSync(path.join(main, name))); } catch { return false; } });
}

/** The dirty `files` that are not the update's own writes: the owner's work */
function foreign(main, files) {
  const own = ownFiles(main, files);
  return files.filter((name) => !own.includes(name));
}

/** The bytes of `files` now, for `record` to compare with after the update wrote them */
const snapshot = (files) => files.map(bytes);

/** Records the sha256 of every file of `files` the update changed since `before`; drops the record of a file equal to HEAD */
function record(state, top, files, before) {
  const file = path.join(state, RECORDS);
  const old = readJson(file, {}, quiet), records = { ...old };
  files.forEach((one, i) => {
    const now = bytes(one), name = key(top, one);
    if (now && !(before[i] && now.equals(before[i]))) records[name] = sha(now);
    if (name in records && spawnSync("git", ["diff", "--quiet", "HEAD", "--", name], { cwd: top, windowsHide: true }).status === 0) delete records[name];
  });
  if (JSON.stringify(records) !== JSON.stringify(old)) writeJson(file, records);
}

module.exports = { ownFiles, foreign, snapshot, record };
