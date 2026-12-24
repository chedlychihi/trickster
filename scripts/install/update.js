// `trickster update` (spec Flow 7; "Claude's defaults": hooks and scripts; Spec values, "Overrides"), run from the
// plugin of the version to move to (/trickster:update, after the owner updated the plugin). It refuses a config newer
// than this package reads, a tag that moved since its record (naming both SHAs) and a plugin whose files differ from
// the tag's (line endings aside: #42); backs up the state and the config; saves tag v<version> in
// <state>/pkg/v<version>/ with its SHA-256 and commit; migrates the config (the pin moves here: commit it in a PR) and
// the state; refreshes <state>/githooks/plugin.json and pinned.js; warns per override whose core file changed, never
// editing it. A failure after the backup restores it: still on the old version. Going back (`--rollback`, then update;
// or the pin PR reverted): this older version finds the state migrated past what it reads and restores the backup it left. No config command runs.
// #1253: the config is written only when a setting is replaced, so its number may stay behind for good: what depends
// on the number (notices, --auto, the transition) reads the clone's marker. No chore PR: the config holds a channel and a minVersion floor, never the exact
// version; <state>/pkg/current.json `{ version, at, previous }`, written last, names this clone's version on every
// channel; the PR line names exactly the committed files whose bytes changed.
// `--auto` (session start) asks the owner instead of migrating; `--rollback` puts the previous saved copy back.
// It names the source and the tag's commit before it changes anything, and one update runs at a time per clone.
// Tests: test/install/update.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { isDeepStrictEqual } = require("node:util");
const { gitPaths, hashDir, verifyCopy, ownVersion, namedVersion } = require("../../hooks/pinned");
const { CONFIG_FILE, FORMAT, validateConfig, withDefaults, isInside } = require("../lib/config");
const { MIGRATIONS, REPAIRS } = require("../lib/migrations");
const { strictNote } = require("../lib/config-profiles");
const { isRelease } = require("../lib/dev-version");
const ownWrites = require("./own-writes");
const { readJson, writeJson, withLock, sleep } = require("../lib/artifacts");
const { trustDir } = require("../lib/main-checkout");
const { defaultSource, checkSource, tagCommit, fetchTag, differences } = require("./source");
const { backUp, restore, prune, markRunning, finished, recoverRunning } = require("./backup");
const { prepareSettings, SETTINGS } = require("./plugin-settings");
const { playbooks, repairPlaybooks } = require("../lib/playbooks");
const CI = require("./ci-file");
const { FLOW } = require("./ci-workflow");
const { CURRENT, UpdateError, older, refreshGitHooks, overrideWarnings, clearStaging, writeCurrent, rollbackNow, goBack } = require("./update-parts");
const { pullFirst } = require("./pull-first");

const ROOT = path.join(__dirname, "..", "..");
const VERSION = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8")).version;
const MARKER = "format.json"; // the state's format and the version that wrote it
const HELD = "TRICKSTER_UPDATE_HELD"; // the pid of a parent that holds the update lock for this run (latest.js)
const WAIT_MS = 10000; // the daily upkeep holds the lock for moments (docs/specs/keep-light.md, value 8)

const ATTEMPTS = 3, RETRY_MS = 1000; // docs/specs/update-lock-race.md, value 3

const unnumbered = ({ version, ...rest }) => rest; // #1253: the config is never written for its number alone
const refuse = (message, cause) => { throw new UpdateError(message, { cause }); };

/** docs/specs/short-menu.md value 6: the copy updated from still had the skills-list skill, so its menu was the long one */
const menuNotice = (oldCopy) => (fs.existsSync(path.join(oldCopy, "skills", "skills", "SKILL.md"))
  ? "The menu is shorter: 8 commands. The others no longer run when typed with /; ask in your own words, for example: give me a checkup." : null);
function updateNow(root, { source, out = console.log, rename = fs.renameSync, workflow: force = false, to, auto = false } = {}) {
  if (source !== undefined) checkSource(source);
  if (to !== undefined && to !== VERSION) refuse(`--to ${to}: this plugin is trickster ${VERSION}`);
  const where = gitPaths(root);
  if (!where) refuse(`not in a git checkout: ${root}`);
  const configFile = path.join(where.top, CONFIG_FILE);
  if (!fs.existsSync(configFile)) refuse(`no ${CONFIG_FILE} in ${where.top}: run /trickster:setup first`);
  const readConfig = () => {
    try { return JSON.parse(fs.readFileSync(configFile, "utf8").trimStart()); } catch (error) { refuse(`${CONFIG_FILE} is not valid JSON (${error.message})`); }
  };
  pullFirst(where, readConfig(), out); // only the base comes from the old config; synchronize before any update write
  const raw = readConfig(); // the fetched config, never the pre-pull migration input
  const format = raw.version ?? 1;
  if (format > FORMAT) refuse(`${CONFIG_FILE} is format ${format}, newer than trickster ${VERSION} reads (${FORMAT}): update the plugin to the version that wrote it, then /trickster:update`);
  if (!isRelease(VERSION) && raw.channel !== "dev") refuse(`trickster ${VERSION} is a dev version and ${CONFIG_FILE} channel is ${raw.channel ?? "stable"} (the default): a stable project moves to releases only; set "channel": "dev" to take dev versions. Nothing changed.`);
  const stateName = raw.state?.dir ?? ".trickster";
  if (!isInside(stateName)) refuse(`${CONFIG_FILE}: state.dir must be a relative folder inside the main checkout`);
  const state = path.join(where.main, stateName);
  const marked = readJson(path.join(state, MARKER), {}).format; // the format this clone has: the file's may stay behind
  const known = marked ?? format;
  if (auto && (marked ?? 1) < FORMAT) { // unattended: the owner migrates (spec value 9); no marker: every state step would run
    out(`needs the owner: this update migrates the config or state format (to ${FORMAT}); run /trickster:update`);
    return 0;
  }
  const repaired = repairPlaybooks(raw, where.top);
  const usable = withDefaults(repaired.config); // a refused path counts as its default; both update paths save the reset
  playbooks(where.top, usable); // an unsafe default is refused before recovery, staging or config writes
  const pinned = ownVersion(raw, state); // the config's exact version (`pin`, or the format-13 pin), else this clone's own (current.json); none yet: nothing to compare
  const own = !raw.pin && (raw.channel === "dev" || !namedVersion(raw)); // the version is the clone's own (goBack)
  if (to === undefined && pinned && older(VERSION, pinned)) refuse(`refused: this plugin is trickster ${VERSION}, older than this clone's pin ${pinned}: a plain update never moves the pin back. Reload the plugin or run /trickster:update. To go back on purpose: trickster update --rollback. Nothing changed.`);
  const workflow = CI.update(where.top, usable, out, { force, defer: known < 16 && !force }); // preflight every path before writes
  if (recoverRunning(state, configFile, out)) return updateNow(root, { source, out, rename, workflow: force, to, auto }); // from the restored config
  clearStaging(path.join(state, "pkg"));
  const from = pinned ?? VERSION; // a version number only: it names folders (pkg/v<from>, the backup)
  const moveCurrent = () => writeCurrent(state, VERSION, from);
  if (goBack(state, configFile, readJson(path.join(state, MARKER), {}), { version: VERSION, format: FORMAT, out }) && verifyCopy(state, VERSION).version === VERSION && (own || from === VERSION)) {
    if (repaired.notice && !auto) { // --auto writes no committed file (the owner's update does)
      writeJson(configFile, repaired.config); // save before creating a default; a failed save must create nothing
      out(`notice: ${repaired.notice}`);
      out(`On trickster ${VERSION} again: commit ${CONFIG_FILE} in a PR (the other clone runs update after it merges).`);
    }
    if (!auto) for (const { file } of playbooks(where.top, usable, { create: true })) out(`Created ${file}: commit this project's playbook`);
    if (!auto) prepareSettings(where.top, VERSION, raw.channel)();
    moveCurrent();
    if (!auto && raw.prGate?.ci === "github") workflow.save();
    const refreshed = refreshGitHooks(state, path.join(state, "pkg", `v${VERSION}`));
    out(`On trickster ${VERSION} again${refreshed ? "; the git hooks run it" : ""}.`);
    return 0;
  }
  const marker = readJson(path.join(state, MARKER), {});
  const saveSettings = prepareSettings(where.top, VERSION, raw.channel);
  const names = [CONFIG_FILE, SETTINGS, ...(raw.prGate?.ci === "github" || force ? [FLOW] : [])];
  const committed = names.map((name) => path.join(where.top, name));
  const bytesOf = () => committed.map((file) => (fs.existsSync(file) ? fs.readFileSync(file, "latin1") : null));
  const before = bytesOf(), written = ownWrites.snapshot(committed);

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
      if (step.to > known) notices.push(typeof step.notice === "function" ? step.notice(next) : step.notice); // once per clone
      next = step.config(next);
    }
    const context = { root: where.top };
    for (const step of REPAIRS.filter((one) => one.config)) { const notice = step.notice(next, context); next = step.config(next, context); if (notice) notices.push(notice); }
    notices.push(strictNote(next.prGate?.profiles)); // #677 C2: a note only, nothing rewrites a stored value
    next.version = FORMAT;
    if (next.pin) next.pin = VERSION; // an optional exact pin moves here: commit it in a PR
    const errors = validateConfig(next);
    if (errors.length) refuse(`the migrated ${CONFIG_FILE} is not valid: ${errors.join("; ")}`);
    for (const { file } of playbooks(where.top, withDefaults(next), { create: true })) out(`Created ${file}: commit this project's playbook`);
    const stored = () => { try { return fs.readFileSync(require("../story/store").listFile(state), "utf8"); } catch { return null; } };
    for (const step of MIGRATIONS.filter((one) => one.to > (marker.format ?? 1) && one.state)) { const was = stored(), made = step.state(state, backup); const line = step.report ? made : stored() !== was ? step.notice : null;if (typeof line === "string" && !notices.includes(line)) notices.push(line); }
    for (const step of REPAIRS.filter((one) => one.state)) { const notice = step.state(state); if (notice) notices.push(notice); }
    if (fs.existsSync(copy)) rename(copy, aside);
    rename(staging, copy);
    installed = true;
    writeJson(recordFile, { version: VERSION, commit, sha256: hashDir(copy), source: src });
    if (!auto) saveSettings(); // --auto changes no committed file: the owner's update writes settings, config and workflow
    if (!auto && !isDeepStrictEqual(unnumbered(next), unnumbered(raw))) writeJson(configFile, next);
    writeJson(path.join(state, MARKER), { format: FORMAT, version: VERSION });
    if (!auto) workflow.save();
    ownWrites.record(state, where.top, committed, written); // #1126: these bytes are the update's own, never the owner's work
    finished(state);
    const refreshed = refreshGitHooks(state, copy);
    if (saveSettings.removed.length) notices.push(`removed from ${SETTINGS} permissions.deny: ${saveSettings.removed.join(", ")} (a rule trickster no longer needs)`);
    // #294, #383: every allow rule not yet allowed; written only on the owner's yes (setup --allow). No old copy is read.
    const offer = saveSettings.unallowed;
    if (offer.length) out(`offer: allow trickster's own commands in ${SETTINGS}: ${offer.join(", ")}. On the owner's yes run: trickster setup --allow`);
    notices.push(menuNotice(path.join(state, "pkg", `v${from}`)));
    for (const notice of notices.filter(Boolean)) out(`notice: ${notice}`);
    if (known < 16 && raw.prGate?.ci === "github" && !force) out("Workflow transition: run trickster update --workflow");
    for (const line of overrideWarnings(where.top, next, path.join(state, "pkg", `v${from}`), copy, from, VERSION)) out(line);
    prune(state, backup, FORMAT);
    fs.rmSync(aside, { recursive: true, force: true });
    moveCurrent(); // last: current.json never names a copy that is not saved
    // #275: an installed PATH shim gets this version's runner (never the user Path); a failure only warns, the copy is saved
    try { require("./shim").refreshShim(); } catch (error) { out(`notice: the PATH shim's runner was not refreshed: ${error.message}`); }
    try { require("./rtk-hook").refreshStep(); } catch (error) { out(`notice: the copy of rtk's safety step was not refreshed: ${error.message}`); } // only when ~/.trickster/rtk.json names it
    out(`Saved trickster ${VERSION} (commit ${commit.slice(0, 12)}) in ${copy}${refreshed ? "; the git hooks run it" : ""}.`);
    const moved = next.pin && from !== VERSION ? `The pin moved from ${from} to ${VERSION}` : `trickster ${VERSION}`;
    const now = bytesOf(), changed = names.filter((_, i) => now[i] !== before[i]);
    if (changed.length) out(`${moved}: commit ${changed.join(" and ")} in a PR (the other clone runs update after it merges).`);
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
    try { restore(state, backup, configFile, { ownSettings: true }); } catch (failed) { refuse(`update to ${VERSION} failed: ${error.message}. ${failed.message}`); }
    finished(state);
    refuse(`update to ${VERSION} failed: ${error.message}. The backup is restored: still on ${from}.`, error);
  }
  return 1;
}

/** The file error behind a failed attempt when it may pass on its own, else null. A refusal, or a failure whose restore
 * failed too, carries no cause: never retried */
function passing(error) {
  const cause = error instanceof UpdateError ? error.cause : error;
  return cause && !(cause instanceof UpdateError) && (["ENOENT", "EBUSY", "EPERM", "EACCES"].includes(cause.code) || /is locked by pid /.test(cause.message)) ? cause : null;
}

/** updateNow, again after a passing file error: each attempt starts from the restored state */
function updateRetrying(root, options) {
  for (let attempt = 1; ; attempt += 1) {
    try { return updateNow(root, options); } catch (error) {
      const cause = attempt < ATTEMPTS && passing(error);
      if (!cause) throw error;
      (options.out || console.log)(`update attempt ${attempt} of ${ATTEMPTS} failed: ${cause.message}; trying again`);
      sleep(RETRY_MS);
    }
  }
}

/** One update at a time per clone: the lock sits in <git common dir>/trickster/, where no branch can commit it */
function update(root, options = {}) {
  const trust = trustDir(root);
  if (!trust) refuse(`not in a git checkout: ${root}`);
  const file = path.join(trust, "update");
  const run = () => (options.rollback ? rollbackNow(root, options) : updateRetrying(root, options));
  const holder = (error) => error.message.startsWith(file) && /is locked by pid (\S+)/.exec(error.message)?.[1];
  try { return withLock(file, run, { timeoutMs: 0 }); } catch (error) {
    // `update --latest` and the merge hold the lock around the new plugin's update, their child
    if (holder(error) === String(process.ppid) && process.env[HELD] === holder(error)) return run();
    if (!holder(error)) throw error;
  }
  try { return withLock(file, run, { timeoutMs: WAIT_MS }); } catch (error) {
    if (holder(error)) refuse(`another trickster update is running in this clone (pid ${holder(error)}): let it finish, then run update again (if that process is not trickster, delete ${file}.lock). Nothing changed.`);
    throw error;
  }
}

/** #978: true while the old git key is still `true` and the switch that replaced it is not on (never throws) */
function oldAutoMerge(cwd) {
  try { return String(require("../lib/workflow-mode").gitConfig(cwd, "trickster.autoMerge")).trim().toLowerCase() === "true" && require("../lib/switches").get(cwd, "autoMerge").value !== "on"; } catch { return false; }
}

/** `trickster update [--source <repository>] [--to <version>] [--auto] [--rollback]` */
function main(args, { cwd = process.cwd(), out = console.log, err = (line) => process.stderr.write(`${line}\n`) } = {}) {
  const at = args.indexOf("--source"), toAt = args.indexOf("--to");
  let output = "";
  try {
    if (toAt >= 0 && !args[toAt + 1]) throw new UpdateError("--to needs a version");
    if (at >= 0 && !args[at + 1]) throw new UpdateError("--source needs a repository (a URL or a folder)");
    const code = update(cwd, { source: at >= 0 ? args[at + 1] : undefined, workflow: args.includes("--workflow"), to: toAt >= 0 ? args[toAt + 1] : undefined, auto: args.includes("--auto"), rollback: args.includes("--rollback"), out: (line) => { output += `${line}\n`; out(line); } });
    if (oldAutoMerge(cwd)) out("the git key trickster.autoMerge is no longer read: run `trickster switch autoMerge on`"); // #978: no migration, the owner's switch
    return code;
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
