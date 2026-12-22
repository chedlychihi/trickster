// #650: an unreadable path is an error, never a reset; going back persists and reports genuine resets.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { project, minimalConfig, DEV_CHANNEL, PIN, saveCopy } = require("../helpers/project");
const { sourceRepo } = require("../helpers/source");
const { playbooks, repairPlaybooks } = require("../../scripts/lib/playbooks");
const { main, update } = require("../../scripts/install/update");
const { FORMAT } = require("../../scripts/lib/config");
const { backUp } = require("../../scripts/install/backup");

const CUSTOM = { team: "notes é/team.md", owner: "notes é/owner.md" };
const DEFAULTS = ["docs/rules/team-playbook.md", "docs/rules/owner-playbook.md"];
const config = (playbook) => minimalConfig({ version: FORMAT, ...DEV_CHANNEL,
  trickster: DEV_CHANNEL.channel ? "dev" : PIN, branches: { base: "main" }, playbook });
const read = (root) => fs.readFileSync(path.join(root, "trickster.config.json"));
const exists = (root, file) => fs.existsSync(path.join(root, file));
const ioError = (code, file) => Object.assign(new Error(`${code}: cannot lstat ${file}`), { code, path: file, syscall: "lstat" });
function deny(t, target, error) {
  const lstat = fs.lstatSync;
  return t.mock.method(fs, "lstatSync", (file, ...args) => {
    if (file === target) throw error;
    return lstat(file, ...args);
  });
}
function folder(t) {
  const root = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), "playbooks lows é ü ")));
  t.after(() => { try { fs.rmSync(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });
  return root;
}
function goingBack(t, playbook) {
  const p = project(t, { config: config(playbook) });
  saveCopy(p.main);
  const state = path.join(p.main, ".trickster");
  const marker = path.join(state, "format.json");
  fs.writeFileSync(marker, JSON.stringify({ format: FORMAT, version: PIN }));
  backUp(state, path.join(p.main, "trickster.config.json"), { from: PIN, to: "99.0.0" });
  fs.writeFileSync(marker, JSON.stringify({ format: FORMAT + 1, version: "99.0.0" }));
  return p;
}

for (const code of ["EACCES", "EPERM", "EIO"]) {
  for (const component of ["parent", "file"]) {
    test(`${code} on a playbook ${component} is preserved by repair and creation; nothing is written`, (t) => {
      const root = folder(t);
      const raw = { playbook: { ...CUSTOM } };
      const before = structuredClone(raw);
      const target = path.join(root, component === "parent" ? "notes é" : CUSTOM.owner);
      const error = ioError(code, target);
      deny(t, target, error);
      assert.throws(() => repairPlaybooks(raw, root), (caught) => caught === error);
      assert.throws(() => playbooks(root, raw, { create: true }), (caught) => caught === error);
      assert.deepEqual(raw, before);
      assert.deepEqual(fs.readdirSync(root), []);
    });
  }
}

test("ENOENT keeps the configured keys and creates both custom playbooks", (t) => {
  const root = folder(t);
  const raw = { playbook: { ...CUSTOM } };
  assert.deepEqual(repairPlaybooks(raw, root), { config: raw, notice: null });
  playbooks(root, raw, { create: true });
  for (const file of Object.values(CUSTOM)) assert.equal(exists(root, file), true, file);
  for (const file of DEFAULTS) assert.equal(exists(root, file), false, file);
});

test("update reports the unreadable path, keeps config bytes and creates no playbook", (t) => {
  const p = project(t, { config: config({ team: "../outside é/team.md", owner: CUSTOM.owner }) });
  const src = sourceRepo(t);
  const before = read(p.main);
  const target = path.join(fs.realpathSync.native(p.main), CUSTOM.owner);
  const error = ioError("EIO", target);
  deny(t, target, error);
  const output = [], errors = [];
  assert.equal(main(["--source", src.dir], { cwd: p.main, out: (line) => output.push(line), err: (line) => errors.push(line) }), 1);
  assert.ok(errors.some((line) => line === `trickster update: ${error.message}`), errors.join("\n"));
  assert.deepEqual(read(p.main), before);
  assert.doesNotMatch(output.join("\n"), /reset to the default|Created /);
  for (const file of [...DEFAULTS, CUSTOM.owner]) assert.equal(exists(p.main, file), false, file);
});

test("going back saves both refused keys' resets and reports each before creating defaults", (t) => {
  const bad = { team: "../outside é/team.md", owner: ".git/owner.md" };
  const p = goingBack(t, bad);
  const output = [];
  assert.equal(update(p.main, { out: (line) => {
    output.push(line);
    if (line.startsWith("Created ")) {
      const saved = JSON.parse(read(p.main));
      for (const kind of Object.keys(bad)) assert.equal(saved.playbook[kind], undefined, "reset saved before creation");
      assert.match(output.join("\n"), /notice: playbook\.team .*reset to the default/);
      assert.match(output.join("\n"), /playbook\.owner .*reset to the default/);
    }
  } }), 0);
  assert.match(output.join("\n"), /Restored the state/);
  assert.match(output.join("\n"), /commit trickster\.config\.json.*PR/);
  for (const [kind, file] of Object.entries(bad)) {
    assert.equal(JSON.parse(read(p.main)).playbook[kind], undefined);
    assert.equal(output.filter((line) => line.startsWith("notice:") && line.includes(JSON.stringify(file))).length, 1);
  }
  for (const file of DEFAULTS) assert.equal(exists(p.main, file), true, file);
  assert.equal(exists(p.main, bad.owner), false);
  assert.equal(exists(p.dir, "outside é/team.md"), false);
});

test("going back cannot create defaults when the reset cannot be saved", (t) => {
  const p = goingBack(t, { team: CUSTOM.team, owner: "../outside é/owner.md" });
  const before = read(p.main);
  const configFile = path.join(fs.realpathSync.native(p.main), "trickster.config.json"); // the form update writes (8.3 TEMP)
  const rename = fs.renameSync;
  t.mock.method(fs, "renameSync", (from, to) => {
    if (to === configFile) throw ioError("EIO", configFile);
    return rename(from, to);
  });
  const output = [];
  assert.throws(() => update(p.main, { out: (line) => output.push(line) }), /EIO/);
  assert.deepEqual(read(p.main), before);
  for (const file of [...DEFAULTS, CUSTOM.team]) assert.equal(exists(p.main, file), false, file);
  assert.doesNotMatch(output.join("\n"), /Created |reset to the default/);
});

test("going back with normal custom paths creates both and leaves config bytes untouched", (t) => {
  const p = goingBack(t, CUSTOM);
  const before = read(p.main);
  const output = [];
  assert.equal(update(p.main, { out: (line) => output.push(line) }), 0);
  assert.deepEqual(read(p.main), before);
  assert.doesNotMatch(output.join("\n"), /reset to the default/);
  for (const file of Object.values(CUSTOM)) assert.equal(exists(p.main, file), true, file);
  for (const file of DEFAULTS) assert.equal(exists(p.main, file), false, file);
});
