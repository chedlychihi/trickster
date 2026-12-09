// `trickster update` (spec Flow 7; "Claude's defaults": hooks and scripts; Spec values, "Overrides"), run from the
// plugin of the version to move to (/trickster:update, after the owner updated the plugin). It refuses a config newer
// than this package reads, a tag that moved since its record (naming both SHAs) and a plugin whose files differ from
// the tag's (line endings aside: #42); backs up the state and the config; saves tag v<version> in
// <state>/pkg/v<version>/ with its SHA-256 and commit; migrates the config (the pin moves here: commit it in a PR) and
// the state; refreshes <state>/githooks/plugin.json and pinned.js; warns per override whose core file changed, never
// editing it. A failure after the backup restores it: still on the old version. Going back (the pin PR reverted): this
// older version finds the state migrated past what it reads and restores the backup it left. No config command runs.
// The dev pin (docs/specs/dev-pin.md): a dev-channel config says "dev"; <state>/pkg/current.json, written last, names
// the version; the PR line prints only when the config's or the settings' bytes changed.
// It names the source and the tag's commit before it changes anything, and one update runs at a time per clone.
// Tests: test/journeys/update.test.js.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { gitPaths, hashDir, verifyCopy, devVersion } = require("../../hooks/pinned");
const { CONFIG_FILE, FORMAT, validateConfig, withDefaults, isInside } = require("../lib/config");
const { MIGRATIONS, REPAIRS } = require("../lib/migrations");
const { strictNote } = require("../lib/config-profiles");
const { isRelease, compareVersions } = require("../lib/dev-version");
const { readJson, writeJson, withLock } = require("../lib/artifacts");
const { trustDir } = require("../lib/main-checkout");
const { loadOverrides, coreFile } = require("../lib/overrides");
const { defaultSource, checkSource, tagCommit, fetchTag, differences } = require("./source");
const { backUp, restore, backups, prune, markRunning, finished, recoverRunning } = require("./backup");
const { prepareSettings, SETTINGS } = require("./plugin-settings");
const { playbooks, repairPlaybooks } = require("../lib/playbooks");
const CI = require("./ci-file");
const { FLOW, currentPin } = require("./ci-workflow");

const ROOT = path.join(__dirname, "..", "..");
const VERSION = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8")).version;
const MARKER = "format.json"; // the state's format and the version that wrote it
const CURRENT = "current.json"; // in <state>/pkg: the dev pin's version in this clone (docs/specs/dev-pin.md)
const HELD = "TRICKSTER_UPDATE_HELD"; // the pid of a parent that holds the update lock for this run (latest.js)

class UpdateError extends Error {}
const refuse = (message) => { throw new UpdateError(message); };
const shaOf = (file) => (fs.existsSync(file) ? crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex").slice(0, 12) : "none");

/** The git hooks run <state>/githooks/pinned.js with plugin.json beside it: both from the copy now pinned */
function refreshGitHooks(state, copy) {
  const dir = path.join(state, "githooks");
  if (!fs.existsSync(dir)) return false;
  fs.copyFileSync(path.join(copy, "hooks", "pinned.js"), path.join(dir, "pinned.js"));
  fs.copyFileSync(path.join(copy, ".claude-plugin", "plugin.json"), path.join(dir, "plugin.json"));
  return true;
}

/** One warning per override whose core file differs between the old copy and the new one */
function overrideWarnings(top, raw, oldCopy, newCopy, from) {
  if (!oldCopy || !fs.existsSync(oldCopy)) return [];
  return loadOverrides(top, withDefaults(raw), { coreRoot: newCopy }).active.flatMap((one) => {
    const before = shaOf(coreFile(one.kind, one.name, oldCopy));
    const after = shaOf(one.core);
    if (before === after) return [];
    const core = path.relative(newCopy, one.core).replace(/\\/g, "/");
    return [`warning: override ${one.kind}:${one.name} (${one.relative}) replaces ${core}, which changed: trickster ${from} sha256 ${before}, trickster ${VERSION} sha256 ${after}. The override is unchanged: compare it yourself.`];
  });
}

/** Back to the backup the version running left, when the state was migrated past what it reads; true when done */
function goBack(state, marker, out) {
  if ((marker.format ?? 1) <= FORMAT) return false;
  const backup = backups(state).find((one) => one.from === VERSION);
  if (!backup) refuse(`the state is format ${marker.format} (trickster ${marker.version}), newer than trickster ${VERSION} reads (${FORMAT}), and no backup of ${VERSION} is left: update trickster to ${marker.version} or later`);
  restore(state, backup);
  out(`Restored the state trickster ${VERSION} left (${path.basename(backup.dir)}).`);
  return true;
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

const older = (a, b) => { try { return compareVersions(a, b) < 0; } catch { return false; } }; // a name that is no release or dev version is never older

function updateNow(root, { source, out = console.log, rename = fs.renameSync, workflow: force = false, to } = {}) {
  if (source !== undefined) checkSource(source);
  if (to !== undefined && to !== VERSION) refuse(`--to ${to}: this plugin is trickster ${VERSION}`);
  const where = gitPaths(root);
  if (!where) refuse(`not in a git checkout: ${root}`);
  const configFile = path.join(where.top, CONFIG_FILE);
  if (!fs.existsSync(configFile)) refuse(`no ${CONFIG_FILE} in ${where.top}: run /trickster:setup first`);
  let raw;
  try { raw = JSON.parse(fs.readFileSync(configFile, "utf8").trimStart()); } catch (error) { refuse(`${CONFIG_FILE} is not valid JSON (${error.message})`); }
  const format = raw.version ?? 1;
  if (format > FORMAT) refuse(`${CONFIG_FILE} is format ${format}, newer than trickster ${VERSION} reads (${FORMAT}): update the plugin to the version that wrote it, then /trickster:update`);
  if (!isRelease(VERSION) && raw.channel !== "dev") refuse(`trickster ${VERSION} is a dev version and ${CONFIG_FILE} channel is ${raw.channel ?? "release"} (the default): a release project moves to releases only; set "channel": "dev" to take dev versions. Nothing changed.`);
  const stateName = raw.state?.dir ?? ".trickster";
  if (!isInside(stateName)) refuse(`${CONFIG_FILE}: state.dir must be a relative folder inside the main checkout`);
  const repaired = repairPlaybooks(raw, where.top);
  const usable = withDefaults(repaired.config); // a refused path counts as its default; both update paths save the reset
  playbooks(where.top, usable); // an unsafe default is refused before recovery, staging or config writes
  const state = path.join(where.main, stateName);
  const pinned = raw.channel === "dev" ? devVersion(state) : raw.trickster; // dev: the clone's own version (current.json), none yet: nothing to compare
  const migratedPast = raw.channel === "dev" && (readJson(path.join(state, MARKER), {}).format ?? 1) > FORMAT; // goBack restores the backup this version left (dev only): a revert, not a move back
  if (to === undefined && !migratedPast && pinned && older(VERSION, pinned)) refuse(`refused: this plugin is trickster ${VERSION}, older than this clone's pin ${pinned}: a plain update never moves the pin back. Reload the plugin or run /trickster:update. To go back on purpose: trickster update --from-chat ${VERSION}. Nothing changed.`);
  const workflow = CI.update(where.top, usable, out, { force, version: VERSION }); // path/link refusal precedes recovery, staging and every write
  if (recoverRunning(state, configFile, out)) return updateNow(root, { source, out, rename, workflow: force, to }); // from the restored config
  clearStaging(path.join(state, "pkg"));
  // a version number only: it names folders (pkg/v<from>, the backup); the dev pin's is this clone's current.json
  const dev = raw.trickster === "dev";
  const from = dev ? devVersion(state) ?? VERSION : /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(raw.trickster) ? raw.trickster : VERSION;
  const moveCurrent = () => { if ((raw.channel ?? "release") === "dev") writeJson(path.join(state, "pkg", CURRENT), { version: VERSION, at: new Date().toISOString() }); };
  if (goBack(state, readJson(path.join(state, MARKER), {}), out) && verifyCopy(state, VERSION).version === VERSION && (dev || from === VERSION)) {
    if (repaired.notice) {
      writeJson(configFile, repaired.config); // save before creating a default; a failed save must create nothing
      out(`notice: ${repaired.notice}`);
      out(`On trickster ${VERSION} again: commit ${CONFIG_FILE} in a PR (the other clone runs update after it merges).`);
    }
    for (const { file } of playbooks(where.top, usable, { create: true })) out(`Created ${file}: commit this project's playbook`);
    prepareSettings(where.top, VERSION, raw.channel)();
    moveCurrent();
    if (raw.prGate?.ci === "github") workflow.save(currentPin(root, usable));
    const refreshed = refreshGitHooks(state, path.join(state, "pkg", `v${VERSION}`));
    out(`On trickster ${VERSION} again${refreshed ? "; the git hooks run it" : ""}.`);
    return 0;
  }
  const marker = readJson(path.join(state, MARKER), {});
  const saveSettings = prepareSettings(where.top, VERSION, raw.channel);
  const committed = [configFile, path.join(where.top, SETTINGS), ...(raw.prGate?.ci === "github" ? [path.join(where.top, FLOW)] : [])];
  const bytesOf = () => committed.map((file) => (fs.existsSync(file) ? fs.readFileSync(file, "latin1") : null)).join("\0");
  const before = bytesOf();

  const src = source || defaultSource();
  out(`Fetching trickster v${VERSION} from ${src}`);
  const commit = tagCommit(src, VERSION);
  out(`Source: ${src}, tag v${VERSION} at commit ${commit}`); // shown before anything changes
  const recordFile = path.join(state, "pkg", `v${VERSION}.json`);
  const record = readJson(recordFile, null);
  if (record?.commit && record.commit !== commit) refuse(`refused: the tag v${VERSION} moved to another commit: saved ${record.commit}, now ${commit}. Nothing changed.`);
  const staging = path.join(state, "pkg", `.v${VERSION}-${process.pid}`);
  const copy = path.join(state, "pkg", `v${VERSION}`);
  const aside = `${staging}-old`; // a copy of this version saved before: put back if this update fails
  fs.rmSync(staging, { recursive: true, force: true });
  fs.mkdirSync(staging, { recursive: true });
  let backup;
  let installed = false;
  try {
    fetchTag(src, VERSION, commit, staging);
    for (const file of ["package.json", path.join(".claude-plugin", "plugin.json")]) {
      const found = readJson(path.join(staging, file), {}).version;
      if (found !== VERSION) refuse(`tag v${VERSION} holds ${file} version ${found}: not trickster ${VERSION}`);
    }
    const differ = differences(ROOT, staging);
    if (differ.length) refuse(`refused: this plugin's files differ from tag v${VERSION} (${differ.slice(0, 5).join(", ")}${differ.length > 5 ? ", …" : ""}): update the plugin again, then /trickster:update. Nothing changed.`);
    backup = backUp(state, configFile, { from, to: VERSION });
    markRunning(state, backup);
    const notices = [];
    let next = structuredClone(raw);
    for (const step of MIGRATIONS.filter((one) => one.to > format && one.config)) {
      notices.push(typeof step.notice === "function" ? step.notice(next) : step.notice);
      next = step.config(next);
    }
    const context = { root: where.top };
    for (const step of REPAIRS.filter((one) => one.config)) { const notice = step.notice(next, context); next = step.config(next, context); if (notice) notices.push(notice); }
    notices.push(strictNote(next.prGate?.profiles)); // #677 C2: a note only, nothing rewrites a stored value
    next.version = FORMAT;
    next.trickster = next.channel === "dev" ? "dev" : VERSION; // the dev pin: the exact version is current.json's
    const errors = validateConfig(next);
    if (errors.length) refuse(`the migrated ${CONFIG_FILE} is not valid: ${errors.join("; ")}`);
    for (const { file } of playbooks(where.top, withDefaults(next), { create: true })) out(`Created ${file}: commit this project's playbook`);
    for (const step of MIGRATIONS.filter((one) => one.to > (marker.format ?? 1) && one.state)) { step.state(state); if (typeof step.notice === "string" && !notices.includes(step.notice)) notices.push(step.notice); }
    for (const step of REPAIRS.filter((one) => one.state)) { const notice = step.state(state); if (notice) notices.push(notice); }
    if (fs.existsSync(copy)) rename(copy, aside);
    rename(staging, copy);
    installed = true;
    writeJson(recordFile, { version: VERSION, commit, sha256: hashDir(copy), source: src });
    saveSettings();
    if (JSON.stringify(next) !== JSON.stringify(raw)) writeJson(configFile, next);
    writeJson(path.join(state, MARKER), { format: FORMAT, version: VERSION });
    workflow.save(commit, { config: JSON.stringify(next) !== JSON.stringify(raw) });
    finished(state);
    const refreshed = refreshGitHooks(state, copy);
    if (saveSettings.removed.length) notices.push(`removed from ${SETTINGS} permissions.deny: ${saveSettings.removed.join(", ")} (a rule trickster no longer needs)`);
    // #294, #383: every allow rule not yet allowed; written only on the owner's yes (setup --allow). No old copy is read.
    const offer = saveSettings.unallowed;
    if (offer.length) out(`offer: allow trickster's own commands in ${SETTINGS}: ${offer.join(", ")}. On the owner's yes run: trickster setup --allow`);
    for (const notice of notices.filter(Boolean)) out(`notice: ${notice}`);
    for (const line of overrideWarnings(where.top, next, path.join(state, "pkg", `v${from}`), copy, from)) out(line);
    prune(state, backup);
    fs.rmSync(aside, { recursive: true, force: true });
    moveCurrent(); // last: current.json never names a copy that is not saved
    // #275: an installed PATH shim gets this version's runner (never the user Path); a failure only warns, the copy is saved
    try { require("./shim").refreshShim(); } catch (error) { out(`notice: the PATH shim's runner was not refreshed: ${error.message}`); }
    out(`Saved trickster ${VERSION} (commit ${commit.slice(0, 12)}) in ${copy}${refreshed ? "; the git hooks run it" : ""}.`);
    const moved = from === VERSION ? `trickster ${VERSION}` : `The pin moved from ${from} to ${VERSION}`;
    if (bytesOf() !== before) out(`${moved}: commit ${CONFIG_FILE} and .claude/settings.json${workflow.changed() ? ` and ${FLOW}` : ""} in a PR (the other clone runs update after it merges).`);
    return 0;
  } catch (error) {
    workflow.restore();
    fs.rmSync(staging, { recursive: true, force: true });
    // the old copy back whenever it was moved aside, also when the new one never landed
    if (fs.existsSync(aside)) {
      try { fs.rmSync(copy, { recursive: true, force: true }); fs.renameSync(aside, copy); } catch (failed) {
        // the next update puts a lone aside back (clearStaging) and restores the backup (recoverRunning)
        refuse(`update to ${VERSION} failed: ${error.message}. Putting the old copy back failed: ${failed.message}. The old copy is in ${aside}: rename it to ${copy}, or run trickster update again.`);
      }
    } else if (installed) fs.rmSync(copy, { recursive: true, force: true });
    if (installed) { if (record) writeJson(recordFile, record); else fs.rmSync(recordFile, { force: true }); }
    if (!backup) throw error;
    try { restore(state, backup, configFile); } catch (failed) { refuse(`update to ${VERSION} failed: ${error.message}. ${failed.message}`); }
    finished(state);
    refuse(`update to ${VERSION} failed: ${error.message}. The backup is restored: still on ${from}.`);
  }
  return 1;
}

/** One update at a time per clone: the lock sits in <git common dir>/trickster/, where no branch can commit it */
function update(root, options = {}) {
  const trust = trustDir(root);
  if (!trust) refuse(`not in a git checkout: ${root}`);
  const file = path.join(trust, "update");
  try { return withLock(file, () => updateNow(root, options), { timeoutMs: 0 }); } catch (error) {
    const held = error.message.startsWith(file) && /is locked by pid (\S+)/.exec(error.message);
    // `update --latest` and the merge hold the lock around the new plugin's update, their child
    if (held && held[1] === String(process.ppid) && process.env[HELD] === held[1]) return updateNow(root, options);
    if (held) refuse(`another trickster update is running in this clone (pid ${held[1]}): let it finish, then run update again. Nothing changed.`);
    throw error;
  }
}

/** `trickster update [--source <repository>]` */
function main(args, { cwd = process.cwd(), out = console.log, err = (line) => process.stderr.write(`${line}\n`) } = {}) {
  const at = args.indexOf("--source"), toAt = args.indexOf("--to");
  let output = "";
  try {
    if (toAt >= 0 && !args[toAt + 1]) throw new UpdateError("--to needs a version");
    if (at >= 0 && !args[at + 1]) throw new UpdateError("--source needs a repository (a URL or a folder)");
    return update(cwd, { source: at >= 0 ? args[at + 1] : undefined, workflow: args.includes("--workflow"), to: toAt >= 0 ? args[toAt + 1] : undefined, out: (line) => { output += `${line}\n`; out(line); } });
  } catch (error) {
    const reason = `trickster update: ${error.message}`;
    err(reason);
    try {
      const { saveCause, causeTrust } = require("../lib/causes");
      const saved = saveCause(causeTrust(cwd), { command: "update", reason, output: `${output}${reason}\n` }, { err });
      if (saved) err(saved.line);
    } catch { err("cause: could not save the cause record"); }
    return 1;
  }
}

module.exports = { update, main, VERSION, MARKER, CURRENT, HELD, UpdateError };
