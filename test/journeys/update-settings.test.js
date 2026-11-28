// Settings rollback uses the update journey's local project/tag fixtures and fails the config write after saveSettings.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { project, minimalConfig, DEV_CHANNEL, ROOT } = require("../helpers/project");
const { sourceRepo } = require("../helpers/source");
const { recoverRunning } = require("../../scripts/install/backup");

const ORIGINAL = Buffer.from('\uFEFF{\r\n  "permissions": { "allow": ["Read"] }, "label": "caf\u00e9"\r\n}\r\n');
function fixture(t, existed) {
  const p = project(t, { config: minimalConfig({ ...DEV_CHANNEL, trickster: "0.0.0", branches: { base: "main" } }) });
  p.settings = path.join(p.wt, ".claude/settings.json");
  p.config = path.join(p.wt, "trickster.config.json");
  p.configBytes = fs.readFileSync(p.config);
  p.state = path.join(p.main, ".trickster");
  fs.mkdirSync(p.state);
  fs.writeFileSync(path.join(p.state, "kept.txt"), "before");
  if (existed) {
    fs.mkdirSync(path.dirname(p.settings), { recursive: true });
    fs.writeFileSync(p.settings, ORIGINAL);
  }
  return p;
}

// The config is written after settings. Exit at its rename for a real crash, or throw for update's catch/restore.
function failAfterSettings(p, src, crash) {
  const script = `
    const fs = require("node:fs"), path = require("node:path"), assert = require("node:assert/strict");
    const [top, source, root, crash] = process.argv.slice(1);
    const rename = fs.renameSync;
    const real = (dir) => fs.realpathSync.native(dir).toLowerCase();
    fs.renameSync = (from, to) => {
      if (path.basename(to) === "trickster.config.json" && real(path.dirname(to)) === real(top)) {
        const settings = JSON.parse(fs.readFileSync(path.join(top, ".claude/settings.json"), "utf8"));
        assert.equal(settings.enabledPlugins["trickster@trickster"], true);
        if (crash === "true") process.exit(77); // intentionally leave the in-progress marker
        throw Object.assign(new Error("injected config write failure after settings"), { code: "EIO" });
      }
      return rename(from, to);
    };
    process.exitCode = require(path.join(root, "scripts/install/update")).main(["--source", source], { cwd: top, out: () => {} });
  `;
  return spawnSync(process.execPath, ["-e", script, p.wt, src.dir, ROOT, String(crash)], {
    encoding: "utf8", windowsHide: true, timeout: 120000,
  });
}
const assertRestored = (p, existed) => {
  if (existed) assert.deepEqual(fs.readFileSync(p.settings), ORIGINAL, "settings bytes, including BOM and CRLF, restored");
  else assert.equal(fs.existsSync(p.settings), false, "settings created by the failed update removed");
  assert.deepEqual(fs.readFileSync(p.config), p.configBytes);
  assert.equal(fs.readFileSync(path.join(p.state, "kept.txt"), "utf8"), "before");
  assert.equal(fs.existsSync(path.join(p.state, "update-in-progress.json")), false);
};

// #294: update offers only the allow rules new since the version it moves from; the owner's yes runs
// `trickster setup --allow <that version>`, which writes them; the deny rules stay
test("update offers only the allow rules new since the pinned version and writes them only on setup --allow", (t) => {
  const p = fixture(t, true), src = sourceRepo(t);
  const cli = (args) => spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), ...args], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 120000 });
  const { ALLOW } = require("../../scripts/install/plugin-settings");
  const first = cli(["update", "--source", src.dir]);
  assert.equal(first.status, 0, first.stdout + first.stderr);
  const offer = /^offer: .*$/m.exec(first.stdout)?.[0] || "";
  for (const rule of ALLOW) assert.ok(offer.includes(rule), `offered since 0.0.0: ${rule}`);
  assert.match(offer, /trickster setup --allow 0\.0\.0/, "names the command the owner's yes runs");
  const settings = () => JSON.parse(fs.readFileSync(p.settings, "utf8")).permissions;
  assert.deepEqual(settings().allow, ["Read"], "an offer writes nothing");
  const deny = settings().deny;
  const yes = cli(["setup", "--allow", "0.0.0"]);
  assert.equal(yes.status, 0, yes.stdout + yes.stderr);
  assert.deepEqual(settings().allow, ["Read", ...ALLOW]);
  assert.deepEqual(settings().deny, deny, "the deny rules stay");
  const again = cli(["update", "--source", src.dir]);
  assert.equal(again.status, 0, again.stdout + again.stderr);
  assert.doesNotMatch(again.stdout, /^offer: /m, "same version: nothing new to offer");
});

for (const existed of [true, false]) {
  test(`failed update restores settings after saveSettings (existed: ${existed})`, (t) => {
    const p = fixture(t, existed), src = sourceRepo(t);
    const failed = failAfterSettings(p, src, false);
    assert.equal(failed.status, 1, failed.stderr || failed.error?.message);
    assert.match(failed.stderr, /injected config write failure after settings/);
    assertRestored(p, existed);
  });

  test(`recoverRunning restores settings after an update crash (existed: ${existed})`, (t) => {
    const p = fixture(t, existed), src = sourceRepo(t);
    const crashed = failAfterSettings(p, src, true);
    assert.equal(crashed.status, 77, crashed.stderr || crashed.error?.message);
    assert.ok(fs.existsSync(path.join(p.state, "update-in-progress.json")));
    assert.equal(JSON.parse(fs.readFileSync(p.settings, "utf8")).enabledPlugins["trickster@trickster"], true);
    const lines = [];
    assert.equal(recoverRunning(p.state, p.config, (line) => lines.push(line)), true);
    assert.match(lines.join("\n"), /stopped halfway/);
    assertRestored(p, existed);
    assert.equal(recoverRunning(p.state, p.config, () => {}), false);
  });
}
