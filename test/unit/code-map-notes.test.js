// #314 code map, Spec value 7's two notes: `renamed on import: <files>` (a part imported under another name, the file still a user) and
// `path in pieces: <files>` (a file that holds the asked file's path only as separate texts in one call; named, never counted as a user).
// Each line only when it applies. Sample and answer text: test/helpers/code-map-sample.js, top of test/unit/code-map-journey.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const { makeSample } = require("../helpers/code-map-sample");

const sample = makeSample();
test.after(() => sample.dispose());

const RENAMES = {
  "src/r_cjs.js": "const { esc: safe } = require(\"./lib/shared\");\nmodule.exports = safe;\n",
  "src/r_esm.js": "import { esc as safe } from \"./lib/shared.js\";\nexport default safe;\n",
};

test("a part imported under another name: the file is named in `renamed on import` and still a user", { timeout: 120000 }, (t) => {
  const p = sample.copy(t);
  for (const [file, text] of Object.entries(RENAMES)) p.put(file, text);
  const run = p.run(["uses", "esc"]);
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /^renamed on import: .*src\/r_cjs\.js/m);
  assert.match(run.stdout, /^renamed on import: .*src\/r_esm\.js/m);
  assert.match(run.stdout, /^\s+imports src\/r_cjs\.js/m);
});

test("a Python import `as` another name is named too", { timeout: 120000 }, (t) => {
  const p = sample.copy(t);
  p.put("pkg/ren.py", "from .util import slugify as slug\nprint(slug('x'))\n");
  const run = p.run(["uses", "slugify"]);
  assert.match(run.stdout, /^renamed on import: .*pkg\/ren\.py/m);
  assert.match(run.stdout, /^\s+imports pkg\/ren\.py/m);
});

test("touches names a renamed import as well", { timeout: 120000 }, (t) => {
  const p = sample.copy(t);
  for (const [file, text] of Object.entries(RENAMES)) p.put(file, text);
  const run = p.run(["touches", "src/lib/shared.js"]);
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /^renamed on import: .*src\/r_cjs\.js/m);
});

test("a path in pieces is named, not counted as a user", { timeout: 120000 }, (t) => {
  const p = sample.copy(t);
  p.put("src/pieces.js", "const path = require(\"node:path\");\nconst load = (...parts) => require(path.join(__dirname, \"..\", ...parts));\nload(\"src\", \"lib\", \"shared.js\");\n");
  for (const args of [["uses", "src/lib/shared.js"], ["touches", "src/lib/shared.js"]]) {
    const run = p.run(args);
    assert.equal(run.status, 0, run.stderr);
    assert.match(run.stdout, /^path in pieces: .*src\/pieces\.js/m, args.join(" "));
    assert.doesNotMatch(run.stdout, /^\s+(imports|by name) src\/pieces\.js/m, "named in the note only");
  }
});

test("neither note shows when no such file exists", { timeout: 120000 }, (t) => {
  const p = sample.copy(t);
  for (const args of [["uses", "esc"], ["uses", "src/lib/shared.js"], ["touches", "src/lib/shared.js"]]) {
    const run = p.run(args);
    assert.equal(run.status, 0, run.stderr);
    assert.doesNotMatch(run.stdout, /renamed on import|path in pieces/, args.join(" "));
  }
});
