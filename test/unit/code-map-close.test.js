// #314 code map, output round: the answers name the close ones first (docs/specs/code-map.md, Spec values 3, 4 and 7). `uses` lists only the
// tests that use the part themselves; `touches` the direct tests first, the rest of the chain as a count; `computed names:` the product's
// files up to the cap and the tests as one count; a part nobody else uses says so. Sample: test/helpers/code-map-sample.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { makeSample } = require("../helpers/code-map-sample");

const sample = makeSample();
test.after(() => sample.dispose());
const DEEP = { "test/deep.test.js": "const a = require(\"../src/a\");\na;\n", "test/other.test.js": "const { copyTree } = require(\"../src/lib/shared\");\ncopyTree(1, 2);\n" };

test("uses: only the tests that import the home and name the part; a test that reaches it through another file is not listed", { timeout: 120000 }, (t) => {
  const p = sample.copy(t);
  for (const [file, text] of Object.entries(DEEP)) p.put(file, text);
  const out = p.run(["uses", "esc"]).stdout;
  assert.match(out, /^\s+tests: test\/shared\.test\.js$/m, out);
  assert.doesNotMatch(out, /deep\.test|other\.test/, "the chain and a test that does not name the part stay out");
  assert.match(p.run(["uses", "src/lib/shared.js"]).stdout, /^\s+tests: test\/other\.test\.js, test\/shared\.test\.js$/m, "a file asked by path: the tests that import it");
});

test("touches: the direct tests first, the rest of the chain as a count", { timeout: 120000 }, (t) => {
  const p = sample.copy(t);
  for (const [file, text] of Object.entries(DEEP)) p.put(file, text);
  const out = p.run(["touches", "src/lib/shared.js"]).stdout;
  assert.match(out, /^\s+tests: test\/other\.test\.js, test\/shared\.test\.js and 1 more that reach it through other files$/m, out);
  assert.doesNotMatch(out, /deep\.test/);
});

test("computed names: the product's files up to the cap, the tests as one count", { timeout: 120000 }, (t) => {
  const p = sample.copy(t);
  for (let n = 0; n < 11; n += 1) p.put(`src/dyn${n}.js`, "module.exports = (name) => require(\"./lib/\" + name);\n");
  for (let n = 0; n < 3; n += 1) p.put(`test/dyn${n}.test.js`, "module.exports = (name) => require(\"../src/\" + name);\n");
  const line = p.run(["uses", "esc"]).stdout.split("\n").find((one) => one.startsWith("computed names:")) || "";
  assert.match(line, /src\/dyn0\.js/);
  assert.match(line, /and 2 more/, line);
  assert.match(line, /3 test files/, line);
  assert.doesNotMatch(line, /test\/dyn/, "no test file is named");
});

test("a part nobody else uses says so", { timeout: 120000 }, (t) => {
  const p = sample.copy(t);
  p.put("src/lonely.js", "function lonelyPart() {}\nmodule.exports = { lonelyPart };\n");
  assert.match(p.run(["uses", "lonelyPart"]).stdout, /^lonelyPart src\/lonely\.js:1\n\s+no users outside its file$/m);
  assert.match(p.run(["uses", "src/lonely.js"]).stdout, /^src\/lonely\.js\n\s+no users outside its file$/m);
  assert.doesNotMatch(p.run(["uses", "esc"]).stdout, /no users outside/);
});

test("a comment's control characters never reach the terminal", { timeout: 120000 }, (t) => {
  const p = sample.copy(t);
  p.put("src/paint.js", "// paints \u001b[31mred\u001b[0m \u202eback\nfunction paintRed() {}\nmodule.exports = { paintRed };\n");
  const out = p.run(["parts", "src"]).stdout;
  assert.match(out, /paintRed: paints/, out);
  assert.doesNotMatch(out, /[\u001b\u202e]/);
});

test("a file named like a built-in word is answered, and an unknown question names the four", { timeout: 120000 }, (t) => {
  const p = sample.copy(t);
  const asked = p.run(["touches", "constructor"]);
  assert.equal(asked.status, 0, asked.stderr);
  assert.match(p.run(["users"]).stderr, /ask parts, uses, touches or unused$/m);
});

test("a link that git lists is named as not read, never followed", { timeout: 120000 }, (t) => {
  const p = sample.copy(t);
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), "map ä "));
  t.after(() => fs.rmSync(outside, { recursive: true, force: true, maxRetries: 5 }));
  fs.writeFileSync(path.join(outside, "secret.js"), "function outsidePart() {}\nmodule.exports = { outsidePart };\n");
  try { fs.symlinkSync(path.join(outside, "secret.js"), path.join(p.main, "src", "link.js"), "file"); } catch (error) { if (error.code === "EPERM") return t.skip("this Windows user may not make links"); throw error; }
  assert.match(p.run(["uses", "outsidePart"]).stdout, /nothing found for outsidePart/);
  assert.match(p.run(["uses", "esc"]).stdout, /^not read: src\/link\.js$/m);
});
