// Setup and install, part 2: the lows of issues #59 and #31 built with it (docs/specs/setup-install.md, "Lows built with
// part 2", items a-g; item d is the spacing fix in test/setup-install.test.js, made in the same commit).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { project, saveCopy, minimalConfig, DEV_CHANNEL, PIN, ROOT } = require("./helpers/project");
const { sourceRepo } = require("./helpers/source");

const FIX = "claude plugin install trickster@trickster --scope project";
const own = (...parts) => path.join(ROOT, ...parts);
const withEnv = (t, env) => {
  const before = Object.fromEntries(Object.keys(env).map((key) => [key, process.env[key]]));
  Object.assign(process.env, env);
  t.after(() => { for (const [key, value] of Object.entries(before)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; } });
};
const temp = (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster é ü "));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });
  return dir;
};
const writeJson = (file, value) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(value)); };

test("(a) doctor --setup: a plugin enabled at user scope only is a warning naming the project install, never a fail", (t) => {
  const p = project(t);
  saveCopy(p.main);
  const home = temp(t);
  writeJson(path.join(home, ".claude", "settings.json"), { enabledPlugins: { "trickster@trickster": true } });
  writeJson(path.join(p.main, ".claude", "settings.json"), { enabledPlugins: {} });
  withEnv(t, { HOME: home, USERPROFILE: home });
  const env = { ...process.env, HOME: home, USERPROFILE: home };
  const line = require(own("scripts", "checks", "setup")).setupChecks(p.main, { env }).find((one) => /trickster@trickster/.test(one.text));
  assert.equal(line?.level, "warn", JSON.stringify(line));
  assert.ok(line.text.includes(FIX), line.text);
  assert.match(line.text, /user/i);
  writeJson(path.join(home, ".claude", "settings.json"), {}); // enabled nowhere: still a fail
  assert.equal(require(own("scripts", "checks", "setup")).setupChecks(p.main, { env }).find((one) => /trickster@trickster/.test(one.text))?.level, "fail");
});

test("(b) the unused { REPAIRS = [] } defaults are gone from plugin-settings.js and update.js", () => {
  for (const file of ["plugin-settings.js", "update.js"]) {
    assert.doesNotMatch(fs.readFileSync(own("scripts", "install", file), "utf8"), /REPAIRS\s*=\s*\[\]/, file);
  }
});

const TEXT = "Bash(git * --no-verify*)";
const STALE = "Write(**/trickster/approvals.json)";

test("(c) settings-only REPAIRS steps carry no no-op notice or config", () => {
  const steps = require(own("scripts", "lib", "migrations")).REPAIRS.filter((step) => step.settings);
  assert.ok(steps.length >= 2);
  for (const step of steps) assert.ok(!("notice" in step) && !("config" in step), "a settings step has only settings(raw)");
});

test("(c) trickster update says which settings rules it removed, and says nothing the second time", (t) => {
  const p = project(t, { config: minimalConfig(DEV_CHANNEL) });
  const src = sourceRepo(t);
  writeJson(path.join(p.wt, ".claude", "settings.json"), { permissions: { deny: ["Bash(curl:*)", STALE, TEXT] } });
  const update = () => spawnSync(process.execPath, [own("bin", "trickster.js"), "update", "--source", src.dir], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 120000 });
  const first = update();
  assert.equal(first.status, 0, first.stdout + first.stderr);
  const notices = first.stdout.split("\n").filter((line) => line.startsWith("notice:")).join("\n");
  assert.ok(notices.includes(STALE) && notices.includes("git * --no-verify*"), `the notice names what it removed:\n${first.stdout}`);
  assert.ok(!notices.includes("Bash(curl:*)"), "the owner's rule is not named");
  const second = update();
  assert.equal(second.status, 0, second.stdout + second.stderr);
  assert.ok(!second.stdout.includes(STALE) && !second.stdout.includes("--no-verify*"), second.stdout);
});

test("(e) validateConfig refuses a devEnv.worktreeRoot inside state.dir, naming the key", () => {
  const { validateConfig } = require(own("scripts", "lib", "config"));
  const base = { version: 1, trickster: PIN };
  for (const [state, root] of [[undefined, ".trickster/worktrees"], [undefined, ".trickster"], [{ dir: "var/state" }, "var/state/wt"], [undefined, "./.trickster/wt"]]) {
    const errors = validateConfig({ ...base, ...(state ? { state } : {}), devEnv: { worktreeRoot: root } });
    assert.ok(errors.some((one) => one.startsWith("devEnv.worktreeRoot:")), `${root}: ${JSON.stringify(errors)}`);
  }
  for (const root of [".claude/worktrees", ".trickster-wt/x", "../worktrees"]) assert.deepEqual(validateConfig({ ...base, devEnv: { worktreeRoot: root } }), [], root);
});

test("(f) every git call of the source runs with -c protocol.ext.allow=never", (t) => {
  const src = sourceRepo(t);
  const trace = path.join(temp(t), "trace2.jsonl");
  withEnv(t, { GIT_TRACE2_EVENT: trace });
  const { tagCommit, fetchTag } = require(own("scripts", "install", "source"));
  const commit = tagCommit(src.dir, PIN);
  fetchTag(src.dir, PIN, commit, path.join(temp(t), "into"));
  // the calls source.js makes carry its own -c core.autocrlf=false; git's children (upload-pack) do not
  const starts = fs.readFileSync(trace, "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line))
    .filter((event) => event.event === "start" && event.argv.includes("core.autocrlf=false"));
  assert.ok(starts.length >= 3, `traced ${starts.length} git calls`);
  for (const event of starts) assert.ok(event.argv.includes("protocol.ext.allow=never"), event.argv.join(" "));
});

test("(g) a failed put-back of the old copy gives one error naming the aside folder, never a raw error", (t) => {
  const p = project(t, { config: minimalConfig({ ...DEV_CHANNEL, branches: { base: "main" } }) });
  const src = sourceRepo(t);
  const { update, UpdateError } = require(own("scripts", "install", "update"));
  assert.equal(update(p.wt, { source: src.dir, out: () => {} }), 0, "a first copy to put back");
  const pkg = path.join(p.main, ".trickster", "pkg");
  const aside = path.join(pkg, `.v${PIN}-${process.pid}-old`);
  const renameSync = fs.renameSync;
  // the new copy never lands (denied), and then the old copy cannot be put back either
  const rename = (from, to) => { if (path.basename(to) === `v${PIN}` && !from.endsWith("-old")) throw new Error("EPERM: rename denied"); renameSync(from, to); };
  fs.renameSync = (from, to) => { if (String(from).endsWith("-old")) throw new Error("EPERM: put back denied"); return renameSync(from, to); };
  let error;
  try { update(p.wt, { source: src.dir, out: () => {}, rename }); } catch (caught) { error = caught; } finally { fs.renameSync = renameSync; }
  assert.ok(error instanceof UpdateError, `an UpdateError, not ${error?.constructor?.name}: ${error?.message}`);
  assert.ok(error.message.includes(path.basename(aside)), `names the aside folder ${aside}: ${error.message}`);
  assert.match(error.message, /put back denied/);
});
