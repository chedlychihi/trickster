// #438 Fix 5 (docs/specs/workflow-simplify-part2.md, "Text and doc lint run in pre-commit"): `lintFile(file, text)` in
// scripts/checks/cheap-gates.js is the one source of the text and doc lint (260 lines for `.js` and `.md`; the doc
// template marker for docs/specs/*.md; the exempt list { "docs/specs/trickster.md": 800 }) and returns the list of
// problems, empty when the file is fine. The pre-commit hook runs it on the staged files after the secret scan.
// #760 (docs/specs/lint-settings.md): both checks are the project's `lint` settings, off by default; migration `to: 10`.
// Choice of these tests (not fixed by the spec): a problem is a string naming the file and the limit.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { project, saveCopy, gitIn, tryGit, minimalConfig, ROOT } = require("../helpers/project");

const T = { timeout: 120000 };
const lines = (count) => `${Array.from({ length: count }, (_, at) => `// line ${at + 1}`).join("\n")}\n`;
const spec = (count) => `<!-- template: spec -->\n# A spec\n${lines(count - 2)}`.replace(/\n$/, "\n");
const lintFile = () => { const lint = require(path.join(ROOT, "scripts", "checks", "cheap-gates.js")).lintFile; assert.equal(typeof lint, "function", "cheap-gates.js exports lintFile"); return lint; };
const ON = { maxLines: 260, specMarker: true };
const problems = (file, text, lint = ON) => [].concat(lintFile()(file, text, lint) || []);

test("lintFile: a .js file of 260 lines is fine, 261 is refused naming the file and 260", () => {
  assert.deepEqual(problems("scripts/a.js", lines(260)), []);
  const bad = problems("scripts/a.js", lines(261));
  assert.equal(bad.length, 1);
  assert.match(bad[0], /scripts\/a\.js.*260/);
});

test("lintFile: a .md file is held to 260 lines too", () => {
  assert.deepEqual(problems("rules/a.md", lines(260)), []);
  assert.equal(problems("rules/a.md", lines(261)).length, 1);
});

test("lintFile: docs/specs/trickster.md is exempt up to 800 lines, 801 fails", () => {
  const big = (count) => `<!-- template: spec -->\n${lines(count - 1)}`;
  assert.equal(big(800).split("\n").length - 1, 800);
  assert.deepEqual(problems("docs/specs/trickster.md", big(800)), []);
  assert.equal(problems("docs/specs/trickster.md", big(801)).length, 1);
});

test("lintFile: a docs/specs/*.md file without the doc template marker is refused", () => {
  assert.deepEqual(problems("docs/specs/a.md", spec(20)), []);
  const bad = problems("docs/specs/a.md", "# A spec with no marker\nbody\n");
  assert.equal(bad.length, 1);
  assert.match(bad[0], /template/);
});

test("lintFile: a file that is neither .js nor .md is not counted", () => {
  assert.deepEqual(problems("data/a.json", lines(400)), []);
});

/** A project with the git safety hooks installed (no hooks of its own), on feature/x */
async function hooked(t, lint = ON) {
  const p = project(t, { config: minimalConfig(lint ? { lint } : {}) });
  saveCopy(p.main);
  assert.equal(await require("../../scripts/lib/git-hooks").installGitHooks(p.wt, { out: () => {} }), true);
  p.stage = (name, text) => { fs.writeFileSync(path.join(p.wt, name), text); gitIn(p.wt, "add", name); };
  p.commit = (message) => tryGit(p.wt, "commit", "-q", "-m", message);
  return p;
}

test("pre-commit refuses a staged 261-line .js file naming the limit, and lets a 260-line one through", T, async (t) => {
  const p = await hooked(t);
  p.stage("long é.js", lines(261));
  const refused = p.commit("long");
  assert.notEqual(refused.status, 0, refused.stdout);
  assert.match(refused.stderr, /long é\.js.*260/);
  p.stage("long é.js", lines(260));
  const done = p.commit("fits");
  assert.equal(done.status, 0, done.stderr);
});

test("pre-commit lints only the staged files: a long file already committed is not counted", T, async (t) => {
  const p = await hooked(t);
  fs.writeFileSync(path.join(p.wt, "old.js"), lines(300)); // never staged
  p.stage("small.js", lines(5));
  const done = p.commit("small");
  assert.equal(done.status, 0, done.stderr);
});

test("the secret scan still runs first and refuses, before the lint", T, async (t) => {
  const p = await hooked(t);
  p.stage("both.js", `${lines(300)}const token = "ghp_${"a".repeat(36)}";\n`);
  const refused = p.commit("both");
  assert.notEqual(refused.status, 0);
  assert.match(refused.stderr, /check-secrets/);
  assert.doesNotMatch(refused.stderr, /260/, "the lint is not reached");
});

test("lintFile (#638): the root CHANGELOG.md has no line limit; docs/notes.md and docs/CHANGELOG.md keep 260", () => {
  assert.deepEqual(problems("CHANGELOG.md", lines(400)), []);
  assert.equal(problems("docs/notes.md", lines(400)).length, 1);
  assert.equal(problems("docs/CHANGELOG.md", lines(400)).length, 1);
});

test("lintFile (#760): with no lint settings, or both off, a long file and an unmarked spec have no problem", () => {
  for (const lint of [undefined, { maxLines: 0, specMarker: false }]) {
    assert.deepEqual([].concat(lintFile()("scripts/a.js", lines(900), lint) || []), []);
    assert.deepEqual([].concat(lintFile()("docs/specs/a.md", lines(900), lint) || []), []);
  }
});

test("lintFile (#760): maxLines alone checks the length at its own number, never the mark", () => {
  const bad = problems("docs/specs/a.md", lines(41), { maxLines: 40, specMarker: false });
  assert.equal(bad.length, 1);
  assert.match(bad[0], /41 lines \(limit 40\)/);
});

test("lintFile (#760): specMarker alone checks the mark, never the length", () => {
  const bad = problems("docs/specs/a.md", lines(900), { maxLines: 0, specMarker: true });
  assert.equal(bad.length, 1);
  assert.match(bad[0], /marker/);
});

const config = () => require(path.join(ROOT, "scripts", "lib", "config.js"));
const raw = (extra) => ({ version: 10, trickster: "1.0.0", ...extra });

test("config (#760): both lint settings are off by default, and one set keeps the other off", () => {
  assert.deepEqual(config().withDefaults(raw()).lint, { maxLines: 0, specMarker: false });
  assert.deepEqual(config().withDefaults(raw({ lint: { maxLines: 300 } })).lint, { maxLines: 300, specMarker: false });
  assert.deepEqual(config().validateConfig(raw({ lint: ON })), []);
});

test("config (#760): a bad lint value or an unknown lint key is refused naming its key", () => {
  for (const [key, value] of [["maxLines", -1], ["maxLines", "260"], ["specMarker", "yes"], ["other", true]]) {
    const errors = config().validateConfig(raw({ lint: { [key]: value } }));
    assert.ok(errors.some((line) => line.startsWith(`lint.${key}:`)), `${key} ${value}: ${errors}`);
  }
});

const step10 = () => { const step = require(path.join(ROOT, "scripts", "lib", "migrations.js")).MIGRATIONS.find((one) => one.to === 10); assert.ok(step, "MIGRATIONS has no step `to: 10`"); return step; };
const noticeOf = (old) => (typeof step10().notice === "function" ? step10().notice(old) : step10().notice);
const OLD = () => ({ version: 9, trickster: "1.0.0", prGate: { requiredChecks: ["x"] } });

test("migration to 10 (#760): the format is at least 10 and the step turns nothing on: the config's keys stay as they are", () => {
  assert.ok(config().FORMAT >= 10);
  assert.deepEqual(step10().config(OLD()), OLD());
  assert.deepEqual(config().parseConfig(JSON.stringify(OLD())).lint, { maxLines: 0, specMarker: false });
});

test("migration to 10 (#760): the notice names both keys and the old limit; a config with lint gets none", () => {
  for (const words of [/lint\.maxLines/, /lint\.specMarker/, /260/]) assert.match(noticeOf(OLD()), words);
  assert.equal(noticeOf({ ...OLD(), lint: ON }), null);
});

test("pre-commit (#760): a project with no lint settings commits a long file and an unmarked spec", T, async (t) => {
  const p = await hooked(t, null);
  fs.mkdirSync(path.join(p.wt, "docs", "specs"), { recursive: true });
  p.stage("long.js", lines(400));
  p.stage("docs/specs/a.md", "# A spec with no marker\n");
  const done = p.commit("long");
  assert.equal(done.status, 0, done.stderr);
});
