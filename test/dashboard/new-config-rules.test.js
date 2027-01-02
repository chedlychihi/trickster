// The dashboard's palette, generated as its :root. The column limits, stage hints and project theme are gone (#1493):
// test/unit/screen-removal.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { ROOT } = require("../helpers/project");

const lib = (...parts) => require(path.join(ROOT, "scripts", ...parts));
// rewritten for #365 part 2: the :root is generated (rootCss), look.css carries no palette copy
test("tokens: you-soft, you-line and you-pill are tokens with the reference's values, in the generated :root", { timeout: 120000 }, () => {
  const { TOKENS, rootCss } = lib("dashboard", "tokens.js");
  assert.deepEqual([TOKENS["you-soft"], TOKENS["you-line"], TOKENS["you-pill"]], ["#1e1712", "#4a3522", "#3a2a1a"]);
  const css = rootCss();
  for (const [name, value] of [["you-soft", "#1e1712"], ["you-line", "#4a3522"], ["you-pill", "#3a2a1a"]]) {
    assert.match(css, new RegExp(`--${name}:\\s*${value}`, "i"), `rootCss has --${name}`);
  }
});

