// #1273 value 13 (docs/specs/first-try.md, journey part-files, Test plan 13 and 14): with a `## Parts` table the start check
// compares only the card's files; at ship and at the builder's end check a later part's file another story holds still stops.
// Story #1 is the branch feature/x with the spec (on the base) listing both parts' files; the other stories hold them.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { parallel, put } = require("../helpers/parallel-builds");
const { gitIn } = require("../helpers/project");
const { setStory } = require("../../scripts/story/stories");

const SPEC = ["<!-- template: spec v4 -->", "# Spec: the cart in parts (#1)", "", "## Touches", "", "- `A/a.txt`", "- `A/b.txt`", "- `docs/features/b.md`", "- `docs/b.md`", "- `docs/z.js`", "",
  "## Parts", "", "| Part | One concern | Build items |", "|---|---|---|", "| A | The first | 1 |", "| B | The second | 1 |", ""].join("\n");
const OTHER = "feature/a-2-other";
const PAGE = "docs/features/b.md";
const lines = (count) => Array.from({ length: count }, (_, at) => `line ${at + 1}\n`).join("");

/** story #1 on feature/x, its spec with Parts committed on main and pushed */
function parts(t, extra = {}) {
  const p = parallel(t, extra);
  put(path.join(p.main, "docs", "specs", "cart-é.md"), SPEC);
  put(path.join(p.main, PAGE), lines(20));
  p.git("add", "-A");
  p.git("commit", "-qm", "spec of story 1");
  p.git("push", "-q", "origin", "main");
  gitIn(p.wt, "merge", "-q", "--ff-only", "main");
  p.story({ branch: "feature/x", tree: false });
  p.ship = () => p.run("ship", [...p.args, "--story", "1"]);
  return p;
}
const saved = (p, ...files) => {
  const run = p.save(1, ...files);
  assert.equal(run.status, 0, p.say(run));
};

test("part A's card is saved while another story holds part B's file; part B's card is refused", { timeout: 240000 }, (t) => {
  const p = parts(t);
  p.story({ files: ["A/b.txt"], branch: OTHER, tree: false });
  saved(p, "A/a.txt");
  const later = p.save(1, "A/b.txt");
  assert.equal(later.status, 1, p.say(later));
  assert.match(later.stderr, /refused: [^\n]*\(#2\) declares A\/b\.txt/);
});

test("ship and end check stop on a later part's file another story declares, saying to add it to the card", { timeout: 240000 }, (t) => {
  const p = parts(t);
  saved(p, "A/a.txt");
  p.story({ files: ["A/b.txt"], branch: OTHER, tree: false });
  p.commit("A/b.txt", "changed by story 1\n");
  const stop = /Undeclared change: A\/b\.txt is declared by #2[^\n]*add it to the card and save it again/;
  const shipped = p.ship();
  assert.equal(shipped.status, 2, p.say(shipped));
  assert.match(shipped.stderr, stop);
  const checked = p.run("check", ["--no-post", "--story", "1"]);
  assert.equal(checked.status, 1, p.say(checked));
  assert.match(p.say(checked), stop);
});

test("ship stops on a later part's file another story only changed, never declared", { timeout: 240000 }, (t) => {
  const p = parts(t);
  saved(p, "A/a.txt");
  p.story({ branch: OTHER, changed: { "A/b.txt": "changed by story 2\n" } });
  p.commit("A/b.txt", "changed by story 1\n");
  const run = p.ship();
  assert.equal(run.status, 2, p.say(run));
  assert.match(run.stderr, /Undeclared change: A\/b\.txt/);
});

test("ship stops on a later part's text file although a trial merge is clean", { timeout: 240000 }, (t) => {
  const p = parts(t, { work: { profiles: { normal: { shortLines: 100 } } } });
  saved(p, "A/a.txt");
  p.story({ files: ["docs/b.md"], branch: OTHER, tree: false });
  p.commit("docs/b.md", "changed by story 1\n");
  const run = p.ship();
  assert.equal(run.status, 2, p.say(run));
  assert.match(run.stderr, /Undeclared change: docs\/b\.md is declared by #2/);
  assert.doesNotMatch(p.say(run), /trial merge of \S+ is clean/);
});

// #1408 (docs/specs/ship-false-stops.md): an area page passes a clean trial merge although the own spec lists it
for (const [word, files, changed] of [
  ["declared", [PAGE], { "D/theirs.txt": "story 2\n" }],
  ["changed", undefined, { [PAGE]: `${lines(19)}theirs\n` }],
]) test(`a later part's area page the other story ${word} warns "${word} by" and ships`, { timeout: 120000 }, (t) => {
  const p = parts(t);
  saved(p, "A/a.txt");
  p.story({ files, branch: OTHER, changed });
  p.commit(PAGE, `mine\n${lines(20).slice(lines(1).length)}`);
  const run = p.ship();
  assert.equal(run.status, 0, p.say(run));
  assert.ok(run.stderr.includes(`Warning: Undeclared change: ${PAGE} is ${word} by #2; a trial merge of ${OTHER} is clean`), p.say(run));
});

test("refused: a fix changes a code file of its own later part although a trial merge is clean", { timeout: 120000 }, (t) => {
  const p = parts(t);
  saved(p, "A/a.txt");
  // a fix's card save wants a ready spec: it becomes one afterwards
  p.store.change((list) => setStory(list, 1, { kind: "fix" }));
  assert.equal(p.store.read().items[0].kind, "fix");
  p.story({ files: ["A/b.txt"], branch: OTHER, changed: { "D/theirs.txt": "story 2\n" } });
  p.commit("A/b.txt", "changed by story 1\n");
  const run = p.ship();
  assert.equal(run.status, 2, p.say(run));
  assert.match(run.stderr, /Undeclared change: A\/b\.txt is declared by #2/);
});

test("refused: one claim over a later part's area page and code file names the code file", { timeout: 120000 }, (t) => {
  const p = parts(t);
  saved(p, "A/a.txt");
  p.store.change((list) => setStory(list, 1, { kind: "fix" }));
  p.story({ files: ["docs/**"], branch: OTHER, changed: { "D/theirs.txt": "story 2\n" } });
  p.commit(PAGE, `mine\n${lines(20).slice(lines(1).length)}`);
  p.commit("docs/z.js", "changed by story 1\n");
  const run = p.ship();
  assert.equal(run.status, 2, p.say(run));
  assert.match(run.stderr, /Undeclared change: docs\/z\.js is declared by #2/);
  assert.ok(run.stderr.includes(`Warning: Undeclared change: ${PAGE} is declared by #2`), p.say(run));
});

test("an earlier card's file stays claimed when another story starts; with no card the whole spec counts", { timeout: 240000 }, (t) => {
  const p = parts(t);
  p.commit("D/built.js", "code\n"); // #1367: with nothing built, story 1 would only warn
  p.story();
  const before = p.save(2, "A/b.txt");
  assert.equal(before.status, 1, p.say(before));
  saved(p, "C/extra.txt");
  saved(p, "A/a.txt");
  const run = p.save(2, "C/extra.txt");
  assert.equal(run.status, 1, p.say(run));
  assert.match(run.stderr, /refused: [^\n]*\(#1\) declares C\/extra\.txt/);
});

test("after card A then card B, a ship with card A's file passes although another story holds it", { timeout: 240000 }, (t) => {
  const p = parts(t);
  saved(p, "C/extra.txt");
  saved(p, "A/a.txt");
  p.story({ files: ["C/extra.txt"], branch: OTHER, tree: false });
  p.commit("C/extra.txt", "changed by story 1\n");
  const run = p.ship();
  assert.equal(run.status, 0, p.say(run));
});

test("ship passes a later part's file that only a story on this story's own branch holds", { timeout: 240000 }, (t) => {
  const p = parts(t);
  saved(p, "A/a.txt");
  p.story({ branch: "feature/x", tree: false });
  p.commit("A/b.txt", "changed by story 1\n");
  const run = p.ship();
  assert.equal(run.status, 0, p.say(run));
});

test("without a Parts table a corrected card frees the earlier card's file, for another start and at ship", { timeout: 240000 }, (t) => {
  const p = parallel(t);
  p.story({ branch: "feature/x", tree: false });
  p.ship = () => p.run("ship", [...p.args, "--story", "1"]);
  saved(p, "C/extra.txt");
  saved(p, "A/a.txt");
  p.story({ branch: OTHER, tree: false });
  const other = p.save(2, "C/extra.txt");
  assert.equal(other.status, 0, p.say(other));
  p.commit("C/extra.txt", "changed by story 1\n");
  const run = p.ship();
  assert.equal(run.status, 2, p.say(run));
  assert.match(run.stderr, /Undeclared change: C\/extra\.txt is declared by #2/);
});
