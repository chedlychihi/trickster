// An update that fails halfway never blocks the clone (docs/features/install-and-update.md, Test plan 1, 2 and 5; story #429).
// 1: backUp/restore skip top-level `*.lock` entries and an entry that vanishes while copying (ENOENT), never other errors.
//    No new seam: the vanishing file is injected by patching fs.lstatSync (copyTree reads it through `fs`), always put back.
// 2: the update retries ENOENT/EBUSY/EPERM/EACCES/"is locked by pid" up to 3 attempts, 1 s apart; a refusal is never retried.
//    A child process runs `trickster update` with fs.renameSync patched (updateNow's own default `rename`), as update-settings.
// 5: `trickster merge` names the update's failure reason on the "Update of this clone ... failed" line.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { project, minimalConfig, DEV_CHANNEL, ROOT, PIN, templateSet } = require("../helpers/project");
const { sourceRepo } = require("../helpers/source");
const { devMerge, VERSION } = require("../helpers/dev-pin");
const { backUp, restore } = require("../../scripts/install/backup");

const temp = (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster lock é "));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });
  return dir;
};
const put = (file, text) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text); };

// ---------- 1. backUp and restore

function stateFolder(t) {
  const dir = temp(t), state = path.join(dir, "state é"), config = path.join(dir, "trickster.config.json");
  put(path.join(state, "kept.json"), "kept");
  put(path.join(state, "stories.json.lock"), "{\"pid\":1}");
  put(config, "{}");
  return { state, config };
}
/** fs.lstatSync fails with `code` on every path ending in `suffix` while `fn` runs */
function failing(suffix, code, fn) {
  const real = fs.lstatSync;
  fs.lstatSync = (file, ...rest) => {
    if (String(file).endsWith(suffix)) throw Object.assign(new Error(`${code}: lstat '${file}'`), { code });
    return real(file, ...rest);
  };
  try { return fn(); } finally { fs.lstatSync = real; }
}

test("backUp leaves a state folder's lock file out of the backup", { timeout: 60000 }, (t) => {
  const { state, config } = stateFolder(t);
  const backup = backUp(state, config, { from: "1.0.0", to: "1.0.1" });
  assert.deepEqual(fs.readdirSync(path.join(backup.dir, "state")), ["kept.json"]);
});

test("restore leaves a live lock file in place and puts none back from the backup", { timeout: 60000 }, (t) => {
  const { state, config } = stateFolder(t);
  const backup = backUp(state, config, { from: "1.0.0", to: "1.0.1" });
  put(path.join(backup.dir, "state", "old.lock"), "from an older backup");
  put(path.join(state, "stories.json.lock"), "live");
  restore(state, backup);
  assert.equal(fs.readFileSync(path.join(state, "stories.json.lock"), "utf8"), "live");
  assert.equal(fs.existsSync(path.join(state, "old.lock")), false);
  assert.equal(fs.readFileSync(path.join(state, "kept.json"), "utf8"), "kept");
});

test("backUp skips an entry that vanishes while it copies, also one inside a folder", { timeout: 60000 }, (t) => {
  const { state, config } = stateFolder(t);
  put(path.join(state, "gone.txt"), "x");
  put(path.join(state, "dir", "inner.txt"), "y");
  put(path.join(state, "dir", "stays.txt"), "z");
  const backup = failing("gone.txt", "ENOENT", () => failing("inner.txt", "ENOENT", () => backUp(state, config, { from: "1.0.0", to: "1.0.1" })));
  const saved = path.join(backup.dir, "state");
  assert.equal(fs.existsSync(path.join(saved, "gone.txt")), false);
  assert.equal(fs.existsSync(path.join(saved, "dir", "inner.txt")), false);
  assert.equal(fs.readFileSync(path.join(saved, "dir", "stays.txt"), "utf8"), "z");
});

test("backUp still stops on any other error (EACCES)", { timeout: 60000 }, (t) => {
  const { state, config } = stateFolder(t);
  put(path.join(state, "secret.txt"), "x");
  assert.throws(() => failing("secret.txt", "EACCES", () => backUp(state, config, { from: "1.0.0", to: "1.0.1" })), /EACCES/);
});

// ---------- 2. the retry

const CHILD = `
  const fs = require("node:fs"), path = require("node:path");
  const [top, source, root, mode, counter] = process.argv.slice(1);
  const rename = fs.renameSync;
  fs.renameSync = (from, to) => {
    if (/^v[^\\\\/]*$/.test(path.basename(to)) && path.basename(path.dirname(to)) === "pkg" && !to.endsWith(".json")) { // the new copy landing, not its record
      const seen = fs.existsSync(counter) ? Number(fs.readFileSync(counter, "utf8")) : 0;
      fs.writeFileSync(counter, String(seen + 1));
      if (mode === "always" || seen < 1) throw Object.assign(new Error("ENOENT: injected, rename '" + from + "'"), { code: "ENOENT" });
    }
    return rename(from, to);
  };
  process.exitCode = require(path.join(root, "scripts/install/update")).main(["--source", source], { cwd: top, out: console.log });
`;
function updating(t, mode, { moved = false } = {}) {
  const p = project(t, { config: minimalConfig({ ...DEV_CHANNEL, trickster: "0.0.0", branches: { base: "main" } }) });
  p.state = path.join(p.main, ".trickster");
  p.config = path.join(p.wt, "trickster.config.json");
  p.configBytes = fs.readFileSync(p.config);
  put(path.join(p.state, "kept.txt"), "before");
  if (moved) put(path.join(p.state, "pkg", `v${PIN}.json`), JSON.stringify({ version: PIN, commit: "f".repeat(40) }));
  const counter = path.join(p.dir, "renames.txt");
  const ran = spawnSync(process.execPath, ["-e", CHILD, p.wt, sourceRepo(t).dir, ROOT, mode, counter], { encoding: "utf8", windowsHide: true, timeout: 120000 });
  return { p, ran, text: ran.stdout + ran.stderr, tries: fs.existsSync(counter) ? Number(fs.readFileSync(counter, "utf8")) : 0 };
}
const retryLines = (text) => text.split(/\r?\n/).filter((line) => line.startsWith("update attempt "));

test("an update whose step fails once with ENOENT tries again: exit 0 and one retry line", { timeout: 180000 }, (t) => {
  const { ran, text, tries, p } = updating(t, "once");
  assert.equal(ran.status, 0, text);
  assert.equal(tries, 2, "the step ran twice");
  assert.deepEqual(retryLines(text).map((line) => line.replace(/:.*;/, ":…;")), ["update attempt 1 of 3 failed:…; trying again"]);
  assert.ok(fs.existsSync(path.join(p.state, "pkg", `v${PIN}`)), "the copy is saved");
});

test("an update whose step fails 3 times stops after 3 attempts with the old config and state back", { timeout: 180000 }, (t) => {
  const { ran, text, tries, p } = updating(t, "always");
  assert.equal(ran.status, 1, text);
  assert.equal(tries, 3);
  assert.equal(retryLines(text).length, 2, "a line per retry, none after the last attempt");
  assert.deepEqual(fs.readFileSync(p.config), p.configBytes);
  assert.equal(fs.readFileSync(path.join(p.state, "kept.txt"), "utf8"), "before");
  assert.equal(fs.existsSync(path.join(p.state, "update-in-progress.json")), false);
});

test("an update refused (the tag moved) is never retried", { timeout: 180000 }, (t) => {
  const { ran, text, tries } = updating(t, "once", { moved: true });
  assert.equal(ran.status, 1, text);
  assert.match(text, /moved to another commit/);
  assert.equal(tries, 0);
  assert.deepEqual(retryLines(text), []);
});

// ---------- 5. the merge names the failure reason

const tpls = templateSet();
test.after(() => { try { tpls.check(); } finally { tpls.dispose(); } });

test("a merge whose update fails names the update's reason on the failed line and still exits 0", { timeout: 240000 }, (t) => {
  const p = devMerge(t, {}, { template: tpls });
  p.claude.setBin('process.stderr.write("trickster update: update to x failed: disk é full\\n"); process.exitCode = 1;\n');
  const run = p.merge();
  assert.equal(run.status, 0, p.say(run));
  const line = run.stdout.split(/\r?\n/).find((one) => one.startsWith(`Update of this clone to ${VERSION} failed`));
  assert.ok(line, p.say(run));
  assert.ok(line.includes("disk é full"), `the reason is on the same line: ${line}`);
});
