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

// #294, #383 (docs/specs/allow-later.md): update offers every rule of ALLOW the settings do not allow yet
// (saveSettings.unallowed), with or without a pinned copy of the version it moves from, and never loads that copy's
// code; the owner's yes runs `trickster setup --allow` (no version). The old form `--allow <from>` is still accepted.
const { ALLOW } = require("../../scripts/install/plugin-settings");
const cli = (p, args) => spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), ...args], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 120000 });
const permissions = (p) => JSON.parse(fs.readFileSync(p.settings, "utf8")).permissions;
const offerOf = (ran) => /^offer: .*$/m.exec(ran.stdout)?.[0] ?? null;
/** The pinned copy of 0.0.0's plugin-settings.js: its exports, or the module's own source text */
function oldCopy(p, exports) {
  const dir = path.join(p.state, "pkg", "v0.0.0", "scripts", "install");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "plugin-settings.js"), typeof exports === "string" ? exports : `module.exports = ${JSON.stringify(exports)};\n`);
}
const OLD = ALLOW.slice(0, 4); // the old copy has some rules, this version more

test("update offers every allow rule not yet allowed, also the ones the old pinned copy had, naming setup --allow", (t) => {
  const p = fixture(t, true), src = sourceRepo(t);
  oldCopy(p, { ALLOW: OLD });
  const ran = cli(p, ["update", "--source", src.dir]);
  assert.equal(ran.status, 0, ran.stdout + ran.stderr);
  const offer = offerOf(ran) ?? "";
  for (const rule of ALLOW) assert.ok(offer.includes(rule), `not allowed yet: ${rule}`);
  assert.match(offer, /trickster setup --allow\.?$/, "names the no-version command the owner's yes runs");
});

test("update's offer writes no allow rule", (t) => {
  const p = fixture(t, true), src = sourceRepo(t);
  oldCopy(p, { ALLOW: OLD });
  const ran = cli(p, ["update", "--source", src.dir]);
  assert.equal(ran.status, 0, ran.stdout + ran.stderr);
  assert.notEqual(offerOf(ran), null);
  assert.deepEqual(permissions(p).allow, ["Read"]);
});

test("update leaves out a rule the owner already allowed", (t) => {
  const p = fixture(t, false), src = sourceRepo(t);
  fs.mkdirSync(path.dirname(p.settings), { recursive: true });
  fs.writeFileSync(p.settings, JSON.stringify({ permissions: { allow: [ALLOW.at(-1)] } }));
  oldCopy(p, { ALLOW: OLD });
  const ran = cli(p, ["update", "--source", src.dir]);
  assert.equal(ran.status, 0, ran.stdout + ran.stderr);
  assert.ok(!(offerOf(ran) ?? "").includes(ALLOW.at(-1)));
});

test("update offers nothing when every rule is allowed already", (t) => {
  const p = fixture(t, false), src = sourceRepo(t);
  fs.mkdirSync(path.dirname(p.settings), { recursive: true });
  fs.writeFileSync(p.settings, JSON.stringify({ permissions: { allow: ALLOW } }));
  const ran = cli(p, ["update", "--source", src.dir]);
  assert.equal(ran.status, 0, ran.stdout + ran.stderr);
  assert.equal(offerOf(ran), null);
});

test("update offers the missing rules without the old version's pinned copy", (t) => {
  const p = fixture(t, true), src = sourceRepo(t);
  const ran = cli(p, ["update", "--source", src.dir]);
  assert.equal(ran.status, 0, ran.stdout + ran.stderr);
  const offer = offerOf(ran) ?? "";
  for (const rule of ALLOW) assert.ok(offer.includes(rule), rule);
});

test("update never loads code from the old pinned copy", (t) => {
  const p = fixture(t, true), src = sourceRepo(t);
  const marker = path.join(p.dir, "old copy ran.txt");
  oldCopy(p, `require("node:fs").writeFileSync(${JSON.stringify(marker)}, "ran");\nmodule.exports = { ALLOW: [] };\n`);
  const ran = cli(p, ["update", "--source", src.dir]);
  assert.equal(ran.status, 0, ran.stdout + ran.stderr);
  assert.equal(fs.existsSync(marker), false, "the old copy's plugin-settings.js ran");
});

test("setup --allow <from> (the old form) writes every rule not yet allowed, keeping the deny and ask rules", (t) => {
  const p = fixture(t, false);
  fs.mkdirSync(path.dirname(p.settings), { recursive: true });
  fs.writeFileSync(p.settings, JSON.stringify({ permissions: { allow: ["Read"], ask: ["Bash(rm:*)"], deny: ["Bash(curl:*)"] } }));
  oldCopy(p, { ALLOW: OLD });
  const ran = cli(p, ["setup", "--allow", "0.0.0"]);
  assert.equal(ran.status, 0, ran.stdout + ran.stderr);
  const rules = require("../../scripts/install/plugin-settings");
  assert.deepEqual(permissions(p).allow, ["Read", ...ALLOW]);
  assert.deepEqual(permissions(p).deny, ["Bash(curl:*)", ...rules.DENY]);
  assert.deepEqual(permissions(p).ask, ["Bash(rm:*)", ...rules.ASK]);
});

test("setup --allow <from> (the old form) needs no pinned copy of <from>", (t) => {
  const p = fixture(t, true);
  const ran = cli(p, ["setup", "--allow", "9.9.9"]);
  assert.equal(ran.status, 0, ran.stdout + ran.stderr);
  assert.deepEqual(permissions(p).allow, ["Read", ...ALLOW]);
});

// #383 fix round 1: a linked .claude stops the update before it writes through the link, and says how to fix it
test("update with a linked .claude exits non-zero, keeps the pin and names the link and the fix", (t) => {
  const p = fixture(t, false), src = sourceRepo(t);
  const outside = path.join(p.dir, "linked é", ".claude");
  fs.mkdirSync(outside, { recursive: true });
  fs.writeFileSync(path.join(outside, "settings.json"), ORIGINAL);
  fs.symlinkSync(outside, path.join(p.wt, ".claude"), "junction");
  const ran = cli(p, ["update", "--source", src.dir]);
  assert.notEqual(ran.status, 0, ran.stdout + ran.stderr);
  assert.match(ran.stdout + ran.stderr, /\.claude is a link \(a write would land in the folder it points to\): replace it with a real folder holding its files, then run again/);
  assert.deepEqual(fs.readFileSync(p.config), p.configBytes, "the pin is restored");
  assert.deepEqual(fs.readFileSync(path.join(outside, "settings.json")), ORIGINAL, "nothing written through the link");
  assert.equal(fs.existsSync(path.join(p.state, "update-in-progress.json")), false);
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

// #1092 (docs/specs/path-by-risk.md, part B): the update step drops `isolation` from codexReviews in the config and the clone's settings.
const KEY = "work.profiles.normal.codexReviews";
function listing(t) {
  const p = fixture(t, false);
  const raw = JSON.parse(fs.readFileSync(p.config, "utf8"));
  fs.writeFileSync(p.config, JSON.stringify({ ...raw, work: { profiles: { normal: { codexReviews: ["card", "isolation"] } } } }));
  p.clone = path.join(p.main, ".git", "trickster", "settings.json");
  fs.mkdirSync(path.dirname(p.clone), { recursive: true });
  p.entries = { [KEY]: { value: ["isolation"], at: "2026-12-01T00:00:00.000Z", by: "owner" }, heavySlots: { value: 2, at: "2026-12-02T00:00:00.000Z", by: "owner" } };
  fs.writeFileSync(p.clone, JSON.stringify(p.entries));
  p.facts = path.join(p.state, "facts.jsonl");
  fs.writeFileSync(p.facts, `${JSON.stringify({ story: "1", kind: "verdict", by: "hook", via: "hook", data: { role: "isolation-reviewer", verdict: "CHANGES", sha: "a".repeat(40) } })}\n`);
  p.factBytes = fs.readFileSync(p.facts);
  return p;
}

test("update drops isolation from the config's and the clone's codexReviews and leaves the facts byte for byte", { timeout: 300000 }, (t) => {
  const p = listing(t), src = sourceRepo(t);
  const ran = cli(p, ["update", "--source", src.dir]);
  assert.equal(ran.status, 0, ran.stdout + ran.stderr);
  assert.deepEqual(JSON.parse(fs.readFileSync(p.config, "utf8")).work.profiles.normal.codexReviews, ["card"]);
  assert.deepEqual(JSON.parse(fs.readFileSync(p.clone, "utf8")), { ...p.entries, [KEY]: { ...p.entries[KEY], value: [] } });
  assert.deepEqual(fs.readFileSync(p.facts), p.factBytes);
});

test("update leaves an unreadable clone settings file as it is, says so and goes on", { timeout: 300000 }, (t) => {
  const p = listing(t), src = sourceRepo(t);
  fs.writeFileSync(p.clone, "{not json é");
  const ran = cli(p, ["update", "--source", src.dir]);
  assert.equal(ran.status, 0, ran.stdout + ran.stderr);
  assert.equal(fs.readFileSync(p.clone, "utf8"), "{not json é");
  assert.match(ran.stdout, /^notice: .*settings\.json/m);
});
