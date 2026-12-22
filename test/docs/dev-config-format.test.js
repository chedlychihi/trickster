const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { MIGRATIONS } = require("../../scripts/lib/migrations");

const newestOf = (list) => Math.max(...list.filter((one) => one.config).map((one) => one.to));

/** The config versions this repo may sit at: newest, or newest-2 while the pinned copy cannot read newest (a step that touches no key lets a config stay behind, #846). */
function allowed(root, newest) {
  const current = path.join(root, ".trickster", "pkg", "current.json");
  if (!fs.existsSync(current)) return [newest, newest - 1, newest - 2];
  const pinned = path.join(root, ".trickster", "pkg", `v${JSON.parse(fs.readFileSync(current, "utf8")).version}`, "scripts", "lib", "migrations.js");
  if (!fs.existsSync(pinned)) return [newest, newest - 1, newest - 2];
  delete require.cache[require.resolve(pinned)];
  return newestOf(require(pinned).MIGRATIONS) >= newest ? [newest] : [newest, newest - 1, newest - 2];
}

test("this repo's trickster.config.json is at the newest config format, or up to two behind while the pinned copy cannot read it", { timeout: 20000 }, () => {
  const root = path.join(__dirname, "..", "..");
  const config = JSON.parse(fs.readFileSync(path.join(root, "trickster.config.json"), "utf8"));
  const newest = newestOf(MIGRATIONS);
  const stateOnly = config.version > newest && MIGRATIONS.some((one) => one.to === config.version); // a later state-only step: update still writes its number (#1088)
  assert.ok(stateOnly || allowed(root, newest).includes(config.version), `config is at ${config.version}: run the new migration step in the same PR, or move it in the pin chore after the release`);
});

test("the window is closed once the pinned copy knows the newest format: one behind fails", { timeout: 20000 }, (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "trk fenêtre "));
  t.after(() => fs.rmSync(root, { recursive: true, force: true, maxRetries: 5 }));
  const lib = path.join(root, ".trickster", "pkg", "v9.9.9", "scripts", "lib");
  fs.mkdirSync(lib, { recursive: true });
  fs.writeFileSync(path.join(root, ".trickster", "pkg", "current.json"), JSON.stringify({ version: "9.9.9" }));
  fs.writeFileSync(path.join(lib, "migrations.js"), "exports.MIGRATIONS = [{ to: 8, config: () => {} }];\n");
  assert.deepStrictEqual(allowed(root, 8), [8]);
  fs.writeFileSync(path.join(lib, "migrations.js"), "exports.MIGRATIONS = [{ to: 7, config: () => {} }];\n");
  assert.deepStrictEqual(allowed(root, 8), [8, 7, 6], "two behind too: a step that touches no key lets a config stay a format behind (#846)");
});

test("this repo keeps both lint settings on, once its config is at format 10 (#760)", { timeout: 20000 }, () => {
  const config = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "trickster.config.json"), "utf8"));
  if (config.version >= 10) assert.deepStrictEqual(config.lint, { maxLines: 260, specMarker: true });
});
