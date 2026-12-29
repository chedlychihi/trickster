// A killed test run never reaches its own removal and leaves its folders in the system's temp folder (2,518 on one PC, 29-12-2026).
// The next test process that loads test/helpers/project.js removes the ones older than a day.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT } = require("../helpers/project");
const { link } = require("../helpers/own-temp");

test("a test process removes the test folders older than a day, read-only files too, and nothing else", { timeout: 60000 }, (t) => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "trickster é ü "));
  t.after(() => { try { fs.rmSync(temp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });
  const make = (name, days) => {
    const dir = path.join(temp, name), file = path.join(dir, "objects", "a1");
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, "x");
    fs.chmodSync(file, 0o444); // as git writes its objects
    const at = new Date(Date.now() - days * 86400000);
    fs.utimesSync(dir, at, at);
    return dir;
  };
  const old = ["trickster é ü a1B2c3", "trickster budgets é ü Zz9Yy8", "trickster-source é zrw4xP", "trk net é AbCd12"].map((name) => make(name, 2));
  const target = make("target", 2);
  link(target, path.join(old[0], "link"));
  fs.utimesSync(old[0], new Date(0), new Date(0));
  const kept = [make("trickster é ü d4E5f6", 0.5), make("trickster-merge-123-AbCd12", 2), make("trickster notes", 2), make("trickster résumé Backup", 2), target];
  // as under `trickster tests run`: TEMP is the run's own folder, the system's one is in TRICKSTER_SYSTEM_TEMP
  const run = spawnSync(process.execPath, ["-e", "require(process.argv[1])", path.join(ROOT, "test", "helpers", "project.js")],
    { env: { ...process.env, TRICKSTER_SYSTEM_TEMP: JSON.stringify({ TEMP: temp, TMP: temp, TMPDIR: temp }) }, encoding: "utf8", windowsHide: true, timeout: 50000 });
  assert.equal(run.status, 0, run.stderr);
  assert.deepEqual(old.filter((dir) => fs.existsSync(dir)), []);
  assert.deepEqual(kept.filter((dir) => !fs.existsSync(path.join(dir, "objects", "a1"))), []);
});
