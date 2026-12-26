// #906 part 1 (docs/specs/docs-structure.md, Spec values 1, 2, 6 and 10; Test plan: journey docs-fold-off and the Covers rules).
// The interface these tests fix is written at the top of test/docs/docs-structure.test.js (pages.js readPage, pagesOf, coveringPages;
// fold.js foldList). Choices of this file (the spec leaves them open):
//   foldList's `mode` is the knob `work.profiles.<default>.docs.fold` (on | ask | off), read from trickster.config.json of the root;
//   `off`: mode "off", fold, kept, changed all empty, proposal null, nothing else read;
//   no page and fewer than 5 specs whose stories are all merged: proposal null; 5 or more: proposal { kind: "pages", specs: 5 };
//   `ask`: the same lists as `on`, mode "ask" (the docs PR waits for the owner's yes: the caller reads the mode);
//   docsOf(work).fold of scripts/lib/config-work.js is the knob's default "on"; validateConfig refuses another value.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { ROOT, minimalConfig, gitIn, copyTree } = require("../helpers/project");

const lib = (...parts) => require(path.join(ROOT, ...parts));
const removeQuietly = (dir) => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } };
const PAGE = "# Ship\nCovers: scripts/ship/, scripts/merge/*.js\n\n## What it does\nx\n\n## Folded specs\n";

test("Covers: a folder and a pattern, on line 2, with Windows line ends too", () => {
  const { readPage } = lib("scripts", "docs", "pages.js");
  for (const text of [PAGE, PAGE.replace(/\n/g, "\r\n")]) {
    const page = readPage("docs/features/ship.md", text);
    assert.deepEqual(page.covers, ["scripts/ship/", "scripts/merge/*.js"]);
    assert.deepEqual(page.problems, []);
  }
});

test("pagesOf reads every docs/features page; two pages may cover one file; a folder never covers a longer name", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster é pages "));
  t.after(() => removeQuietly(dir));
  fs.mkdirSync(path.join(dir, "docs", "features"), { recursive: true });
  fs.writeFileSync(path.join(dir, "docs", "features", "ship.md"), PAGE);
  fs.writeFileSync(path.join(dir, "docs", "features", "merge.md"), "# Merge\nCovers: scripts/merge/\n");
  fs.writeFileSync(path.join(dir, "docs", "features", "notes.txt"), "not a page");
  const { pagesOf, coveringPages } = lib("scripts", "docs", "pages.js");
  const pages = pagesOf(dir);
  assert.deepEqual(pages.map((one) => one.file).sort(), ["docs/features/merge.md", "docs/features/ship.md"]);
  assert.deepEqual(coveringPages(pages, "scripts/merge/run.js"), ["docs/features/merge.md", "docs/features/ship.md"]);
  assert.deepEqual(coveringPages(pages, "scripts/ship/deep/x.md"), ["docs/features/ship.md"]);
  assert.deepEqual(coveringPages(pages, "scripts/shipping/x.js"), []);
  assert.deepEqual(coveringPages(pages, "scripts/merge/sub/run.md"), ["docs/features/merge.md"]);
});

test("coveringPages takes a Windows path as the same file", () => {
  const { readPage, coveringPages } = lib("scripts", "docs", "pages.js");
  assert.deepEqual(coveringPages([readPage("docs/features/ship.md", PAGE)], "scripts\\ship\\a.js"), ["docs/features/ship.md"]);
});

test("Folded specs: each line gives the spec, its stories and the commit; Windows line ends too", () => {
  const { readPage } = lib("scripts", "docs", "pages.js");
  const text = `${PAGE}docs/specs/old.md (#12, #13) 3f2a9c1d\ndocs/specs/one.md (#7) abcdef0\n`;
  for (const one of [text, text.replace(/\n/g, "\r\n")]) {
    const page = readPage("docs/features/ship.md", one);
    assert.deepEqual(page.folded, [{ spec: "docs/specs/old.md", ids: [12, 13], commit: "3f2a9c1d" }, { spec: "docs/specs/one.md", ids: [7], commit: "abcdef0" }]);
    assert.deepEqual(page.problems, []);
  }
});

test("a page without a Covers line, or with it on line 4, is named in problems and covers nothing, never thrown", () => {
  const { readPage, coveringPages } = lib("scripts", "docs", "pages.js");
  for (const text of ["# Lonely\n\n## What it does\nx\n", "# Late\n\n\nCovers: scripts/ship/\n", ""]) {
    const page = readPage("docs/features/x.md", text);
    assert.deepEqual(page.covers, []);
    assert.equal(page.problems.length, 1);
    assert.match(page.problems[0], /docs\/features\/x\.md/);
    assert.match(page.problems[0], /Covers/);
    assert.deepEqual(coveringPages([page], "scripts/ship/a.js"), []);
  }
});

test("a broken Folded specs line is named; the good lines around it are still read", () => {
  const { readPage } = lib("scripts", "docs", "pages.js");
  const page = readPage("docs/features/ship.md", `${PAGE}docs/specs/a.md (#1) aaa1111\ndocs/specs/bad.md (#x) zz\ndocs/specs/b.md (#2) bbb2222\n`);
  assert.deepEqual(page.folded.map((one) => one.spec), ["docs/specs/a.md", "docs/specs/b.md"]);
  assert.equal(page.problems.length, 1);
  assert.match(page.problems[0], /docs\/specs\/bad\.md \(#x\) zz/);
});

test("module-note has the sections of a living page, in order, and the rule file says so", () => {
  const { TEMPLATES } = lib("scripts", "audit", "doc-templates.js");
  assert.deepEqual(TEMPLATES["module-note"], ["What it does", "Agreed values", "Settings", "Data", "Why it is so", "Tests", "Folded specs"]);
  const rule = fs.readFileSync(path.join(ROOT, "rules", "doc-templates.md"), "utf8").replace(/\s+/g, " ");
  for (const name of ["Agreed values", "Why it is so", "Folded specs"]) assert.ok(rule.includes(name), `rules/doc-templates.md names ${name}`);
});

test("a job whose files are pages counts as prompts, not code", () => {
  const kinds = lib("scripts", "codex", "kinds.js");
  assert.ok(kinds.DEFAULT_PROMPTS.includes("docs/features"));
  const one = kinds.kindOf("# Card\n\n## Files\n- docs/features/ship.md\n", { version: 1 }, ROOT);
  assert.equal(one.kind, "prompts");
});

// ---- the knob (value 10) ----
const WORK = (fold) => ({ work: { profiles: { normal: { docs: { fold } } } } });

test("config: docs.fold is on by default; on, ask and off are valid; another value is refused naming the key", () => {
  const { docsOf } = lib("scripts", "lib", "config-work.js");
  const { validateConfig } = lib("scripts", "lib", "config.js");
  assert.equal(docsOf({}).fold, "on");
  assert.equal(docsOf(WORK("off").work).fold, "off");
  const base = { version: lib("scripts", "lib", "config.js").FORMAT, trickster: require("../helpers/project").PIN };
  for (const value of ["on", "ask", "off"]) assert.deepEqual(validateConfig({ ...base, ...WORK(value) }), []);
  const bad = validateConfig({ ...base, ...WORK("maybe") });
  assert.ok(bad.some((line) => line.startsWith("work.profiles.normal.docs.fold")), bad.join(" | "));
});

// ---- docs-fold-off: one sample repository with 4 merged specs and no page; a copy per test ----
const MERGED = (n) => Array.from({ length: n }, (_, at) => ({ id: at + 1, merged: true }));
let built = null;
function sample() {
  if (built) return built;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster é fold off "));
  const main = path.join(dir, "my project");
  fs.mkdirSync(main);
  const g = (...args) => gitIn(main, ...args);
  g("init", "-q", "-b", "main");
  for (const [key, value] of [["user.email", "t@example.com"], ["user.name", "t"], ["commit.gpgsign", "false"], ["core.autocrlf", "false"], ["maintenance.auto", "false"]]) g("config", key, value);
  fs.mkdirSync(path.join(main, "docs", "specs"), { recursive: true });
  for (let n = 1; n <= 4; n += 1) fs.writeFileSync(path.join(main, "docs", "specs", `s${n}.md`), `# Spec ${n} (story #${n})\n\n## Touches\n\n\`scripts/s${n}.js\`\n`);
  g("add", "-A"); g("commit", "-q", "-m", "start");
  built = { dir, main };
  return built;
}
test.after(() => { if (built) removeQuietly(built.dir); });
/** a copy of the sample with `specs` merged specs and the docs.fold value in its config */
function project(t, { specs = 4, fold } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster é fold off copy "));
  t.after(() => removeQuietly(dir));
  const root = path.join(dir, "my project");
  copyTree(sample().main, root);
  if (specs === 5) fs.writeFileSync(path.join(root, "docs", "specs", "s5.md"), "# Spec 5 (story #5)\n\n## Touches\n\n`scripts/s5.js`\n");
  const extra = fold ? WORK(fold) : {};
  fs.writeFileSync(path.join(root, "trickster.config.json"), minimalConfig({ project: { name: "x", owner: "t", brief: "A shop." }, branches: { base: "main" }, ...extra }));
  gitIn(root, "add", "-A"); gitIn(root, "commit", "-q", "-m", "setup");
  return root;
}
const run = (root, n) => lib("scripts", "docs", "fold.js").foldList(root, { base: "main", stories: MERGED(n), branches: [] });

test("off: an empty list and nothing proposed, even with 5 merged specs", { timeout: 120000 }, (t) => {
  const out = run(project(t, { specs: 5, fold: "off" }), 5);
  assert.equal(out.mode, "off");
  assert.deepEqual([out.fold, out.kept, out.changed, out.proposal], [[], [], [], null]);
});

test("a project with no page and 4 merged specs: nothing is proposed", { timeout: 120000 }, (t) => {
  const out = run(project(t), 4);
  assert.equal(out.mode, "on");
  assert.deepEqual([out.fold, out.proposal], [[], null]);
});

test("a project with no page and 5 merged specs: one proposal of pages, no spec folded", { timeout: 120000 }, (t) => {
  const out = run(project(t, { specs: 5 }), 5);
  assert.deepEqual(out.proposal, { kind: "pages", specs: 5 });
  assert.deepEqual(out.fold, []);
});

test("ask keeps the proposal and says so in the mode", { timeout: 120000 }, (t) => {
  const out = run(project(t, { specs: 5, fold: "ask" }), 5);
  assert.equal(out.mode, "ask");
  assert.deepEqual(out.proposal, { kind: "pages", specs: 5 });
});

// #1306 (docs/specs/area-specs.md, Spec value 3): areaLines(root, files) -> one `Area page: <file>` line per page covering a file
test("areaLines names each page once: a server file of Covers:, Windows separators; nothing for other files or a plain note", { timeout: 120000 }, (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster é area lines "));
  t.after(() => removeQuietly(dir));
  fs.mkdirSync(path.join(dir, "docs", "features"), { recursive: true });
  fs.writeFileSync(path.join(dir, "docs", "features", "board.md"), "<!-- template: module-note -->\nCovers: dashboard-src/board/, scripts/dashboard/data.js\n# Board\n");
  fs.writeFileSync(path.join(dir, "docs", "features", "notes.md"), "# Notes\nscripts/dashboard/rows.js\n");
  const { areaLines } = lib("scripts", "docs", "pages.js");
  assert.deepEqual(areaLines(dir, ["scripts\\dashboard\\data.js", "dashboard-src\\board\\a.js"]), ["Area page: docs/features/board.md"]);
  assert.deepEqual(areaLines(dir, ["scripts/dashboard/rows.js"]), []);
});

test("area check: without a page no git is asked; a page deleted by the branch still is (#1306)", (t) => {
  const { areaGreen } = require("../../scripts/lanes/plan");
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "area é ü "));
  t.after(() => { try { fs.rmSync(root, { recursive: true, force: true }); } catch { /* left in temp */ } });
  fs.mkdirSync(path.join(root, "docs", "features"), { recursive: true });
  fs.writeFileSync(path.join(root, "docs", "features", "plain.md"), "# A plain note\n");
  assert.equal(areaGreen(root, { base: "main", config: {}, files: ["src/a.js"] }), true); // no repository here: any git call would throw
  assert.throws(() => areaGreen(root, { base: "main", config: {}, files: ["docs/features/gone.md"] }));
});
