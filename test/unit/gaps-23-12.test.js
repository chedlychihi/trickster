// Workflow gaps run 23-12 (#1189), Spec value 2: the daily clean-up keeps at most the newest 2,000 cause records, by the
// time in the file name.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { pruneCauses } = require("../../scripts/lib/causes");

test("causes: over the limit the newest 2,000 by file name stay, record and log together", { timeout: 120000 }, (t) => {
  const trust = fs.mkdtempSync(path.join(os.tmpdir(), "causes limit é "));
  t.after(() => { try { fs.rmSync(trust, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }); } catch { /* left in temp */ } });
  const dir = path.join(trust, "causes");
  fs.mkdirSync(dir);
  const now = Date.now();
  const names = Array.from({ length: 2003 }, (_, at) => `${now - 60000 + at}-r${at}`);
  // `at` runs the other way, all inside the retention: the file name decides
  names.forEach((name, at) => {
    fs.writeFileSync(path.join(dir, `${name}.json`), JSON.stringify({ at: new Date(now - at).toISOString() }));
    fs.writeFileSync(path.join(dir, `${name}.log`), "out");
  });
  pruneCauses(trust, { now });
  const left = fs.readdirSync(dir).sort();
  assert.equal(left.length, 4000);
  assert.deepEqual(left, names.slice(3).flatMap((name) => [`${name}.json`, `${name}.log`]).sort());
});
