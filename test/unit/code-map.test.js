// #314 code map rules (docs/specs/code-map.md, Test plan "Rules"): one row per language with its imports, definitions and comment, CRLF,
// and on this repository `esc` and `copyTree` are in the list. The module interface is at the top of test/unit/code-map-journey.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { ROOT } = require("../helpers/project");

const T = { timeout: 120000 };
const read = () => require(path.join(ROOT, "scripts", "map", "read.js"));
const parse = (file, text) => read().rowFor(file).parse(text);
/** [name, line, comment] of each part */
const brief = (found) => found.parts.map((part) => [part.name, part.line, part.comment]);

const JS = "const { a } = require(\"./a\");\nimport b from \"./b.js\";\n// escape html text\nfunction esc(text) {}\nclass Box {}\nconst LIMIT = 20;\nasync function later() {}\nexport function out() {}\n  function inner() {}\n/**\n * Copies a folder.\n */\nfunction copyTree() {}\n";
const JS_PARTS = [["esc", 4, "escape html text"], ["Box", 5, ""], ["LIMIT", 6, ""], ["later", 7, ""], ["out", 8, ""], ["copyTree", 13, "Copies a folder."]];

test("rows: one per language, found by extension, a language with no row gives null", T, () => {
  const { rowFor, LANGUAGES } = read();
  for (const [file, name] of [["a.js", "JavaScript"], ["a.mjs", "JavaScript"], ["a.ts", "TypeScript"], ["a.tsx", "TypeScript"], ["a.py", "Python"], ["a.cs", "C#"], ["a.java", "Java"], ["a.go", "Go"]]) {
    assert.equal(rowFor(file)?.name, name, file);
  }
  assert.equal(rowFor("a.rb"), null);
  assert.deepEqual(LANGUAGES.filter((row) => row.byName).map((row) => row.name).sort(), ["C#", "Go", "Java"], "C#, Java and Go import a namespace or a folder, not a file");
});

test("JavaScript row: relative imports, top-level definitions with the first line of their comment", T, () => {
  const found = parse("a.js", JS);
  assert.deepEqual(found.imports, ["./a", "./b.js"]);
  assert.deepEqual(brief(found), JS_PARTS);
});

test("a CRLF file reads the same, with no \\r in a name or a comment", T, () => {
  const found = parse("a.js", JS.replace(/\n/g, "\r\n"));
  assert.deepEqual(brief(found), JS_PARTS);
  assert.deepEqual(found.imports, ["./a", "./b.js"]);
});

test("TypeScript row: imports and exported definitions", T, () => {
  const found = parse("a.ts", "import { x } from \"./y\";\n// a shape\nexport interface Shape {}\nexport const NAME = 1;\nexport class Thing {}\n");
  assert.deepEqual(found.imports, ["./y"]);
  assert.deepEqual(brief(found), [["Shape", 3, "a shape"], ["NAME", 4, ""], ["Thing", 5, ""]]);
});

test("Python row: dotted, relative and parent-relative imports; def, class and constant after a # comment", T, () => {
  const found = parse("a.py", "from .util import slugify\nfrom ..util import x\nimport pkg.util\nfrom pkg import y\n# make a url slug\ndef slugify(text):\n    return 1\nclass Thing:\n    pass\nMAX = 3\n    def inner(self): pass\n");
  assert.deepEqual(found.imports, [".util", "..util", "pkg.util", "pkg"]);
  assert.deepEqual(brief(found), [["slugify", 6, "make a url slug"], ["Thing", 8, ""], ["MAX", 10, ""]]);
});

test("C# row: a using is a namespace; classes, interfaces and enums with the // comment above", T, () => {
  const found = parse("a.cs", "using Shop.Models;\nnamespace Shop;\n// Greets a customer by name\npublic class Greeter { }\npublic interface IThing { }\npublic static class Util { }\npublic enum Color { Red }\n");
  assert.deepEqual(found.imports, ["Shop.Models"]);
  assert.deepEqual(brief(found), [["Greeter", 4, "Greets a customer by name"], ["IThing", 5, ""], ["Util", 6, ""], ["Color", 7, ""]]);
});

test("Java row: an import is a dotted name; a public class with its comment", T, () => {
  const found = parse("A.java", "import shop.util.Printer;\n// Prints a line\npublic class Printer {\n}\n");
  assert.deepEqual(found.imports, ["shop.util.Printer"]);
  assert.deepEqual(brief(found), [["Printer", 3, "Prints a line"]]);
});

test("Go row: an import is a folder path; func, type and const with their comment", T, () => {
  const found = parse("a.go", "import \"shop/util\"\n// Pad pads a string\nfunc Pad(s string) string {\n}\ntype Box struct {\n}\nconst Max = 3\n");
  assert.deepEqual(found.imports, ["shop/util"]);
  assert.deepEqual(brief(found), [["Pad", 3, "Pad pads a string"], ["Box", 5, ""], ["Max", 7, ""]]);
});

test("on this repository `esc` and `copyTree` are in the list of shared parts", T, () => {
  const { ask } = require(path.join(ROOT, "scripts", "map", "answers.js"));
  const lines = ask(ROOT, ["parts"], { budgetMs: 120000 }).lines;
  // esc has few users and the whole list stops at 400 lines: asked in its folder, where it still needs 3 to count as shared
  const folder = ask(ROOT, ["parts", "scripts/dashboard"], { budgetMs: 120000 }).lines;
  assert.ok(folder.some((line) => /^([3-9]|\d\d+) scripts\/dashboard\/html\.js:\d+ esc\b/.test(line)), "esc");
  assert.ok(lines.some((line) => /^\d+ scripts\/lib\/artifacts\.js:\d+ copyTree\b/.test(line)), "copyTree");
});
