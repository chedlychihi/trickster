// `trickster setup --rtk | --remove-rtk` (#908, docs/specs/only-rtk.md values 3 to 6 and 8, Build rules a to j): installs the one fixed rtk
// after its checksum matches, switches its hook on only when `rtk` runs by its bare name, and leaves the PC as it was on any failure.
// `--remove-rtk` takes back only what ~/.trickster/rtk.json names. The interface (options, record) is the comment block of
// test/helpers/rtk-setup.js. The download and unpacking: rtk-fetch.js; the hook entry, config and record: rtk-hook.js.
// The hook entry runs the safety step (rtk-step.js, copied to ~/.trickster/bin, value 6), which starts rtk. Every program here starts through `opts.start`.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync, spawnSync } = require("node:child_process");
const { withLock } = require("../lib/artifacts");
const shim = require("./shim");
const H = require("./rtk-hook");
const F = require("./rtk-fetch");

// The one table of fixed outside programs (value 3, rule h): a constant, no variable, setting or project file changes it. SHA-256 are GitHub's
// digests of the release files of v1.2.1 in rtk-ai/rtk (`gh api repos/rtk-ai/rtk/releases/tags/v1.2.1`); Linux takes the musl files.
const TABLE = {
  version: "1.2.1",
  edition: "rtk-oss",
  systems: {
    "win32-x64": { file: "rtk-oss-x86_64-pc-windows-msvc.zip", sha256: "43124168ec0733b50f7e9e1f1b994ced9b0693b9e92281428f64990c308bf1c8" },
    "darwin-x64": { file: "rtk-oss-x86_64-apple-darwin.tar.gz", sha256: "5e39ee8c4613c798f8d62868d4851bacca5aefcc134301052841e458ed71c797" },
    "darwin-arm64": { file: "rtk-oss-aarch64-apple-darwin.tar.gz", sha256: "5a37e5e8e016b559597024900e7b21cff7a0015aa189ac6ac80d461cbb4be65b" },
    "linux-x64": { file: "rtk-oss-x86_64-unknown-linux-musl.tar.gz", sha256: "44aa460c4827d206d11405c652832c9f7082edccfbc3a9f15a69a851e8a9e8b4" },
    "linux-arm64": { file: "rtk-oss-aarch64-unknown-linux-musl.tar.gz", sha256: "b01860ae2d3f44e0f7fc4431a95dd66b29b4bd87ec7f5e60aff13681b05db5dd" },
  },
};

function context(opts) {
  const env = opts.env || process.env, platform = opts.platform || process.platform, home = opts.home || os.homedir();
  const win = platform === "win32", dir = path.join(home, ".trickster", "bin"), cwd = opts.cwd || process.cwd();
  const root = env.SystemRoot || process.env.SystemRoot || "C:\\Windows";
  const claude = path.join(env.CLAUDE_CONFIG_DIR || path.join(home, ".claude"), "settings.json");
  return { start: opts.start || spawnSync, registry: opts.registry, broadcast: opts.broadcast, address: opts.address, ...{ env, platform, home, win, dir, cwd, claude },
    arch: opts.arch || process.arch, table: opts.table || TABLE, out: opts.out || console.log, program: path.join(dir, win ? "rtk.exe" : "rtk"),
    tar: opts.tar || (win ? path.join(root, "System32", "tar.exe") : "/usr/bin/tar"), deadline: Date.now() + (opts.timeoutMs || 120000),
    lock: path.join(home, ".trickster", "rtk"), settingsFiles: [...new Set([claude, path.join(home, ".claude", "settings.json"), path.join(cwd, ".claude", "settings.json"), path.join(cwd, ".claude", "settings.local.json")])] };
}
const real = (file) => { try { return fs.realpathSync.native(file).toLowerCase(); } catch { return path.resolve(file).toLowerCase(); } };
const tidy = (dir) => { if (fs.existsSync(dir) && !fs.readdirSync(dir).length) fs.rmdirSync(dir); }; // a folder we emptied, never one with other files
const lineOf = (error) => String(error.message).replace(/\s*\n\s*/g, " ");

/** `rtk` as a new shell finds it (rule b): Windows reads the registry's user, then machine Path again, never this process's PATH; elsewhere env.PATH */
function lookup(o) {
  let dirs;
  if (o.win) {
    const known = Object.fromEntries(Object.entries(o.env).map(([key, value]) => [key.toLowerCase(), value]));
    const reg = o.registry || shim.userPath;
    dirs = [reg.get(), reg.getMachine?.()].flatMap((one) => (one?.value ? one.value.replace(/%([^%]+)%/g, (all, key) => known[key.toLowerCase()] ?? all).split(";") : []));
  } else dirs = String(o.env.PATH || "").split(path.delimiter);
  const found = dirs.filter((one) => one && path.isAbsolute(one)).map((one) => path.join(one, o.win ? "rtk.exe" : "rtk")).find((file) => fs.existsSync(file));
  return found || null;
}
const versionOf = (o, file) => F.versionOf(F.run(file, ["--version"], o)) || "unknown";

/** The writes, under the one lock (rule g): the record first, the program, the PATH, the hook last. Returns the exit code */
function commit(o, { staged, program, ours, version }) {
  let rec = H.readRecord(o.home);
  const save = (patch) => { rec = { ...rec, ...patch }; H.saveRecord(o.home, rec); };
  const first = (own) => { if (!rec) { rec = { version, edition: own ? o.table.edition : null, program: own ? o.program : null, step: null, pathAdded: false, hooks: [], config: null }; H.saveRecord(o.home, rec); } };
  if (staged && fs.existsSync(o.program)) { // another run finished first
    ({ program, ours, version } = { program: o.program, ours: true, version: rec?.version || version });
    o.out(`rtk ${version} is installed by trickster`);
  } else if (staged) {
    const fresh = !rec;
    first(true);
    fs.mkdirSync(o.dir, { recursive: true });
    fs.copyFileSync(staged.file, `${o.program}.${process.pid}.tmp`); // written under a temp name, then renamed
    fs.renameSync(`${o.program}.${process.pid}.tmp`, o.program);
    const ran = F.run(o.program, ["--version"], o); // the program in its place says its version; another one: everything is taken back
    if (F.versionOf(ran) !== o.table.version) {
      fs.rmSync(o.program, { force: true });
      if (fresh) fs.rmSync(H.recordFile(o.home), { force: true });
      throw new Error(`the downloaded program says "${String(ran.stdout || "").trim().slice(0, 60)}", not rtk ${o.table.version} (version): nothing was installed`);
    }
    ({ program, ours } = { program: o.program, ours: true });
    o.out(`Installed rtk ${version} at ${o.program}`);
  }
  if (ours) {
    first(true);
    if (o.win && shim.addToPath(o.dir, { home: o.home, registry: o.registry, broadcast: o.broadcast })) save({ pathAdded: true });
  }
  const seen = lookup(o);
  if (!seen || real(seen) !== real(program)) { // the hook runs `rtk git status`: without the bare name every command would fail
    o.out(seen ? `Another rtk (${seen}) comes first on your PATH, not ${program}: no hook was written`
      : o.win ? `${o.dir} is not on your user PATH yet: open a new terminal, then run trickster setup --rtk again; no hook was written`
        : `No hook yet: add this line to your shell profile (~/.bashrc, ~/.zshrc), open a new terminal, then run trickster setup --rtk again:\n  export PATH="$HOME/.trickster/bin:$PATH"`);
    return 0;
  }
  const check = F.run(program, ["hook", "check", H.SAMPLE[0]], o); // rule c: this exact file rewrites a sample before any entry
  if (check.status !== 0 || String(check.stdout).trim() !== H.SAMPLE[1]) { o.out(`rtk ${version} (${program}) does not rewrite "${H.SAMPLE[0]}" as expected (rtk hook check): no hook was written`); return 1; }
  first(ours);
  const config = H.ensureConfig(H.rtkConfigFile(o));
  if (config.config) save({ config: config.config });
  if (config.missing?.length) o.out(`Your rtk config is kept as it is. Commands that print a whole change are shortened by rtk unless left out: add ${config.missing.map((one) => `"${one}"`).join(", ")} to exclude_commands, or run rtk bypass <command>`);
  const step = path.join(o.dir, "rtk-step.js");
  if (rec.step !== step) save({ step }); // named before the copy is written, so a crash leaves it recorded
  const command = H.hookCommand(program, H.copyStep(o.dir));
  // rtk's own hook (value 5, rule k) is replaced by ours: the old command and timeout are recorded before the one settings write, so a crash leaves a working hook
  const own = H.findOwn(o.claude), there = H.hasCommand(o.claude, command), prev = rec.hooks.find((one) => one.file === o.claude)?.replaced;
  const replaced = prev ?? (own && !there ? own : undefined);
  if (!rec.hooks.some((one) => one.file === o.claude && one.command === command)) save({ hooks: [...rec.hooks.filter((one) => one.file !== o.claude), { file: o.claude, command, program, ...(replaced ? { replaced } : {}) }] });
  if (own && !there) {
    H.swapOwn(o.claude, command);
    o.out(`Replaced rtk's own hook in ${o.claude}: ask and deny rules now count before rtk shortens a command`);
  } else if (own) {
    H.dropOwn(o.claude); // `rtk init` added its entry again beside ours
    o.out(`Took rtk's own hook, added again by rtk init, out of ${o.claude}: ours does its work`);
  } else if (H.addEntry(o.claude, command)) o.out(`Added the rtk hook to ${o.claude}`);
  if (own || !there) o.out("Restart Claude Code: the hook starts with the next session.");
  return 0;
}

async function installRtk(opts = {}) {
  const o = context(opts);
  let staged = null;
  try {
    const row = o.table.systems[`${o.platform}-${o.arch}`];
    if (!row) throw new Error(`there is no tested rtk for ${o.platform}-${o.arch}: nothing was installed`);
    const url = F.urlOf(o.address, o.table, row);
    H.readSettings(o.claude); // an unreadable settings file is named before anything
    const rec = H.readRecord(o.home);
    const home = path.join(o.home, ".claude", "settings.json"), elsewhere = real(home) === real(o.claude) ? [] : [home]; // another Claude folder: named, never stops the run
    for (const one of H.foreignHooks(elsewhere, rec)) o.out(`${one.file} also has an rtk hook (${one.command}): left as it is`);
    const foreign = H.foreignHooks(o.settingsFiles.filter((one) => !elsewhere.includes(one)), rec, o.claude);
    if (foreign.length) { o.out(`${foreign[0].file} already has a hook for rtk: nothing was written (two rewriting hooks would fight)`); return 0; }
    let program = fs.existsSync(o.program) ? o.program : lookup(o), version, ours = program === o.program;
    if (program) {
      version = ours && rec?.version ? rec.version : versionOf(o, program);
      o.out(ours ? `rtk ${version} is installed by trickster` : `rtk ${version} is already on your PATH (${program}): kept${version === o.table.version ? "" : `, it is not the tested ${o.table.version}`}`);
    } else {
      staged = await F.stage({ url, row, table: o.table, tar: o.tar, env: o.env, deadline: o.deadline, start: o.start });
      version = staged.version;
    }
    return withLock(o.lock, () => commit(o, { staged, program, ours, version }), { timeoutMs: Math.max(1000, o.deadline - Date.now()) });
  } catch (error) { o.out(`trickster setup --rtk: ${lineOf(error)}`); return 1; }
  finally { if (staged) fs.rmSync(staged.dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); }
}

/** What --remove-rtk takes back; the program only at the path computed here, the hook before the program (rule e) */
function remove(o) {
  const rec = H.readRecord(o.home);
  if (!rec) { o.out("trickster setup --remove-rtk: ~/.trickster/rtk.json is not there: nothing of trickster's to remove"); return 0; }
  const own = rec.program !== null && rec.program !== undefined, left = [];
  const found = lookup(o), bare = Boolean(found) && !(own && real(found) === real(o.program)); // our own program goes with this run: it does not count
  let code = 0, keep = false, held = false; // held: a changed or unreadable entry may still run the safety step
  for (const hook of rec.hooks || []) {
    const program = hook.program || o.program, runsOurs = own && real(program) === real(o.program);
    try {
      const back = Boolean(hook.replaced) && bare; // rtk's own hook we replaced goes back only when `rtk` still runs by its bare name
      const done = H.takeEntry(hook.file, hook.command, program, back ? hook.replaced : undefined);
      o.out(done === "restored" ? `Put rtk's own hook back in ${hook.file}` : done === "removed" ? `Took the rtk hook out of ${hook.file}${hook.replaced ? "; rtk's own hook was not put back (rtk does not run by its bare name, or the recorded command is not rtk's)" : ""}` : done === "gone" ? `${hook.file}: the hook entry is already gone`
        : `${hook.file}: the hook entry was changed since: left as it is${runsOurs ? `; it still runs ${o.program}, which stays` : ""}`);
      if (done === "changed") { held = true; if (runsOurs) keep = true; left.push(hook); }
    } catch (error) { o.out(`${lineOf(error)}; its hook entry, if any, stays`); code = 1; held = true; if (own) keep = true; left.push(hook); }
  }
  const stepFile = path.join(o.dir, "rtk-step.js"); // only at the path computed here, never one read from the record
  if (rec.step && held) o.out(`${stepFile} stays: a hook entry still runs it`);
  else if (rec.step && fs.existsSync(stepFile)) { fs.rmSync(stepFile, { force: true }); o.out(`Removed ${stepFile}`); }
  if (own) {
    if (keep) o.out(`${o.program} stays: a hook entry still runs it`);
    else if (fs.existsSync(o.program)) { fs.rmSync(o.program, { force: true }); o.out(`Removed ${o.program}`); } else o.out(`${o.program} is already gone`);
  }
  if (rec.config) {
    const file = H.rtkConfigFile(o);
    if (!fs.existsSync(file)) o.out(`${file} is already gone`);
    else if (H.fileSha(file) === rec.config.sha256) { fs.rmSync(file, { force: true }); tidy(path.dirname(file)); o.out(`Removed ${file}`); } else o.out(`${file} was changed since: left as it is`);
  }
  const shimLeft = fs.existsSync(path.join(o.dir, o.win ? "trickster.cmd" : "trickster"));
  if (o.win && rec.pathAdded && !keep) o.out(shimLeft ? `${o.dir} stays on your PATH: the trickster shim uses it` : shim.removeFromPath(o.dir, { home: o.home, registry: o.registry, broadcast: o.broadcast }) ? `Took ${o.dir} off your user PATH` : "");
  tidy(o.dir);
  if (keep || left.length) H.saveRecord(o.home, { ...rec, hooks: left, config: null, pathAdded: keep ? rec.pathAdded : false }); else fs.rmSync(H.recordFile(o.home), { force: true });
  return code;
}

function removeRtk(opts = {}) {
  const o = context(opts);
  try { return withLock(o.lock, () => remove(o), { timeoutMs: Math.max(1000, o.deadline - Date.now()) }); } catch (error) { o.out(`trickster setup --remove-rtk: ${lineOf(error)}`); return 1; }
}

/** In Claude Code an agent's call in the last 30 s (the call log) is not the owner's yes; same as `trickster profile` */
function recentAgent(cwd) {
  if (!process.env.CLAUDECODE) return null;
  try {
    const root = execFileSync("git", ["rev-parse", "--show-toplevel"], { cwd, encoding: "utf8", windowsHide: true, stdio: ["ignore", "pipe", "ignore"] }).trim();
    return require("../story/call-log").callerAgent(require("../lib/main-checkout").stateDir(root, { config: require("../lib/config-base").loadBaseConfig(root) }));
  } catch { return null; }
}

/** `trickster setup --rtk | --remove-rtk`: the owner's own command; an agent is refused here too (rule i) */
async function main(args, opts = {}) {
  const env = opts.env || process.env, out = opts.out || console.log;
  const agent = env.TRICKSTER_AGENT || recentAgent(opts.cwd || process.cwd());
  if (agent) { out(`trickster setup ${args[0]}: only the owner runs this, never an agent (${agent}): ask the owner`); return 1; }
  return args[0] === "--remove-rtk" ? removeRtk(opts) : installRtk(opts);
}

module.exports = { TABLE, installRtk, removeRtk, main, rtkConfigFile: H.rtkConfigFile };
