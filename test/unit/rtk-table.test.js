// #908 (docs/specs/only-rtk.md, Spec values 1 to 3, Build rule h; Test plan "Rules"): the table of fixed outside programs, the default list and
// setup's end question. The table is the builder's `TABLE` in scripts/install/rtk.js: { version, edition, systems: { "<platform>-<arch>": { file, sha256 } } }
// with one row for each of win32-x64, darwin-x64, darwin-arm64, linux-x64, linux-arm64. The rest of the interface: test/helpers/rtk-setup.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { withDefaults, parseConfig } = require("../../scripts/lib/config");
const { suggestedTools } = require("../../scripts/install/suggested");

const ROOT = path.join(__dirname, "..", "..");
const SYSTEMS = ["win32-x64", "darwin-x64", "darwin-arm64", "linux-x64", "linux-arm64"];
const table = () => require("../../scripts/install/rtk").TABLE;

test("the table holds version 1.2.1 of the rtk-oss edition", { timeout: 120000 }, () => {
  assert.equal(table().version, "1.2.1");
  assert.equal(table().edition, "rtk-oss");
});

test("the table has every system, each with a file name and a 64-character lower-case SHA-256", { timeout: 120000 }, () => {
  assert.deepEqual(Object.keys(table().systems).sort(), [...SYSTEMS].sort());
  for (const [system, row] of Object.entries(table().systems)) {
    assert.match(row.sha256, /^[0-9a-f]{64}$/, system);
    assert.ok(typeof row.file === "string" && row.file.length > 0 && !/[\\/]/.test(row.file), `${system}: a file name, no path`);
  }
  assert.equal(new Set(Object.values(table().systems).map((row) => row.sha256)).size, SYSTEMS.length, "no checksum used twice");
});

test("Linux takes the musl files, Windows the zip, the others a tar.gz", { timeout: 120000 }, () => {
  const { systems } = table();
  for (const system of ["linux-x64", "linux-arm64"]) assert.match(systems[system].file, /musl/, system);
  assert.match(systems["win32-x64"].file, /\.zip$/);
  for (const system of SYSTEMS.filter((one) => one !== "win32-x64")) assert.match(systems[system].file, /\.tar\.gz$/, system);
});

test("the default of tools.suggested is rtk alone", { timeout: 120000 }, () => {
  assert.deepEqual(withDefaults({}).tools.suggested, [{ name: "rtk" }]);
  const empty = fs.mkdtempSync(path.join(os.tmpdir(), "trickster é rtk table "));
  try { assert.deepEqual(suggestedTools(empty).map((one) => one.name), ["rtk"], "a folder with no config reads the default"); }
  finally { try { fs.rmSync(empty, { recursive: true, force: true, maxRetries: 5 }); } catch { /* left in temp */ } }
});

test("a project's own list stays as it is, the five old names included", { timeout: 120000 }, () => {
  const own = ["rtk", "caveman", "ponytail", "ui-ux-pro-max", "humanizer"].map((name) => ({ name }));
  assert.deepEqual(parseConfig(JSON.stringify({ version: 1, tools: { suggested: own } })).tools.suggested, own);
  const mine = [{ name: "caveman", install: "npm i -g caveman" }, { name: "mytool" }];
  assert.deepEqual(parseConfig(JSON.stringify({ version: 1, tools: { suggested: mine } })).tools.suggested, mine);
});

test("setup's end question offers rtk with the spec's line and runs `trickster setup --rtk`", { timeout: 120000 }, () => {
  const skill = fs.readFileSync(path.join(ROOT, "skills", "setup", "SKILL.md"), "utf8").replace(/\s+/g, " ");
  assert.ok(skill.includes("shorter command output for Claude, in all your projects. Installs one program in ~/.trickster/bin, puts that folder on your PATH and adds one hook to your Claude settings."), "the one line");
  assert.ok(skill.includes("trickster setup --rtk"), "the command a yes runs");
});
