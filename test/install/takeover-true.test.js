// Take over (#1261): --check names every open point: what a retired row stands for is gone or still there, and a command
// that only reads a test file does not run it.
const test = require("node:test");
const assert = require("node:assert/strict");
const K = require("../helpers/takeover");

const LONG = { timeout: 600000 };
test.after(K.dispose);

const lane = (name, command) => ({ name, command, files: ["test/**"] });

/** A takeover branch with these files and lanes, `change` applied and committed; returns the project */
function branch(t, { files = {}, lanes = [lane("unit", "node run-tests.js")], change = () => {} } = {}) {
  const p = K.grown(t, { files });
  K.startBranch(p);
  const config = JSON.parse(K.read(p.main, "trickster.config.json"));
  config.lanes = lanes;
  K.put(p.main, "trickster.config.json", JSON.stringify(config));
  change(p);
  p.savePlan();
  K.commitAll(p, "half");
  return p;
}
const act = (p, id, what) => { for (const row of p.plan.parts) if (row.id === id) row.do = what; };

test("a retired check row does not cover a deleted package.json", LONG, (t) => {
  const text = branch(t, { change: (p) => { act(p, "check:unit", "retire"); p.git("rm", "-q", "package.json"); } }).audit("--check").text;
  assert.match(text, /open: package\.json: changed or gone without a row/);
});

const pkg = (scripts) => JSON.stringify({ name: "shop", scripts: { test: "node run-tests.js", ...scripts } });

test("retiring prepare is open while the script is still there; a kept prepare that is gone is open", LONG, (t) => {
  const p = branch(t, { files: { "package.json": pkg({ prepare: "husky install" }) }, change: (p) => act(p, "githooks:prepare", "retire") });
  assert.match(p.audit("--check").text, /open: githooks:prepare: still there/);
  act(p, "githooks:prepare", "keep");
  p.savePlan();
  assert.doesNotMatch(p.audit("--check").text, /open: githooks:prepare/);
  K.put(p.main, "package.json", pkg({}));
  assert.match(p.audit("--check").text, /open: githooks:prepare: keep, but changed or gone/);
});

test("an .mcp.json that is not valid JSON proves no retired row", LONG, (t) => {
  const text = branch(t, { change: (p) => { act(p, "mcp:tickets-server", "retire"); K.put(p.main, ".mcp.json", "{ \"mcpServers\": "); } }).audit("--check").text;
  assert.match(text, /open: \.mcp\.json: not valid JSON/);
});

test("a command that only lints or reads a test file does not count as running it", LONG, (t) => {
  const linted = ["eslint", "prettier", "tsc", "check", "short", "npx", "script", "echo"];
  const files = Object.fromEntries([...linted, "run"].map((name) => [`test/${name}.test.js`, ""]));
  const command = "eslint test/eslint.test.js && npx prettier --check test/prettier.test.js; tsc --noEmit test/tsc.test.js"
    + " && node --check test/check.test.js && node -c test/short.test.js && npx --yes eslint test/npx.test.js"
    + " && npm run lint -- test/script.test.js && echo test/echo.test.js && node --test test/run.test.js";
  const out = branch(t, { files, lanes: [lane("unit", command)] }).audit("--check").text;
  const note = /^note: not proven to run, look at them: .*$/m.exec(out)?.[0] || "";
  for (const name of linted) assert.ok(note.includes(`test/${name}.test.js`), `${name}: ${note}`);
  assert.doesNotMatch(note, /run\.test\.js/);
});

test("test files of Elixir, Dart, Scala, C and C++ are said not to be looked at", LONG, (t) => {
  const p = branch(t);
  for (const file of ["test/a_test.exs", "lib/a.ex", "test/a_test.dart", "src/ATest.scala", "test/a_test.c", "test/a_test.cpp"]) {
    K.put(p.main, file, "");
    p.git("add", file);
    assert.match(p.audit("--check").text, /test files of other languages [^;\n]*are not looked at/, file);
    p.git("rm", "-qf", file);
  }
});
