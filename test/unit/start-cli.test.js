// #1256 security review S2: a merge or ship trickster starts itself runs the main checkout's verified pinned copy, never
// the code of a branch of that repository.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { startCli } = require("../../scripts/ship/start-cli");
const { hashDir } = require("../../hooks/pinned");
const { mainCheckout } = require("../../scripts/lib/main-checkout");

const ROOT = path.join(__dirname, "..", "..");
const OWN = path.join(ROOT, "bin", "trickster.js");

function folder(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "start cli é "));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); } catch { /* a later cleanup still runs */ } });
  return dir;
}

function save(main, state) {
  const copy = path.join(state, "pkg", "v1.0.0");
  fs.mkdirSync(path.join(copy, "bin"), { recursive: true });
  fs.writeFileSync(path.join(copy, "bin", "trickster.js"), "");
  fs.writeFileSync(path.join(copy, "package.json"), '{"version":"1.0.0"}');
  fs.writeFileSync(path.join(state, "pkg", "v1.0.0.json"), JSON.stringify({ sha256: hashDir(copy) }));
  fs.writeFileSync(path.join(main, "trickster.config.json"), '{"pin":"1.0.0"}');
  return path.join(copy, "bin", "trickster.js");
}

test("the main checkout's verified copy runs; a changed one does not", (t) => {
  const main = folder(t), state = folder(t), copy = save(main, state);
  assert.equal(startCli(main, state), copy);
  fs.writeFileSync(copy, "changed");
  assert.equal(startCli(main, state), OWN, "another repository: this code is no branch of it");
});

test("without a copy, code from a checkout of that repository starts nothing", (t) => {
  assert.equal(startCli(mainCheckout(ROOT), folder(t)), null);
  assert.equal(startCli(folder(t), folder(t)), OWN);
});
