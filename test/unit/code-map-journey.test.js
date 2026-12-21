// #314 code map (docs/specs/code-map.md, Test plan journey code-map, lines 1 to 3): `trickster map parts|uses|touches` over a real
// sample repository (test/helpers/code-map-sample.js: its numbers are listed there). Limits and the graphify removal: code-map-limits.test.js.
//
// THE MODULE INTERFACE these tests fix (the builder follows it; names of files and exports are the only freedom left):
//   scripts/map/read.js
//     LANGUAGES                    rows { name, exts: [".js"], byName: boolean, parse(text) -> { imports: [spec as written], parts: [{ name, line (1-based), comment (first line, no \r, "" when none) }] } }
//                                  rows: JavaScript, TypeScript, Python (byName false); C#, Java, Go (byName true: a namespace, not a file)
//     rowFor(file) -> row | null   by extension; null for .rb and the like
//     readProject(root, { now = Date.now, budgetMs = 10000 }) -> the read map; `git ls-files -co --exclude-standard`; calls now() before EACH file it reads and stops
//                                  reading once now() - start > budgetMs (so a test clock that moves 1000 per call ends the read after 10 files)
//   scripts/map/answers.js
//     ask(root, argv, { now, budgetMs }) -> { lines: [text lines], data: {json} }   argv = ["parts"|"uses"|"touches", ...args] (no flags)
//   scripts/map/cli.js
//     main(argv, { cwd, out, err, now, budgetMs }) -> exit code; argv after `map`, `--json` anywhere prints JSON.stringify(data); bin/trickster.js: `map` -> main(rest)
// TEXT of an answer (partial line first when partial; the cannot-see notes last, one line each, only those that apply):
//   parts:   `<users> <file>:<line> <name>[: <comment>]`, most used first; a user is a file `uses` would list (tests apart); `<n> more: name a folder` after 400 lines
//   uses/touches, one block per home of the name (or per file): a header line `<name> <file>:<line>` (touches: `<file>`), then indented lines
//     `  imports <file>` | `  by name <file>` (+ ` via <file>` when it came through a re-export), `  tests: <file>, <file>`, touches only `  stories: #<id> declares|changes <file>`
//     the target is a file when it names a tracked file (a `\` counts as `/`), else a name; docs naming the file: one line `docs: <n>`
//   notes:   `not read: <n> .rb files` and `not read: <file>`, `computed names: <file>, ...`, `names under 3 letters: not followed`, `nothing found for <q>: searched <n> files`
//   a test file: under a test/tests folder, or named *.test.* | *_test.* | test_*
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { makeSample } = require("../helpers/code-map-sample");

const sample = makeSample();
test.after(() => sample.dispose());
const lib = (name) => require(path.join(__dirname, "..", "..", "scripts", "map", name));

/** { "<header line>": ["<indented line, trimmed>", ...] } of a uses or touches answer */
function blocks(lines) {
  const out = {};
  let at = null;
  for (const line of lines) { if (/^\s/.test(line)) at && out[at].push(line.trim()); else { at = line; out[at] = []; } }
  return out;
}
const blockOf = (lines, header) => { const found = blocks(lines); const key = Object.keys(found).find((one) => header.test(one)); assert.ok(key, `no block ${header} in:\n${lines.join("\n")}`); return found[key]; };

test("parts: the shared parts come first with users, file, line and comment; a part without a comment loses the last piece", { timeout: 120000 }, (t) => {
  const p = sample.copy(t);
  const run = p.run(["parts"]);
  assert.equal(run.status, 0, run.stderr);
  const lines = p.lines(run);
  for (const line of ["5 src/lib/shared.js:2 esc: escape html text", "4 pkg/util.py:2 slugify: make a url slug", "3 src/lib/shared.js:4 copyTree", "3 cs/Greeter.cs:3 Greeter: Greets a customer by name"]) {
    assert.ok(lines.includes(line), `${line} missing in:\n${run.stdout}`);
  }
  const counts = lines.filter((line) => /^\d+ \S+:\d+ /.test(line)).map((line) => Number(line.split(" ")[0]));
  assert.deepEqual(counts, [...counts].sort((a, b) => b - a), "most used first");
  assert.ok(!lines.some((line) => /\btidy\b|\bLIMIT\b|\brender\b/.test(line)), "parts used by fewer than 3 files are left out");
  assert.ok(!run.stdout.includes("\r") && !lines.some((line) => line.startsWith("partial")), "CRLF files leave no \\r; a full read says nothing partial");
});

test("parts <folder>: that folder only, its less used parts too", { timeout: 120000 }, (t) => {
  const p = sample.copy(t);
  const lines = p.lines(p.run(["parts", "src/lib"]));
  assert.ok(lines.includes("1 src/lib/private.js:2 tidy: trim the ends"), lines.join("\n"));
  assert.ok(lines.includes("2 src/lib/shared.js:6 LIMIT: the page size"), lines.join("\n"));
  assert.ok(!lines.some((line) => line.includes("slugify") || line.includes("Greeter")), "other folders stay out");
});

test("parts: a list of more than 400 stops at 400 lines and says how many more", { timeout: 120000 }, (t) => {
  const p = sample.copy(t);
  const names = Array.from({ length: 401 }, (_, n) => `gen${n}`);
  p.put("gen/many.js", `${names.map((one) => `function ${one}() {}`).join("\n")}\nmodule.exports = { ${names.join(", ")} };\n`);
  for (const user of ["x", "y", "z"]) p.put(`gen/${user}.js`, `const { ${names.join(", ")} } = require("../journeys/many");\nmodule.exports = [${names.join(", ")}];\n`);
  const lines = p.lines(p.run(["parts", "gen"]));
  assert.equal(lines.filter((line) => /^3 gen\/many\.js:\d+ gen\d+$/.test(line)).length, 400);
  assert.ok(lines.includes("1 more: name a folder"), lines.slice(-3).join("\n"));
});

test("uses <name>: each caller with how it is known, one through a re-export, the test apart", { timeout: 120000 }, (t) => {
  const p = sample.copy(t);
  const run = p.run(["uses", "esc"]);
  assert.equal(run.status, 0, run.stderr);
  const users = blockOf(p.lines(run), /^esc src\/lib\/shared\.js:2/);
  for (const file of ["src/a.js", "src/b.js", "src/c.js", "src/e.js"]) assert.ok(users.includes(`imports ${file}`), `${file} in ${users.join(" | ")}`);
  assert.ok(users.some((line) => /^imports src\/d\.js\b.*via src\/lib\/index\.js/.test(line)), `the re-export: ${users.join(" | ")}`);
  assert.ok(users.includes("tests: test/shared.test.js"), "tests apart");
  assert.ok(!users.some((line) => /^(imports|by name)/.test(line) && line.includes("test/shared.test.js")), "a test is no user");
});

test("uses <name>: a file that only holds the name is `by name`, never `imports`", { timeout: 120000 }, (t) => {
  const p = sample.copy(t);
  const users = blockOf(p.lines(p.run(["uses", "LIMIT"])), /^LIMIT src\/lib\/shared\.js:6/);
  assert.ok(users.includes("imports src/a.js") && users.includes("by name src/mention.js"), users.join(" | "));
});

test("uses <file>: a path with backslashes names the same file; docs that name it are one count, never users", { timeout: 120000 }, (t) => {
  const p = sample.copy(t);
  const forward = p.lines(p.run(["uses", "src/lib/shared.js"]));
  const back = p.lines(p.run(["uses", "src\\lib\\shared.js"]));
  assert.deepEqual(back, forward);
  assert.ok(forward.includes("docs: 1"), forward.join("\n"));
  assert.ok(!forward.some((line) => line.includes("docs/notes.md")), "the document is no user");
  assert.ok(blockOf(forward, /^src\/lib\/shared\.js/).includes("imports src/b.js"));
});

test("uses: Python dotted, relative and parent-relative imports, and a package that passes the name on", { timeout: 120000 }, (t) => {
  const p = sample.copy(t);
  const users = blockOf(p.lines(p.run(["uses", "slugify"])), /^slugify pkg\/util\.py:2/);
  for (const file of ["pkg/main.py", "pkg/sub/deep.py", "app.py"]) assert.ok(users.includes(`imports ${file}`), `${file} in ${users.join(" | ")}`);
  assert.ok(users.some((line) => /^imports cli\.py\b.*via pkg\/__init__\.py/.test(line)), users.join(" | "));
});

test("uses: C# callers are found by name only", { timeout: 120000 }, (t) => {
  const p = sample.copy(t);
  const users = blockOf(p.lines(p.run(["uses", "Greeter"])), /^Greeter cs\/Greeter\.cs:3/);
  assert.deepEqual(users.filter((line) => line.startsWith("by name")).sort(), ["by name cs/Menu.cs", "by name cs/Program.cs", "by name cs/Report.cs"]);
  assert.ok(!users.some((line) => line.startsWith("imports")), users.join(" | "));
});

test("uses: a new file not yet added to git is in the next answer", { timeout: 120000 }, (t) => {
  const p = sample.copy(t);
  assert.ok(!p.run(["uses", "esc"]).stdout.includes("src/new.js"));
  p.put("src/new.js", "const { esc } = require(\"./lib/shared\");\nmodule.exports = esc;\n");
  assert.ok(blockOf(p.lines(p.run(["uses", "esc"])), /^esc /).includes("imports src/new.js"));
});

test("uses: another branch gets its own answer, nothing is kept between questions", { timeout: 120000 }, (t) => {
  const p = sample.copy(t);
  p.git("switch", "-q", "-c", "other");
  p.put("src/branch.js", "const { esc } = require(\"./lib/shared\");\nmodule.exports = esc;\n");
  p.git("add", "-A"); p.git("commit", "-q", "-m", "branch caller");
  assert.ok(blockOf(p.lines(p.run(["uses", "esc"])), /^esc /).includes("imports src/branch.js"));
  p.git("switch", "-q", "main");
  assert.ok(!p.run(["uses", "esc"]).stdout.includes("src/branch.js"));
});

test("uses --json: the same answer as data; a question changes nothing in the project", { timeout: 120000 }, (t) => {
  const p = sample.copy(t);
  const before = [p.git("status", "--porcelain"), require("node:fs").readdirSync(p.main).sort().join()];
  const data = JSON.parse(p.run(["uses", "esc", "--json"]).stdout);
  assert.equal(data.question, "uses");
  assert.ok(data.homes[0].users.some((one) => one.file === "src/d.js" && one.how === "imports"), JSON.stringify(data.homes[0].users));
  p.run(["parts"]); p.run(["touches", "src/lib/shared.js"]);
  assert.deepEqual([p.git("status", "--porcelain"), require("node:fs").readdirSync(p.main).sort().join()], before);
});

test("map: an unknown question is refused with its name; no question is refused; --help lists the command", { timeout: 120000 }, (t) => {
  const p = sample.copy(t);
  const bad = p.run(["frobnicate"]);
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /unknown question "frobnicate"/);
  assert.equal(p.run([]).status, 1);
  assert.match(require("node:child_process").spawnSync(process.execPath, [path.join(__dirname, "..", "..", "bin", "trickster.js"), "--help"], { encoding: "utf8", windowsHide: true }).stdout, /map parts/);
});

test("answers.ask: the exported function gives the same lines as the command", { timeout: 120000 }, (t) => {
  const p = sample.copy(t);
  const asked = lib("answers.js").ask(p.main, ["uses", "esc"]);
  assert.deepEqual(asked.lines, p.lines(p.run(["uses", "esc"])));
});
