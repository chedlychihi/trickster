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
// user-scope record, no projectPath, counts as on the target and is never uninstalled); then `git checkout --
// .claude/settings.json` drops the CLI's edits and (1) runs again.
// Tests: test/install/setup-install-part2.test.js.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { gitPaths, OWNER } = require("../../hooks/pinned");
const { readJson } = require("../lib/artifacts");
const { prepareSettings } = require("./plugin-settings");
const { CONFIG_FILE } = require("../lib/config");
const { FOLDERS, defaultSource, tagCommit, fetchTag, differences } = require("./source");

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

const defaultClaude = () => (process.env.TRICKSTER_CLAUDE ? [process.execPath, process.env.TRICKSTER_CLAUDE] : ["claude"]);

function updateFromChat(cwd, { version, claude = defaultClaude(), home = os.homedir(), runUpdate, out = console.log, auto = false, failed = () => {} }) {
  const where = gitPaths(cwd);
  if (!where) { out(`trickster update: not in a git checkout: ${cwd}`); return 1; }
  const main = where.main;
  const [command, ...prefix] = claude;
  const cli = (args, from = main) => { const done = run(command, [...prefix, ...args], from); out(`${done.ok ? "ok  " : "FAIL"} claude ${args.join(" ")}${done.ok ? "" : `: ${done.text}`}`); return done; };
  const channel = readJson(path.join(main, CONFIG_FILE), {})?.channel;
  const dev = channel === "dev", scope = dev ? "local" : "project";
  if (!auto) { prepareSettings(main, version, channel)(); out(`.claude/settings.json: the marketplace follows the branch ${dev ? "main" : "stable"}`); } // --auto writes no committed file
  const mine = new Set(worktrees(main).map(real));
  const readRecords = () => readJson(path.join(home, ".claude", "plugins", "installed_plugins.json"), {})?.plugins?.[PLUGIN] || [];
  for (const record of readRecords().filter((one) => mine.has(real(String(one.projectPath))))) {
    cli(["plugin", "uninstall", PLUGIN, "--scope", record.scope], record.projectPath);
    run("git", ["checkout", "--", ".claude/settings.json"], record.projectPath); // the uninstall leaves the tracked settings changed
  }
  // a failed update line is not the end: the version check below decides whether the re-register fallback runs
  if (cli(["plugin", "marketplace", "update", "trickster"]).ok) cli(["plugin", "update", PLUGIN]);
  const shown = run(command, [...prefix, "plugin", "list"], main).stdout || "";
  // trickster's own entry only: its lines up to the blank line before the next plugin
  const entry = (shown.split(PLUGIN)[1] ?? "").split(/\r?\n[ \t]*\r?\n/)[0];
  if (!new RegExp(`Version:\\s*${version.replace(/[.+]/g, "\\$&")}(?!\\S)`).test(entry)) {
    out(`The plugin is not on ${version} yet: registering the marketplace${dev ? "" : " at the stable branch"} again.`);
    if (!register(main, { cli, dev, scope, out })) return 1;
  }
  // main-checkout records read again (never the list from the start): an older one goes, never the last one on the target
  const mainRecords = () => readRecords().filter((one) => real(String(one.projectPath)) === real(main));
  const onTarget = () => [...mainRecords(), ...readRecords().filter((one) => !one.projectPath)].some((one) => one.version === version);
  let removed = false;
  if (onTarget()) {
    for (const record of mainRecords().filter((one) => one.version !== version)) { cli(["plugin", "uninstall", PLUGIN, "--scope", record.scope]); removed = true; }
  }
  if (dev || removed) { // no CLI edit stays; an untracked settings file has nothing to restore (prepareSettings rewrites it)
    const settings = ".claude/settings.json", tracked = run("git", ["ls-files", "--error-unmatch", "--", settings], main).ok;
    const reset = tracked ? run("git", ["checkout", "--", settings], main) : { ok: true };
    if (!reset.ok) { out(`trickster update: could not drop the claude CLI's edits to .claude/settings.json (git checkout: ${reset.text}); fix that, then run /trickster:update again`); return 1; }
    if (!auto) prepareSettings(main, version, channel)();
  }
  const left = mainRecords(), off = left.filter((one) => one.version !== version);
  for (const one of off) out(`FAIL install record ${one.scope} is on ${one.version}, not ${version}`);
  if (!off.length && !onTarget()) out(`FAIL no install record is on ${version}`);
  if (off.length || !onTarget()) return 1;
  return (runUpdate || ((from) => defaultUpdate(from, { version, home, out, auto, failed })))(main);
}

/** Remove, add, install. A claude that refuses --sparse gets the full package; when the add or the install fails,
 * both settings files' text read before the remove comes back and the two commands are printed. */
function register(main, { cli, dev, scope, out }) {
  const before = ["settings.json", "settings.local.json"].map((name) => path.join(main, ".claude", name))
    .filter((file) => fs.existsSync(file)).map((file) => [file, fs.readFileSync(file)]);
  cli(["plugin", "marketplace", "remove", "trickster", "--scope", scope]); // never without --scope: that removes it from every scope
  const add = ["plugin", "marketplace", "add", `${OWNER}/trickster${dev ? "" : "#stable"}`, "--scope", scope];
  const install = ["plugin", "install", PLUGIN, "--scope", scope];
  if ((cli([...add, "--sparse", ...FOLDERS]).ok || cli(add).ok) && cli(install).ok) return true;
  for (const [file, text] of before) fs.writeFileSync(file, text);
  out(`trickster update: the plugin is not registered; run these two in ${main}:`);
  out(`claude plugin marketplace add ${OWNER}/trickster#${dev ? "main" : "stable"} --scope ${scope} --sparse ${FOLDERS.join(" ")}`);
  out(`claude ${install.join(" ")}`);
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
  const bin = path.join(home, ".claude", "plugins", "cache", "trickster", "trickster", version, "bin", "trickster.js");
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

/** `trickster update --from-chat <version>` */
function main(args, { cwd = process.cwd(), out = console.log } = {}) {
  const version = args.find((arg) => /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(arg));
  if (!version) { out("trickster update --from-chat <version> (the version number, e.g. 0.1.4)"); return 1; }
  try { return updateFromChat(cwd, { version, out }); } catch (error) { out(`trickster update: ${error.message}`); return 1; }
}

module.exports = { updateFromChat, main };
