// Screen targets in one sitting, part 1a (docs/specs/screen-targets.md, Parts; screen-targets-values.md, Test plan "Lib
// rules"): the config key `ui.tokens`, `FORMAT` 8 and its migration step `to: 8`. Later parts add their cases here
// (the mockup kit, Targets by label).
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { PIN, ROOT } = require("./helpers/project");

const lib = (...parts) => require(path.join(ROOT, "scripts", ...parts));
const { validateConfig, FORMAT } = lib("lib", "config.js");
const { MIGRATIONS } = lib("lib", "migrations.js");
const withUi = (ui) => ({ version: 8, trickster: PIN, ui });
const errorsOf = (tokens) => validateConfig(withUi({ files: ["web/**"], tokens })).join("\n");

test("config: FORMAT is 8 and a version 8 config with ui.tokens is valid", () => {
  assert.equal(FORMAT, 8);
  assert.deepEqual(validateConfig(withUi({ files: ["web/**"], tokens: "web/tokens.css" })), []);
});

test("config: ui.tokens accepts a .css, .js or .cjs path inside the repository", () => {
  for (const file of ["web/tokens.css", "scripts/dashboard/tokens.js", "styles/theme.cjs", "tokens é.css"]) {
    assert.equal(errorsOf(file), "", file);
  }
});

test("config: ui.tokens refuses another extension, an absolute path, ../x.css and a non-string, naming the key", () => {
  assert.equal(errorsOf("web/tokens.css"), "", "the valid form first, so a refusal below is not an unknown key");
  for (const bad of ["web/tokens.json", "web/tokens", "/etc/tokens.css", "C:\\x\\tokens.css", "C:t.css", "\\\\server\\share\\t.css", "../x.css", "web/../../x.css", "", 7]) {
    assert.match(errorsOf(bad), /ui\.tokens/, JSON.stringify(bad));
  }
});

test("config migration: a `to: 8` step leaves the config unchanged", () => {
  const step = MIGRATIONS.find((one) => one.to === 8);
  assert.ok(step && typeof step.config === "function", "a `to: 8` step with a config part");
  for (const raw of [{ version: 7, trickster: PIN }, { version: 7, trickster: PIN, ui: { files: ["web/**"] } }, { version: 7, trickster: PIN, ui: { tokens: "t.css" } }]) {
    assert.deepEqual(step.config(structuredClone(raw)), raw);
  }
});

test("config migration: the `to: 8` notice names ui.tokens only when ui is set without it", () => {
  const step = MIGRATIONS.find((one) => one.to === 8);
  assert.ok(step && typeof step.notice === "function", "a `to: 8` step with a notice part");
  const said = step.notice({ version: 7, trickster: PIN, ui: { files: ["web/**"] } });
  assert.match(said, /ui\.tokens/);
  assert.match(said, /trickster mockup init/);
  assert.equal(step.notice({ version: 7, trickster: PIN, ui: { tokens: "t.css" } }), null);
  assert.equal(step.notice({ version: 7, trickster: PIN }), null);
});
