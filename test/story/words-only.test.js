// #973 (docs/features/reviews-and-building.md, value 7; journey words-only): a confirmed `Words:` line stands in for target pictures,
// and ship and merge prove that only those words changed. Real CLI, temp projects, fake gh.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { project, minimalConfig, templateSet, gitIn, ROOT } = require("../helpers/project");
const { shipping, openPr, put } = require("../helpers/ship");
const { commitSpec } = require("../helpers/probe-spec");

const T = { timeout: 300000 };
const tpls = templateSet();
test.after(() => { try { tpls.check(); } finally { tpls.dispose(); } });
const WORDS = 'Words: "Save" → "Store"; "Total" → "Sum" (owner confirmed)';
const output = (run) => `${run.stdout}\n${run.stderr}`;

// ---------- brief and ready check

/** story #1 with a screen card (web/board.html) whose spec docs/specs/board.md carries `line` */
function briefing(t, line, { onBase = false } = {}) {
  const { main, dir } = project(t, { config: minimalConfig({ ui: { lookStep: false } }) });
  const story = (...args) => spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "story", ...args], { cwd: main, encoding: "utf8", windowsHide: true, timeout: 60000 });
  put(main, "docs/specs/board.md", `# Board\n\nFeature: new words.\n\n${line}\n`);
  if (onBase) { gitIn(main, "add", "--", "docs/specs/board.md"); gitIn(main, "commit", "-qm", "base: another story's spec"); }
  const card = require("../helpers/card").smallCard({ files: ["web/board.html"], check: "`test/board.test.js`", know: [["Spec", "`docs/specs/board.md`: the words"]] });
  fs.writeFileSync(path.join(dir, "card.md"), `${card}\n`);
  assert.equal(story("add", "Board words", "--kind", "feature").status, 0);
  commitSpec({ dir, main }, 1, { branch: "feature/a-1-board" });
  assert.equal(story("fact", "1", "tests-written", "--force", "test setup: no tool wrote it", "--by", "test-writer", "--data", JSON.stringify({ branch: "feature/a-1-board", commit: "abc1234", failing: 2 })).status, 0);
  const saved = story("card", "save", "1", path.join(dir, "card.md"));
  assert.equal(saved.status, 0, saved.stderr);
  return () => story("card", "brief", "1");
}

test("an unconfirmed Words line opens no brief", T, (t) => {
  const run = briefing(t, WORDS.replace(" (owner confirmed)", ""))();
  assert.equal(run.status, 1, run.stdout);
  assert.match(run.stderr, /screen change without an owner-confirmed target picture/);
});

test("a confirmed Words line opens the brief without a picture", T, (t) => {
  const run = briefing(t, WORDS)();
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /Job card on story #1/);
});

test("a Words line of a spec already on the base that is not this story's is unproven: no brief", T, (t) => {
  const run = briefing(t, WORDS, { onBase: true })();
  assert.equal(run.status, 1, run.stdout);
  assert.match(run.stderr, /board\.md: .*unproven/);
});

test("the ready check takes a confirmed Words line in place of Targets", T, (t) => {
  const { main } = project(t);
  const { check } = require("../../scripts/story/ready-check");
  const config = require("../../scripts/lib/config").withDefaults({ ui: { files: ["web/**"] } });
  const stops = (line) => check({ root: main, config }, { text: `# Board\n\n${line}\n`, parts: "| Part | One concern | Build items |\n|---|---|---|\n| A | words | 1 |", touches: "- `web/board.html`", branch: "main" }).stops;
  assert.match(stops("No line").join("\n"), /Targets/, "fixture: a screen spec without a line is stopped");
  assert.deepEqual(stops(WORDS), []);
});

// ---------- ship and merge prove the words

const PAGE = '<h1>Cart</h1>\n<p class="note">Total</p>\n<button class="main">Save</button>\n';
const NEW = PAGE.replace("Save", "Store").replace("Total", "Sum");
const STYLE = 'a::after { content: "Save"; }\n';

/** story #1 (a fix) on feature/x: its tests-first commit and fact done, then `files` changed on the screen */
function screen(t, files) {
  const p = shipping(t, { template: tpls, ui: { files: ["page/**"] } });
  put(p.wt, "page/index.html", PAGE);
  put(p.wt, "page/style.css", STYLE);
  put(p.wt, "docs/specs/words.md", `# Words (story #1)\n\n${WORDS}\n`);
  gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", "base: a page");
  p.git("reset", "--hard", "feature/x"); p.git("push", "-q", "origin", "main");
  const added = p.run("story", ["add", "New words", "--kind", "fix", "--branch", "feature/x"]);
  assert.equal(added.status, 0, output(added));
  const red = p.commit("test/words.test.js", "// the new words\n", "Tests first: words (failing)");
  fs.appendFileSync(path.join(p.state, "facts.jsonl"), `${JSON.stringify({ ts: new Date().toISOString(), story: 1, kind: "tests-written", by: "test-writer", data: { branch: "feature/x", commit: red, failing: 1 } })}\n`);
  p.change = (next) => { for (const [file, text] of Object.entries(next)) put(p.wt, file, text); gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", "words"); };
  p.change(files);
  p.ship = () => p.run("ship", [...p.args, "--story", "1"]);
  p.pushed = () => gitIn(p.dir, "--git-dir", p.remote, "branch", "--list", "feature/x").trim() !== "";
  return p;
}
const notWords = (where) => new RegExp(`not only words: ${where}.*a layout, colour or new part needs a target picture`);

for (const [name, files, where] of [
  ["a stylesheet", { "page/index.html": NEW, "page/style.css": STYLE.replace("Save", "Store") }, "page/style\\.css:1"],
  ["an extra line", { "page/index.html": `${NEW}<hr>\n` }, "page/index\\.html:4"],
  ["a binary screen file", { "page/index.html": NEW, "page/logo.png": "\0PNG\0" }, "page/logo\\.png:1"],
  ["a changed class name", { "page/index.html": NEW.replace('class="main"', 'class="big"') }, "page/index\\.html:3"],
]) test(`ship refuses ${name}, naming file and line, nothing pushed`, T, (t) => {
  const p = screen(t, files);
  const run = p.ship();
  assert.notEqual(run.status, 0, output(run));
  assert.match(output(run), notWords(where));
  assert.equal(p.pushed(), false);
});

test("confirmed words ship; merge passes them and refuses a later change that is more than words", T, (t) => {
  const p = screen(t, { "page/index.html": NEW });
  const shipped = p.ship();
  assert.equal(shipped.status, 0, output(shipped));

  p.change({ "page/index.html": NEW.replace('class="note"', 'class="loud"') });
  openPr(p);
  const refused = p.run("merge", ["1"]);
  assert.notEqual(refused.status, 0, output(refused));
  assert.match(refused.stderr, notWords("page/index\\.html:2"));

  p.change({ "page/index.html": NEW });
  openPr(p);
  const merged = p.run("merge", ["1"]);
  assert.equal(merged.status, 0, output(merged));
});
