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
const { onlyTrickster, SETTINGS } = require("./plugin-settings");

const RECORDS = "own-writes.json";
const quiet = { warn: () => {} };
const sha = (bytes) => crypto.createHash("sha256").update(bytes).digest("hex");
const key = (top, file) => path.relative(top, file).split(path.sep).join("/");
const bytes = (file) => (fs.existsSync(file) ? fs.readFileSync(file) : null);
const stateOf = (main) => path.join(main, readJson(path.join(main, CONFIG_FILE), null, quiet)?.state?.dir ?? ".trickster");

/** #1193: is the settings file's difference to HEAD (the staged text's too) only trickster's lines? Then it is nobody's
 * work, with or without a record: the plugin's own update writes it before any record exists. */
function trickstersSettings(main) {
  const shown = (ref) => { const ran = spawnSync("git", ["show", `${ref}:${SETTINGS}`], { cwd: main, encoding: "utf8", windowsHide: true }); return ran.status === 0 ? ran.stdout : null; };
  const head = shown("HEAD"), staged = shown("");
  if (head === null || staged === null) return false;
  try { return onlyTrickster(head, fs.readFileSync(path.join(main, SETTINGS), "utf8")) && onlyTrickster(head, staged); } catch { return false; }
}

/** The dirty `files` (names relative to `main`, as git prints them) that are the update's own writes */
function ownFiles(main, files) {
  if (!files.length) return [];
  const records = readJson(path.join(stateOf(main), RECORDS), {}, quiet);
  return files.filter((name) => { try { return records[name] === sha(fs.readFileSync(path.join(main, name))) || (name === SETTINGS && trickstersSettings(main)); } catch { return false; } });
}

/** The dirty `files` that are not the update's own writes: the owner's work */
function foreign(main, files) {
  const own = ownFiles(main, files);
  return files.filter((name) => !own.includes(name));
}

const quietGit = (cwd, ...args) => spawnSync("git", args, { cwd, windowsHide: true }).status === 0;
/** Tracked and equal to HEAD; a failed read is no */
const atHead = (file) => fs.existsSync(path.dirname(file)) && quietGit(path.dirname(file), "ls-files", "--error-unmatch", "--", path.basename(file))
  && quietGit(path.dirname(file), "diff", "--quiet", "HEAD", "--", path.basename(file));

/** The bytes of `files` now and whether each is nobody's work (absent, or at HEAD), for `record` after the update wrote them */
const snapshot = (files) => files.map((file) => { const now = bytes(file); return { bytes: now, clean: !now || atHead(file) }; });

/** Records the sha256 of every file of `files` the update changed since `before`, never one the owner had edited (#1184); drops the record of a tracked file equal to HEAD */
function record(state, top, files, before) {
  const file = path.join(state, RECORDS);
  const old = readJson(file, {}, quiet), records = { ...old };
  files.forEach((one, i) => {
    const now = bytes(one), name = key(top, one);
    const was = before[i];
    if (now && !(was.bytes && now.equals(was.bytes)) && (was.clean || old[name] === sha(was.bytes))) records[name] = sha(now);
    if (name in records && atHead(one)) delete records[name];
  });
  if (JSON.stringify(records) !== JSON.stringify(old)) writeJson(file, records);
}

module.exports = { trickstersSettings, ownFiles, foreign, snapshot, record };
