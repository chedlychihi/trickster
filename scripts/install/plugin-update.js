// `trickster update --from-chat <version>` (spec setup-install, Flow 3, "Update from chat"): what /trickster:update runs.
// Always in the MAIN checkout (from a worktree it moves there; never installs for a worktree's path): (1) the marketplace
// ref in .claude/settings.json is the branch `stable` (dev: `main`), never a version; (2) every install record of a worktree of this repository is
// uninstalled from that worktree and its tracked settings restored (`claude plugin update --scope project` updates the
// first project record, whatever folder it runs in), then `claude plugin marketplace update trickster` and `claude
// plugin update trickster@trickster` (a worktree's record of any scope goes at its own scope); (3) only when `claude plugin list` still shows another version: marketplace remove
// (always with --scope), add with --sparse (refused: without), install; (4) `trickster update` of the new plugin. A re-run starts at (1) and
// changes nothing already done. The tests use a fake `claude` (TRICKSTER_CLAUDE names a node script run in its place):
// the real run is the gate. Channel dev: no ref in (1); the fallback's remove, add (no #ref) and
// install use --scope local; after them each main record off the target is uninstalled at its own scope (never the last
// one on the target) and a final read of installed_plugins.json prints FAIL lines and returns 1 before runUpdate (a
// user-scope record, no projectPath, counts as on the target and is never uninstalled).
// #1193 (docs/specs/never-stuck.md, part B): before (1), pull-first's checks and the tags (a higher major stops); after the
// claude calls the settings file gets back its bytes; a newer version of the same major that landed is taken and named.
// Tests: test/install/setup-install-part2.test.js.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { isDeepStrictEqual } = require("node:util");
const { trustDir } = require("../lib/main-checkout");
const { gitPaths, ownVersion, OWNER } = require("../../hooks/pinned");
const { readJson } = require("../lib/artifacts");
const { onlyTrickster, prepareSettings, SETTINGS } = require("./plugin-settings");
const { CONFIG_FILE } = require("../lib/config");
const { FOLDERS, defaultSource, checkSource, listTags, tagCommit, fetchTag, differences } = require("./source");
const { compareVersions, higherMajor, majorOf, isRelease } = require("../lib/dev-version");
const { checkFirst } = require("./pull-first");
const { claudeHome } = require("../lib/claude-home");
const { reloadNeeded } = require("../lib/reload-needed");

const PLUGIN = "trickster@trickster";
const real = (dir) => { try { return fs.realpathSync.native(dir).toLowerCase(); } catch { return path.resolve(dir).toLowerCase(); } };
const run = (command, args, cwd) => {
  const ran = spawnSync(command, args, { cwd, encoding: "utf8", windowsHide: true, timeout: 300000 });
  return { ok: !ran.error && ran.status === 0, stdout: ran.stdout || "", text: (ran.stderr || ran.error?.message || ran.stdout || `exit ${ran.status}`).trim().split(/\r?\n/).pop() };
};

/** The other worktrees of the repository whose main checkout is `main` */
function worktrees(main) {
  const listed = run("git", ["worktree", "list", "--porcelain"], main);
  return listed.stdout.split(/\r?\n/).filter((line) => line.startsWith("worktree ")).map((line) => line.slice(9)).filter((dir) => real(dir) !== real(main));
}

const UNTOUCHED = "The plugin was not touched";
const newMajor = (version) => `trickster ${version} is out and is a new major: the plugin would move to it. On your yes: /trickster:update --from-chat ${version}`;
const newer = (found, than) => { try { return compareVersions(found, than) > 0; } catch { return false; } };
const bytesOf = (file) => (fs.existsSync(file) ? fs.readFileSync(file) : null);
const permissionsOf = (bytes) => { try { return JSON.parse(String(bytes).trimStart()).permissions ?? null; } catch { return String(bytes); } };

/** The bytes `file` had go back. The claude calls' own writes cannot be told from an edit the user saved meanwhile, so
 * other permissions, or any difference not trickster's own, are saved with the update's backups first and named (never
 * printed); a failed save overwrites nothing */
function putBack(main, file, bytes, out) {
  const now = bytesOf(file);
  if (!bytes || now?.equals(bytes)) return;
  if (now && (!onlyTrickster(String(bytes), String(now)) || !isDeepStrictEqual(permissionsOf(now), permissionsOf(bytes)))) {
    const dir = path.join(trustDir(main), "update-reset");
    fs.mkdirSync(dir, { recursive: true });
    const saved = path.join(dir, `${new Date().toISOString().replace(/[:.]/g, "-")}-${process.hrtime.bigint()}.json`);
    fs.writeFileSync(saved, now, { flag: "wx" });
    out(`The settings in ${file} changed during the update and were put back; the changed file is saved in ${saved}: copy what you want to keep.`);
  }
  fs.writeFileSync(file, bytes);
}

/** #1193 value 5: why the update must not start, asked before the first write or claude call; null to go on */
function stopReason({ main, config, channel, version, tags }) {
  const current = ownVersion(config, path.join(main, config?.state?.dir ?? ".trickster"));
  if (newer(current, version)) return `trickster update: ${version} is older than ${current}, this clone's version, and an update never moves back; on purpose: trickster update --rollback. ${UNTOUCHED}`;
  try { checkFirst({ top: main, main }, config); } catch (error) { return `trickster update: ${error.message}. ${UNTOUCHED}`; }
  let listed = tags;
  try { listed ??= listTags(checkSource(process.env.TRICKSTER_SOURCE || defaultSource())); } catch (error) {
    return `trickster update: trickster's repository cannot be read (${String(error.message).trim().split("\n")[0].trim()}). ${UNTOUCHED}`;
  }
  const higher = higherMajor(channel, version, listed);
  return higher ? `${newMajor(higher)}. ${UNTOUCHED}` : null;
}

const defaultClaude = () => (process.env.TRICKSTER_CLAUDE ? [process.execPath, process.env.TRICKSTER_CLAUDE] : ["claude"]);

function updateFromChat(cwd, { version, claude = defaultClaude(), home = os.homedir(), runUpdate, out = console.log, auto = false, failed = () => {}, tags, landed = () => {} }) {
  const where = gitPaths(cwd);
  if (!where) { out(`trickster update: not in a git checkout: ${cwd}`); return 1; }
  const main = where.main;
  const [command, ...prefix] = claude;
  const cli = (args, from = main, bad = "FAIL") => { const done = run(command, [...prefix, ...args], from); out(`${done.ok ? "ok  " : bad} claude ${args.join(" ")}${done.ok ? "" : `: ${done.text}`}`); return done; };
  const config = readJson(path.join(main, CONFIG_FILE), {});
  const channel = config?.channel;
  const dev = channel === "dev", scope = dev ? "local" : "project";
  const stop = stopReason({ main, config, channel: dev ? "dev" : "stable", version, tags });
  if (stop) { out(stop); return 1; }
  if (!auto) { prepareSettings(main, version, channel)(); out(`.claude/settings.json: the marketplace follows the branch ${dev ? "main" : "stable"}`); } // --auto writes no committed file
  const mine = new Set(worktrees(main).map(real));
  const readRecords = () => readJson(path.join(claudeHome({ home }), "plugins", "installed_plugins.json"), {})?.plugins?.[PLUGIN] || [];
  // value 6: after the claude calls the settings file gets back the bytes it had, the user's own lines with them
  const settings = path.join(main, SETTINGS), kept = bytesOf(settings);
  const mainRecords = () => readRecords().filter((one) => real(String(one.projectPath)) === real(main));
  const onTarget = () => [...mainRecords(), ...readRecords().filter((one) => !one.projectPath)].some((one) => one.version === version);
  const shownVersion = () => {
    const shown = run(command, [...prefix, "plugin", "list"], main).stdout || "";
    // trickster's own entry only: its lines up to the blank line before the next plugin
    return /Version:\s*(\S+)/.exec((shown.split(PLUGIN)[1] ?? "").split(/\r?\n[ \t]*\r?\n/)[0])?.[1];
  };
  const move = () => {
    for (const record of readRecords().filter((one) => mine.has(real(String(one.projectPath))))) {
      const theirs = path.join(String(record.projectPath), SETTINGS), before = bytesOf(theirs);
      cli(["plugin", "uninstall", PLUGIN, "--scope", record.scope], record.projectPath);
      putBack(main, theirs, before, out); // the uninstall leaves the tracked settings changed
    }
    // a failed update line is not the end: the version check below decides whether the re-register fallback runs
    if (cli(["plugin", "marketplace", "update", "trickster"]).ok) cli(["plugin", "update", PLUGIN]);
    let found = shownVersion();
    // value 7: a version counts as landed by number, channel (stable: releases only) and direction
    const landedOn = (one) => newer(one, version) && (dev || isRelease(one));
    if (found !== version && !landedOn(found)) {
      out(`The plugin is not on ${version} yet: registering the marketplace${dev ? "" : " at the stable branch"} again.`);
      if (!register(main, { cli, dev, scope, out })) return false;
      found = shownVersion();
    }
    // value 7: the plugin follows a branch, so it lands on the newest version there
    if (landedOn(found)) {
      if (majorOf(found) > majorOf(version)) {
        const state = path.join(main, config?.state?.dir ?? ".trickster");
        out(`${newMajor(found)}. The plugin is on it already, this project stays on ${ownVersion(config, state)}`);
        return false;
      }
      out(isRelease(found) && !isRelease(version) ? `trickster ${found} is a release and newer than ${version}: taking it; the next dev version follows as usual`
        : `trickster ${found} came out during the update: taking it instead of ${version}`);
      version = found;
    }
    // main-checkout records read again (never the list from the start): an older one goes, never the last one on the target
    if (onTarget()) for (const record of mainRecords().filter((one) => one.version !== version)) cli(["plugin", "uninstall", PLUGIN, "--scope", record.scope]);
    return true;
  };
  try { if (!move()) return 1; } finally { putBack(main, settings, kept, out); }
  const left = mainRecords(), off = left.filter((one) => one.version !== version);
  for (const one of off) out(`FAIL install record ${one.scope} is on ${one.version}, not ${version}`);
  if (!off.length && !onTarget()) out(`FAIL no install record is on ${version}`);
  if (off.length || !onTarget()) return 1;
  landed(version);
  return (runUpdate || ((from) => defaultUpdate(from, { version, home, out, auto, failed })))(main);
}

/** Remove, add, install; the two commands are printed before anything is removed. A claude that refuses --sparse gets the
 * full package; when the add or the install fails both are tried once more, then both settings files' text read before the
 * remove comes back. */
function register(main, { cli, dev, scope, out }) {
  const before = ["settings.json", "settings.local.json"].map((name) => path.join(main, ".claude", name))
    .filter((file) => fs.existsSync(file)).map((file) => [file, fs.readFileSync(file)]);
  const add = ["plugin", "marketplace", "add", `${OWNER}/trickster${dev ? "" : "#stable"}`, "--scope", scope];
  const install = ["plugin", "install", PLUGIN, "--scope", scope];
  out(`If this stops halfway, run these two in ${main}:`);
  out(`claude plugin marketplace add ${OWNER}/trickster#${dev ? "main" : "stable"} --scope ${scope} --sparse ${FOLDERS.join(" ")}`);
  out(`claude ${install.join(" ")}`);
  // a scope that never declared the marketplace has nothing to remove: no failure
  const declared = readJson(path.join(main, ".claude", dev ? "settings.local.json" : "settings.json"), {}, { warn: () => {} })?.extraKnownMarketplaces?.trickster;
  cli(["plugin", "marketplace", "remove", "trickster", "--scope", scope], main, declared ? "FAIL" : "skip"); // never without --scope: that removes it from every scope
  let added = false;
  const attempt = () => {
    added = cli([...add, "--sparse", ...FOLDERS]).ok || cli(add).ok || added;
    return added && cli(install).ok;
  };
  if (attempt() || attempt()) return true;
  for (const [file, text] of before) putBack(main, file, text, out);
  out("trickster update: the plugin is not installed now: run the two commands above");
  return false;
}

/** The files of the plugin cache copy `dir` that differ from tag v<version>; ["?", why] when the tag cannot be read (fails closed) */
function cacheDiffers(dir, version) {
  const source = process.env.TRICKSTER_SOURCE || defaultSource(); // the env is a test seam, as TRICKSTER_CLAUDE
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "trickster-cache-"));
  try { fetchTag(source, version, tagCommit(source, version), tmp); return differences(dir, tmp); } catch (error) { return ["?", error.message]; } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}

/** `trickster update` of the new plugin, from its own folder in Claude Code's plugin cache; `failed(reason)` gets its failure line */
function defaultUpdate(cwd, { version, home, out, auto, failed }) {
  const bin = path.join(claudeHome({ home }), "plugins", "cache", "trickster", "trickster", version, "bin", "trickster.js");
  if (!fs.existsSync(bin)) { out(`trickster update: the plugin v${version} is not in ${path.dirname(path.dirname(bin))}: reload plugins, then run /trickster:update again`); return 1; }
  const differ = cacheDiffers(path.dirname(path.dirname(bin)), version);
  if (differ.length) { out(`trickster update: the plugin cache copy of v${version} ${differ[0] === "?" ? `cannot be checked against tag v${version} (${differ[1]})` : `differs from tag v${version} (${differ.slice(0, 5).join(", ")}${differ.length > 5 ? ", …" : ""})`}: reload plugins, then run /trickster:update again. Nothing changed.`); return 1; }
  // HELD: this process may hold the update lock for it (latest.js); update.js lets only its own child through
  const ran = spawnSync(process.execPath, [bin, "update", "--to", version, ...(auto ? ["--auto"] : [])], { cwd, stdio: ["inherit", "inherit", "pipe"], encoding: "utf8", maxBuffer: 1 << 24, windowsHide: true, env: { ...process.env, TRICKSTER_UPDATE_HELD: String(process.pid) } });
  process.stderr.write(ran.stderr || "");
  if (ran.status !== 0) {
    const lines = (ran.stderr || "").trim().split(/\r?\n/); // the `cause:` line may follow the reason
    failed(ran.error?.message || lines.findLast((line) => line.startsWith("trickster update: ")) || lines.at(-1) || `exit ${ran.status ?? ran.signal}`);
  }
  return ran.status ?? 1;
}

/** The plugin version this session loaded: Claude Code puts its bin folder on PATH. Not this code's own version: the PATH shim runs the pinned copy */
const loadedVersion = () => /[\\/]plugins[\\/]cache[\\/]trickster[\\/]trickster[\\/]([^\\/]+)[\\/]bin/.exec(process.env.PATH ?? "")?.[1];

/** `trickster update --from-chat <version>` */
function main(args, { cwd = process.cwd(), out = console.log } = {}) {
  const version = args.find((arg) => /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(arg));
  if (!version) { out("trickster update --from-chat <version> (the version number, e.g. 0.1.4)"); return 1; }
  let on = version;
  try {
    const code = updateFromChat(cwd, { version, out, landed: (found) => { on = found; } });
    if (code !== 0) return code;
    const top = gitPaths(cwd).main, state = path.join(top, readJson(path.join(top, CONFIG_FILE), {})?.state?.dir ?? ".trickster");
    const { needed, area } = reloadNeeded(state, loadedVersion(), on); // unknown: reload (#1466)
    out(`Updated to ${on}: ${needed ? `type /reload-plugins (${area} changed)` : "no reload needed for this update"}`);
    return 0;
  } catch (error) { out(`trickster update: ${error.message}`); return 1; }
}

module.exports = { updateFromChat, main };
