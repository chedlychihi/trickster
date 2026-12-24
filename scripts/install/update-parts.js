// Parts of `trickster update` (update.js): the git hooks' copy, override warnings, staging clean-up, the clone's own version
// file <state>/pkg/current.json `{ version, at, previous }` (value 4) and `--rollback`.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { isDeepStrictEqual } = require("node:util");
const { gitPaths, verifyCopy, namedVersion } = require("../../hooks/pinned");
const { CONFIG_FILE, withDefaults, isInside } = require("../lib/config");
const { compareVersions } = require("../lib/dev-version");
const { readJson, writeJson } = require("../lib/artifacts");
const { loadOverrides, coreFile } = require("../lib/overrides");
const { reloadNeeded } = require("../lib/reload-needed");
const { backUp, restore, backups, dropNewer } = require("./backup");

const CURRENT = "current.json"; // in <state>/pkg: the version this clone runs
class UpdateError extends Error {}
const shaOf = (file) => (fs.existsSync(file) ? crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex").slice(0, 12) : "none");
const older = (a, b) => { try { return compareVersions(a, b) < 0; } catch { return false; } }; // a name that is no release or dev version is never older

const unnumbered = ({ version, ...rest }) => rest;
/** #1253: the config is written only when the new version replaces something in it, never for its number alone */
const replaces = (next, raw) => !isDeepStrictEqual(unnumbered(next), unnumbered(raw));

/** The git hooks run <state>/githooks/pinned.js with plugin.json beside it: both from the copy now pinned */
function refreshGitHooks(state, copy) {
  const dir = path.join(state, "githooks");
  if (!fs.existsSync(dir)) return false;
  fs.copyFileSync(path.join(copy, "hooks", "pinned.js"), path.join(dir, "pinned.js"));
  fs.copyFileSync(path.join(copy, ".claude-plugin", "plugin.json"), path.join(dir, "plugin.json"));
  return true;
}

/** One warning per override whose core file differs between the old copy and the new one */
function overrideWarnings(top, raw, oldCopy, newCopy, from, version) {
  if (!oldCopy || !fs.existsSync(oldCopy)) return [];
  return loadOverrides(top, withDefaults(raw), { coreRoot: newCopy }).active.flatMap((one) => {
    const before = shaOf(coreFile(one.kind, one.name, oldCopy));
    const after = shaOf(one.core);
    if (before === after) return [];
    const core = path.relative(newCopy, one.core).replace(/\\/g, "/");
    return [`warning: override ${one.kind}:${one.name} (${one.relative}) replaces ${core}, which changed: trickster ${from} sha256 ${before}, trickster ${version} sha256 ${after}. The override is unchanged: compare it yourself.`];
  });
}

/** Staging folders of an update that died (`.v<version>-<pid>`) removed; a lone aside (`-old`) put back as the copy */
function clearStaging(pkg) {
  if (!fs.existsSync(pkg)) return;
  for (const name of fs.readdirSync(pkg).filter((one) => /^\.v.+-\d+(-old)?$/.test(one))) {
    const copy = path.join(pkg, name.replace(/^\.(v.+)-\d+-old$/, "$1"));
    if (name.endsWith("-old") && !fs.existsSync(copy)) fs.renameSync(path.join(pkg, name), copy);
    else fs.rmSync(path.join(pkg, name), { recursive: true, force: true });
  }
}

/** Write current.json for `version`; `previous` is the version this clone ran before (when its copy is saved), else the old one kept */
function writeCurrent(state, version, from) {
  const file = path.join(state, "pkg", CURRENT), old = readJson(file, {}, { warn: () => {} });
  const candidate = old.version ?? from;
  const previous = candidate && candidate !== version && fs.existsSync(path.join(state, "pkg", `v${candidate}`)) ? candidate : old.previous;
  writeJson(file, { version, at: new Date().toISOString(), ...(previous ? { previous } : {}) });
}

/** Back to the backup the version running left, when the state was migrated past what it reads; true when done. The newer
 * state is saved first: what was added after the update is only there (#1191) */
function goBack(state, configFile, marker, { version, format, out }) {
  if ((marker.format ?? 1) <= format) return false;
  const backup = backups(state).find((one) => one.from === version && !one.keep);
  if (!backup) throw new UpdateError(`the state is format ${marker.format} (trickster ${marker.version}), newer than trickster ${version} reads (${format}), and no backup of ${version} is left: update trickster to ${marker.version} or later`);
  const newer = backUp(state, configFile, { from: marker.version ?? "0.0.0", to: version, keep: true });
  dropNewer(state, newer, format);
  restore(state, backup);
  out(`The older list is back. Your newer list is kept in ${newer.dir}: stories filed after the update are only there`);
  out(`Restored the state trickster ${version} left (${path.basename(backup.dir)}).`);
  return true;
}

/** `update --rollback`: the saved copy of `previous` becomes this clone's version again; no committed file, no network */
function rollbackNow(root, { out = console.log } = {}) {
  const where = gitPaths(root);
  if (!where) throw new UpdateError(`not in a git checkout: ${root}`);
  const raw = readJson(path.join(where.top, CONFIG_FILE), null, { warn: () => {} });
  if (!raw) throw new UpdateError(`no readable ${CONFIG_FILE} in ${where.top}: run /trickster:setup first`);
  const stateName = raw.state?.dir ?? ".trickster";
  if (!isInside(stateName)) throw new UpdateError(`${CONFIG_FILE}: state.dir must be a relative folder inside the main checkout`);
  const state = path.join(where.main, stateName);
  const file = path.join(state, "pkg", CURRENT), now = readJson(file, {}, { warn: () => {} });
  if (!now.previous) throw new UpdateError("no previous copy to roll back to. Nothing changed.");
  if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(String(now.previous))) throw new UpdateError(`the previous copy ${JSON.stringify(now.previous)} is not a version number. Nothing changed.`); // it names a folder
  const copy = verifyCopy(state, now.previous);
  if (copy.problem || copy.version !== now.previous) throw new UpdateError(`the previous copy ${now.previous} cannot be used: ${copy.problem || `it holds version ${copy.version}`}. Nothing changed.`);
  writeJson(file, { version: now.previous, at: new Date().toISOString(), previous: now.version });
  refreshGitHooks(state, copy.dir);
  const { needed, area } = reloadNeeded(state, now.version, now.previous);
  out(`Rolled back to ${now.previous}: ${needed ? `type /reload-plugins (${area} changed)` : "no reload needed for this update"}`);
  return 0;
}

/**
 * Which saved versions (<state>/pkg/v<version>) stay (value 5 of docs/specs/own-cleanup.md): the newest 5, the current one, the one
 * before it and each one a config names (`configs`: { "<where>": parsed trickster.config.json } of the base and the standing worktrees).
 * → { keep: { version: reason }, remove: [version, newest first] }; a name no saved copy has is never added; a name no release or dev version stays
 */
function trimVersions({ saved, current, previous, configs = {} }) {
  const have = new Set(saved), keep = {};
  const add = (version, why) => { if (have.has(version) && !keep[version]) keep[version] = why; };
  const named = saved.filter((one) => { try { compareVersions(one, one); return true; } catch { return false; } });
  const newest = named.sort(compareVersions).reverse();
  newest.slice(0, 5).forEach((one) => add(one, "newest 5"));
  add(current, "current");
  add(previous, "before the current");
  for (const [where, raw] of Object.entries(configs)) add(namedVersion(raw), `named by ${where}`);
  saved.filter((one) => !newest.includes(one)).forEach((one) => add(one, "not a version name"));
  return { keep, remove: newest.filter((one) => !keep[one]) };
}

module.exports = { goBack, trimVersions, CURRENT, UpdateError, shaOf, older, refreshGitHooks, overrideWarnings, replaces, clearStaging, writeCurrent, rollbackNow };
