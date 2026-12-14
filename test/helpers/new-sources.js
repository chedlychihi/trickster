// The files of the new dashboard for the rule tests (docs/specs/new-dashboard.md; adapted from the trial of #929): the sources of
// dashboard-src/ and the two built files. Pure reads of the repository.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT } = require("./project");

const SRC = path.join(ROOT, "dashboard-src");
const ASSETS = path.join(ROOT, "scripts", "dashboard", "assets");

/** Every source file of dashboard-src (or of one folder of it): { name, text }; never node_modules, dist, a lock file or the config of the build */
function sources(folder = "") {
  const top = path.join(SRC, folder);
  assert.ok(fs.existsSync(top), `dashboard-src/${folder} is missing: the sources of the new dashboard are not built yet`);
  return fs.readdirSync(top, { recursive: true, withFileTypes: true })
    .filter((one) => one.isFile() && /\.(js|jsx|ts|tsx|css|html)$/.test(one.name))
    .map((one) => path.join(one.parentPath, one.name))
    .filter((file) => !/[\\/](node_modules|dist)[\\/]/.test(file) && !/[\\/]vite\.config\.js$/.test(file))
    .map((file) => ({ name: path.relative(SRC, file).replace(/\\/g, "/"), text: fs.readFileSync(file, "utf8") }));
}
/** A built file's text: scripts/dashboard/assets/<name> */
function built(name) {
  const file = path.join(ASSETS, name);
  assert.ok(fs.existsSync(file), `scripts/dashboard/assets/${name} is missing: the built file is not committed yet`);
  return fs.readFileSync(file, "utf8");
}
/** The table of controls (dashboard-src/shared/controls.json): [{ id, label, method, address, key }] */
function controls() {
  const file = path.join(SRC, "shared", "controls.json");
  assert.ok(fs.existsSync(file), "dashboard-src/shared/controls.json is missing: the table of controls is not built yet");
  return JSON.parse(fs.readFileSync(file, "utf8"));
}
module.exports = { sources, built, controls, SRC, ASSETS };
