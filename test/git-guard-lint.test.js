// #438 Fix 5 (docs/specs/workflow-simplify-part2.md, "Text and doc lint run in pre-commit"): `lintFile(file, text)` in
// scripts/checks/cheap-gates.js is the one source of the text and doc lint (260 lines for `.js` and `.md`; the doc
// template marker for docs/specs/*.md; the exempt list { "docs/specs/trickster.md": 800 }) and returns the list of
// problems, empty when the file is fine. The pre-commit hook runs it on the staged files after the secret scan.
// Choice of these tests (not fixed by the spec): a problem is a string naming the file and the limit.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { project, saveCopy, gitIn, tryGit, ROOT } = require("./helpers/project");

const T = { timeout: 120000 };
const lines = (count) => `${Array.from({ length: count }, (_, at) => `// line ${at + 1}`).join("\n")}\n`;
const spec = (count) => `<!-- template: spec -->\n# A spec\n${lines(count - 2)}`.replace(/\n$/, "\n");
const lintFile = () => { const lint = require(path.join(ROOT, "scripts", "checks", "cheap-gates.js")).lintFile; assert.equal(typeof lint, "function", "cheap-gates.js exports lintFile"); return lint; };
const problems = (file, text) => [].concat(lintFile()(file, text) || []);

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
async function hooked(t) {
  const p = project(t);
  saveCopy(p.main);
  assert.equal(await require("../scripts/lib/git-hooks").installGitHooks(p.wt, { out: () => {} }), true);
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
