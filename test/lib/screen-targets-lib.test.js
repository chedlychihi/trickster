// Screen targets in one sitting, part 1a (docs/features/screen-work.md, Parts; docs/features/screen-work.md, Test plan "Lib
// rules"): the config key `ui.tokens`, no format bump (it joins the next format step, #438). Later parts add their cases here
// (the mockup kit, Targets by label).
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { PIN, ROOT } = require("../helpers/project");

const lib = (...parts) => require(path.join(ROOT, "scripts", ...parts));
const { validateConfig } = lib("lib", "config.js");
const withUi = (ui) => ({ version: 7, trickster: PIN, ui });
const errorsOf = (tokens) => validateConfig(withUi({ files: ["web/**"], tokens })).join("\n");

test("config: a format 7 config with ui.tokens is valid", () => {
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
