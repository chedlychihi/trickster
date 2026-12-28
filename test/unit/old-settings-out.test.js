// docs/features/install-and-update.md (#1255), journey old-settings: five work-profile settings that nothing reads leave with a
// format step, in the project's file and in this computer's clone settings. Temp projects only; the real update runs as a
// child from a local tagged copy of this package (no network). Never this repository's own clone settings.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { project, minimalConfig, ROOT, DEV_CHANNEL } = require("../helpers/project");
const { sourceRepo } = require("../helpers/source");
const { settingsProject, entry } = require("../helpers/session-settings");
const { trustDir } = require("../../scripts/lib/main-checkout");
const { backUp, restore, markRunning, recoverRunning } = require("../../scripts/install/backup");
const Config = require("../../scripts/lib/config");

const OLD = 22;
const GONE = { triage: "ask", planOrder: "gain", prepareMinutes: 60, planSize: 4, weeklyCap: 70 };
const NAMES = Object.keys(GONE);
const ANY = new RegExp(`\\b(${NAMES.join("|")})\\b`);

let source = null; // the tagged package, built once for the file
const src = () => (source ??= sourceRepo());
test.after(() => source?.cleanup());

/** A project at format 22 with `work.profiles` and, when given, this computer's clone settings */
function oldProject(t, { profiles, clone }) {
  const text = minimalConfig({ version: OLD, ...DEV_CHANNEL, branches: { base: "main" }, work: { profiles }, modes: { usageCap: 80 } });
  const p = project(t, { config: text });
  p.text = text;
  p.configFile = path.join(p.main, "trickster.config.json");
  p.settingsFile = path.join(trustDir(p.main), "settings.json");
  const state = path.join(p.main, ".trickster");
  fs.mkdirSync(path.join(state, "pkg"), { recursive: true });
  fs.writeFileSync(path.join(state, "format.json"), JSON.stringify({ format: OLD, version: "0.1.3" }));
  if (clone) {
    fs.mkdirSync(path.dirname(p.settingsFile), { recursive: true });
    fs.writeFileSync(p.settingsFile, JSON.stringify(clone));
  }
  return p;
}

/** `trickster update` of this package in the project; returns the printed lines that name one of the five */
function update(p) {
  const done = spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "update", "--source", src().dir], {
    cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 90000, env: { ...process.env },
  });
  assert.equal(done.status, 0, `${done.stdout}${done.stderr}`);
  return { out: done.stdout, named: done.stdout.split(/\r?\n/).filter((line) => ANY.test(line)) };
}

const readJson = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const atNewest = (version) => {
  assert.ok(version >= 25, `format ${version}: at least 25`);
  assert.equal(version, Config.FORMAT);
};

test("an old file with the five is read before its update, without them", { timeout: 120000 }, () => {
  const config = Config.parseConfig(minimalConfig({ version: OLD, work: { profiles: { normal: { ...GONE, stories: 5 } } } }));
  assert.equal(config.work.profiles.normal.stories, 5);
  assert.deepEqual(NAMES.filter((name) => name in config.work.profiles.normal), []);
});

test("update takes the five out of two profiles in one line, and a second run changes nothing", { timeout: 120000 }, (t) => {
  const p = oldProject(t, { profiles: {
    normal: { triage: GONE.triage, planOrder: GONE.planOrder, planSize: GONE.planSize, stories: 5, waitDays: 3 },
    night: { prepareMinutes: GONE.prepareMinutes, weeklyCap: GONE.weeklyCap, until: "11:00", cleanup: "local" },
  } });

  const first = update(p);

  const written = readJson(p.configFile);
  atNewest(written.version);
  assert.deepEqual(written, { ...JSON.parse(p.text), version: written.version, work: { profiles: { normal: { stories: 5, waitDays: 3 }, night: { until: "11:00", cleanup: "local" } } } });
  Config.parseConfig(fs.readFileSync(p.configFile, "utf8"));
  assert.equal(first.named.length, 1, first.out);
  for (const name of NAMES) assert.match(first.named[0], new RegExp(`\\b${name}\\b`));

  const bytes = fs.readFileSync(p.configFile, "utf8");
  const second = update(p);
  assert.equal(fs.readFileSync(p.configFile, "utf8"), bytes);
  assert.deepEqual(second.named, []);
});

test("update of a project that set none of the five says nothing and leaves the file's bytes (#1253)", { timeout: 120000 }, (t) => {
  const p = oldProject(t, { profiles: { normal: { stories: 5 } }, clone: { "work.profiles.normal.stories": entry(4) } });
  const settings = fs.readFileSync(p.settingsFile, "utf8");

  const done = update(p);

  assert.equal(fs.readFileSync(p.configFile, "utf8"), p.text);
  assert.deepEqual(done.named, [], done.out);
  assert.equal(fs.readFileSync(p.settingsFile, "utf8"), settings);
});

const CLONE = () => ({
  "work.profiles.normal.triage": entry("off"),
  "work.profiles.night.weeklyCap": entry(70),
  "work.profiles.normal.stories": entry(4),
});

test("update takes this computer's two old settings out in one line and keeps the other with its date", { timeout: 120000 }, (t) => {
  const p = oldProject(t, { profiles: { normal: { stories: 5 } }, clone: CLONE() });

  const done = update(p);

  assert.deepEqual(readJson(p.settingsFile), { "work.profiles.normal.stories": entry(4) });
  assert.equal(done.named.length, 1, done.out);
  assert.match(done.named[0], /\btriage\b/);
  assert.match(done.named[0], /\bweeklyCap\b/);
  assert.doesNotMatch(done.named[0], /\b(planOrder|prepareMinutes|planSize)\b/);
});

test("update goes on and says in one line why locked clone settings were left as they are", { timeout: 120000 }, (t) => {
  const p = oldProject(t, { profiles: { normal: { stories: 5 } }, clone: CLONE() });
  const before = fs.readFileSync(p.settingsFile, "utf8");
  // the store's own lock, held by this live test process
  fs.writeFileSync(path.join(path.dirname(p.settingsFile), "switches.json.lock"), JSON.stringify({ pid: process.pid, at: new Date().toISOString() }));

  const done = update(p);

  assert.equal(fs.readFileSync(p.configFile, "utf8"), p.text); // nothing in the config is replaced (#1253)
  assert.equal(fs.readFileSync(p.settingsFile, "utf8"), before);
  assert.equal(done.out.split(/\r?\n/).filter((line) => /settings\.json.*is locked/.test(line)).length, 1, done.out);
});

test("a file at the newest format that names one of the five is refused with its name", { timeout: 120000 }, () => {
  for (const [name, value] of Object.entries(GONE)) {
    const text = minimalConfig({ version: Config.FORMAT, work: { profiles: { normal: { [name]: value } } } });
    assert.throws(() => Config.parseConfig(text), new RegExp(`work\\.profiles\\.normal\\.${name}\\b`), name);
  }
});

test("set refuses each of the five as an unknown setting, and writes nothing", { timeout: 120000 }, (t) => {
  const p = settingsProject(t);
  for (const [name, value] of Object.entries(GONE)) {
    const done = p.set([`work.profiles.normal.${name}`, String(value)]);
    assert.notEqual(done.status, 0, `${name}: ${done.stdout}`);
    assert.match(done.stderr, new RegExp(`work\\.profiles\\.normal\\.${name}: not tunable: unknown key`));
  }
  assert.equal(p.saved(), null);
});

test("settings lists none of the five and still lists the settings that count", { timeout: 120000 }, (t) => {
  const p = settingsProject(t);
  const done = p.settings();
  assert.equal(done.status, 0, done.stderr);
  for (const key of ["work.profiles.night.until", "work.profiles.normal.cleanup", "work.profiles.normal.waitDays", "modes.usageCap"]) {
    assert.match(done.stdout, new RegExp(`^${key.replace(/\./g, "\\.")} `, "m"));
  }
  assert.deepEqual(done.stdout.split(/\r?\n/).filter((line) => ANY.test(line)), []);
});

// Passes today: guards this repository's file (kept at format 23 in this PR) against a refusal once the keys are unknown.
test("this project's own settings file loads", { timeout: 120000 }, () => {
  Config.parseConfig(fs.readFileSync(path.join(ROOT, "trickster.config.json"), "utf8")); // the text only: no clone layer
});

// The backup covers this computer's settings too: a failed update leaves them as they were.
test("an update that fails after the step leaves this computer's settings byte for byte", { timeout: 120000 }, (t) => {
  const p = oldProject(t, { profiles: { normal: { stories: 5, triage: GONE.triage } }, clone: CLONE() }); // a key to replace, so the config is written
  const before = fs.readFileSync(p.settingsFile);
  // the config is written after the state steps: fail its rename, once the keys are already gone
  const script = `
    const fs = require("node:fs"), path = require("node:path"), assert = require("node:assert/strict");
    const [top, source, root, settings] = process.argv.slice(1);
    const rename = fs.renameSync;
    fs.renameSync = (from, to) => {
      if (path.basename(to) !== "trickster.config.json") return rename(from, to);
      assert.doesNotMatch(fs.readFileSync(settings, "utf8"), /triage/);
      throw new Error("injected config write failure");
    };
    process.exitCode = require(path.join(root, "scripts/install/update")).main(["--source", source], { cwd: top, out: () => {} });
  `;

  const done = spawnSync(process.execPath, ["-e", script, p.main, src().dir, ROOT, p.settingsFile], { encoding: "utf8", windowsHide: true, timeout: 90000 });

  assert.match(done.stderr, /injected config write failure.*backup is restored/s, done.stdout);
  assert.deepEqual(fs.readFileSync(p.settingsFile), before);
});

test("restore removes settings the backup found absent, and an older backup leaves them as they are", { timeout: 120000 }, (t) => {
  const p = oldProject(t, { profiles: { normal: { stories: 5 } } });
  const state = path.join(p.main, ".trickster");
  const backup = backUp(state, p.configFile, { from: "0.0.1", to: "0.0.2" });
  const later = JSON.stringify({ "work.profiles.normal.stories": entry(4) });
  fs.mkdirSync(path.dirname(p.settingsFile), { recursive: true });
  fs.writeFileSync(p.settingsFile, later);
  const marker = path.join(backup.dir, "plugin-settings.json");
  const covered = fs.readFileSync(marker, "utf8");

  fs.writeFileSync(marker, JSON.stringify({ existed: false })); // a backup from before this file was covered
  restore(state, backup, p.configFile, { ownSettings: true });
  assert.equal(fs.readFileSync(p.settingsFile, "utf8"), later);

  fs.writeFileSync(marker, covered);
  restore(state, backup, p.configFile, { ownSettings: true });
  assert.equal(fs.existsSync(p.settingsFile), false);
});

// The next update after one that died halfway must not undo what the user set since.
for (const [had, clone] of [["a changed settings file", CLONE()], ["a first settings file", null]]) {
  test(`recovery of a stopped update keeps ${had}`, { timeout: 120000 }, (t) => {
    const p = oldProject(t, { profiles: { normal: { stories: 5 } }, clone });
    const state = path.join(p.main, ".trickster");
    markRunning(state, backUp(state, p.configFile, { from: "0.0.1", to: "0.0.2" }));
    const later = JSON.stringify({ "modes.usageCap": entry(60) });
    fs.mkdirSync(path.dirname(p.settingsFile), { recursive: true });
    fs.writeFileSync(p.settingsFile, later);

    assert.equal(recoverRunning(state, p.configFile, () => {}), true);

    assert.equal(fs.readFileSync(p.settingsFile, "utf8"), later);
  });
}
