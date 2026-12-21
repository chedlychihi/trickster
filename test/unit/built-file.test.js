// Story #948 (docs/specs/built-file-exception.md): the one built file, scripts/dashboard/assets/app.js, passes the audit's
// smells, near copies and hygiene and the line limit, only with dashboard-src/package.json beside it; every other name stays judged.
// Journey in a throwaway project (commit check, audit, lint, secret scan) and the rules on values.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { project, minimalConfig, ROOT } = require("../helpers/project");

const NAME = "scripts/dashboard/assets/app.js";
const lib = (...parts) => require(path.join(ROOT, "scripts", ...parts)); // inside each test: a missing module fails its tests only
const SCAN = { runtime: { scanRoots: ["scripts", "other", "x"] } };
// 3,000 lines that swallow errors, and one line of 60 KB: what a bundler writes
const BUILT = `// built\n${Array.from({ length: 3000 }, (_, at) => `try{f${at}()}catch(e){}`).join("\n")}\nvar big="${"x".repeat(60000)}";\n`;

function made(t, files) {
  const p = project(t, { config: minimalConfig({ ...SCAN, lint: { maxLines: 260 } }) });
  for (const [name, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(p.main, name)), { recursive: true });
    fs.writeFileSync(path.join(p.main, name), text);
  }
  return p;
}
const SRC = { "dashboard-src/package.json": "{}\n" };
const findingsOf = (p, name) => lib("audit", "run.js").audit(p.main, lib("lib", "config.js").loadConfig(p.main)).findings.filter((one) => one.file === name);
const lintOf = (name, text) => lib("checks", "cheap-gates.js").lintFile(name, text, { maxLines: 260 });

test("built file: with its sources the audit and the line limit pass it", { timeout: 60000 }, (t) => {
  const p = made(t, { ...SRC, [NAME]: BUILT });
  assert.deepEqual(findingsOf(p, NAME), []);
  assert.deepEqual(lintOf(NAME, BUILT), []);
  p.git("add", "-A");
  assert.equal(lib("checks", "staged-lint.js").stagedLint(p.main), null);
});

test("built file: without dashboard-src/package.json the audit refuses it", { timeout: 60000 }, (t) => {
  const p = made(t, { [NAME]: BUILT });
  assert.ok(findingsOf(p, NAME).some((one) => /silent-catch/.test(one.text)), JSON.stringify(findingsOf(p, NAME)));
});

for (const other of ["scripts/dashboard/assets/app2.js", "other/scripts/dashboard/assets/app.js"]) {
  test(`built file: the same text as ${other} is refused by the audit and the line limit`, { timeout: 60000 }, (t) => {
    const p = made(t, { ...SRC, [other]: BUILT });
    assert.ok(findingsOf(p, other).some((one) => /silent-catch/.test(one.text)), JSON.stringify(findingsOf(p, other)));
    assert.match(lintOf(other, BUILT).join("\n"), /lines \(limit 260\)/);
    p.git("add", "-A");
    assert.match(String(lib("checks", "staged-lint.js").stagedLint(p.main)), /Commit refused by lint/);
  });
}

test("built file: a secret in it is still found", { timeout: 60000 }, (t) => {
  const secret = `var ${"api"}_${"key"} = "${"Zq8w"}${"Lm3x"}${"Pv7n"}${"Rt2k9"}";\n`; // parts: this repo's own scan reads this file
  const p = made(t, { ...SRC, [NAME]: BUILT + secret });
  const hits = lib("checks", "secrets.js").scanSecrets(p.main, { paths: [NAME], staged: false });
  assert.ok(hits.length > 0, "the secret scan reads the built file");
});

test("built file rules: the list holds exactly one entry, the path itself", { timeout: 60000 }, () => {
  const mod = lib("lib", "finished.js");
  const list = Array.isArray(mod) ? mod : Object.values(mod).find((value) => Array.isArray(value) || value instanceof Set);
  assert.deepEqual([...list], [NAME], "a second name needs the owner (docs/specs/built-file-exception.md)");
});

test("built file rules: App.js, a longer folder and a backslash path are not the name (names as text)", { timeout: 60000 }, (t) => {
  const names = ["scripts/dashboard/assets/App.js", "x/scripts/dashboard/assets/app.js", "scripts/dashboard/assets/app.js.js"];
  const p = made(t, { ...SRC, ...Object.fromEntries(names.map((name) => [name, BUILT])) });
  const found = lib("audit", "run.js").audit(p.main, lib("lib", "config.js").loadConfig(p.main)).findings.map((one) => one.file);
  for (const name of names) assert.ok(found.includes(name), `${name} is judged as always (docs/specs/built-file-exception.md: no second name)`);
  for (const name of names) assert.notEqual(lintOf(name, BUILT).length, 0, `${name} keeps the line limit`);
  assert.deepEqual(lintOf(NAME.replace(/\//g, "\\"), BUILT), [], "the path with \\ is the name (lintFile turns it to /)");
});
