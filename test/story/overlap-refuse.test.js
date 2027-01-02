// Story #742 (docs/specs/parallel-builds.md, Test plan rows 1, 2, 3, 13): the start check of `story card save` and
// `story card brief` refuses a file another in-flight story declares (planner.overlap default "refuse"), names the
// `story put` offer, and follows planner.overlapGranularity, planner.overlap=warn and planner.groupSmall. Each row fails
// today because the check only warns (exit 0) and the planner.* keys are unknown to the config schema.
const test = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { parallel } = require("../helpers/parallel-builds");
const { cardText } = require("../helpers/planner-specs");
const Cards = require("../../scripts/story/cards");

const T = { timeout: 120000 };
/** story #1 declares `files`; story #2 is the one that starts. Story 1 has a branch: in flight = an open story with a branch */
function pair(t, extra, ...files) {
  const p = parallel(t, extra);
  p.story({ files, branch: "feature/a-1-first", tree: false });
  p.story();
  return p;
}
const REFUSED = (file) => new RegExp(`refused: [^\\n]*\\(#1\\) declares ${file.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\nor fold [^\\n]*\\(#2\\) into [^\\n]*\\(#1\\): trickster story put 2 into 1`);

test("row 1: card save of a story whose file another story declares is refused (exit 1) naming story and file", { timeout: 120000 }, (t) => {
  const p = pair(t, {}, "src/shared-é.js", "src/own.js");
  const run = p.save(2, "src/shared-é.js");
  assert.equal(run.status, 1, p.say(run));
  assert.match(run.stderr, REFUSED("src/shared-é.js"));
  assert.equal(p.store.hasCard(2), false, "a refused start saves nothing");
});

test("row 1: card brief of the second story is refused the same way", { timeout: 120000 }, (t) => {
  const p = pair(t, {}, "src/a.js");
  Cards.saveCard(p.store.dir, 2, cardText("src/a.js"), { for: "either", now: Date.now() });
  const run = p.run("story", ["card", "brief", "2"]);
  assert.equal(run.status, 1, p.say(run));
  assert.match(run.stderr, REFUSED("src/a.js"));
});

test("row 1 (guard, passes today): a shared file (CHANGELOG.md) and disjoint files do not clash", { timeout: 120000 }, (t) => {
  const p = pair(t, {}, "CHANGELOG.md", "src/a.js");
  const run = p.save(2, "CHANGELOG.md", "src/b.js");
  assert.equal(run.status, 0, p.say(run));
  assert.doesNotMatch(p.say(run), /refused|Warning/);
});

test("row 2: planner.overlap=warn prints the same pair as a warning line and exits 0 (the key is unknown today)", { timeout: 120000 }, (t) => {
  const p = pair(t, { planner: { overlap: "warn" } }, "src/a.js");
  const run = p.save(2, "src/a.js");
  assert.equal(run.status, 0, p.say(run));
  assert.match(run.stderr, /[^\n]*\(#1\) declares src\/a\.js[\s\S]*fold [^\n]*\(#2\) into [^\n]*\(#1\): trickster story put 2 into 1/);
  assert.doesNotMatch(run.stderr, /^refused:/m);
});

test("row 3: overlapGranularity=folder clashes two different files of one folder (key unknown today)", { timeout: 120000 }, (t) => {
  const p = pair(t, { planner: { overlapGranularity: "folder" } }, "src/a.js");
  const run = p.save(2, "src/b.js");
  assert.equal(run.status, 1, p.say(run));
  assert.match(run.stderr, /refused: [^\n]*\(#1\) declares /);
});

test("row 3 (guard, passes today): granularity file (default) does not clash two files of one folder", { timeout: 120000 }, (t) => {
  const p = pair(t, {}, "src/a.js");
  const run = p.save(2, "src/b.js");
  assert.equal(run.status, 0, p.say(run));
});

test("row 3: under folder a root file clashes only with itself (key unknown today)", { timeout: 120000 }, (t) => {
  const p = pair(t, { planner: { overlapGranularity: "folder" } }, "notes.txt");
  const other = p.save(2, "other.txt");
  assert.equal(other.status, 0, p.say(other));
  p.story(); // story 3 starts on the same root file
  const same = p.save(3, "notes.txt");
  assert.equal(same.status, 1, p.say(same));
  assert.match(same.stderr, /refused: [^\n]*\(#1\) declares notes\.txt/);
});

test("row 13: planner.groupSmall=false refuses without the put offer (key unknown today)", { timeout: 120000 }, (t) => {
  const p = pair(t, { planner: { groupSmall: false } }, "src/a.js");
  const run = p.save(2, "src/a.js");
  assert.equal(run.status, 1, p.say(run));
  assert.match(run.stderr, /refused: [^\n]*\(#1\) declares src\/a\.js/);
  assert.doesNotMatch(run.stderr, /story put/);
});

test("guard (passes today): another story with only a saved card, no branch, is not in flight and does not refuse", { timeout: 120000 }, (t) => {
  const p = parallel(t);
  p.story({ files: ["src/a.js"] });
  p.story();
  const run = p.save(2, "src/a.js");
  assert.equal(run.status, 0, p.say(run));
  assert.doesNotMatch(p.say(run), /refused/);
});

// #888 (docs/specs/collect-overlap-gaps.md, rows 7-9): paths the other story says it stays out of are not files it changes.
const spec = (...lines) => [`<!-- template: ${require("../../scripts/audit/doc-templates").SPEC_MARKS.at(-1)} -->`, "# Spec: the other change (story #1)", "", "## Touches", "", ...lines, "", "## Test plan", "", "- none", ""].join("\n");
const SPEC_FILE = "docs/specs/other-é.md";
const BUILT = { "src/built.js": "code\n" }; // #1367: a story with nothing built refuses no one

test("row 7 (guard, passes today): a path under the other card's Don't touch row is not a declared file", { timeout: 120000 }, (t) => {
  const p = parallel(t);
  const card = require("../helpers/planner-specs").cardText("src/own.js").replace("`src/core/`", "`src/a.js`, `src/b.js`");
  p.story({ branch: "feature/a-1-first", tree: false });
  Cards.saveCard(p.store.dir, 1, card, { for: "either", now: Date.now() });
  p.story();
  const run = p.save(2, "src/a.js");
  assert.equal(run.status, 0, p.say(run));
  assert.doesNotMatch(p.say(run), /refused/);
  p.story();
  assert.match(p.save(3, "src/own.js").stderr, /refused: [^\n]*\(#1\) declares src\/own\.js/, "its Files still count");
});

test("row 8: a spec Touches line saying the change stays out of a file does not declare it; the other lines do", { timeout: 120000 }, (t) => {
  const p = parallel(t);
  p.story({ branch: "feature/a-1-first", changed: { ...BUILT, [SPEC_FILE]: spec("- `src/a.js`: the change stays out of this file", "- `src/b.js`") } });
  p.story();
  const free = p.save(2, "src/a.js");
  assert.equal(free.status, 0, p.say(free));
  assert.doesNotMatch(p.say(free), /refused/);
  p.story();
  const held = p.save(3, "src/b.js");
  assert.equal(held.status, 1, p.say(held));
  assert.match(held.stderr, /refused: [^\n]*\(#1\) declares src\/b\.js/);
});

test("row 9 (guard, passes today): a Touches line that does not say stays out still declares its file", { timeout: 120000 }, (t) => {
  const p = parallel(t);
  p.story({ branch: "feature/a-1-first", changed: { ...BUILT, [SPEC_FILE]: spec("- `src/a.js`: the change rewrites the reader") } });
  p.story();
  const run = p.save(2, "src/a.js");
  assert.equal(run.status, 1, p.say(run));
  assert.match(run.stderr, /refused: [^\n]*\(#1\) declares src\/a\.js/);
});

// #1534 (docs/specs/fix-round-1534.md): journeys root file and replace card.
const Overlap = require("../../scripts/story/overlap");

test("#1534 root file: a card naming only a shared file (README.md) is saved", T, (t) => {
  const p = parallel(t);
  p.story();
  const run = p.save(1, "README.md");
  assert.equal(run.status, 0, p.say(run));
  assert.match(run.stdout, /Card saved on/);
});

test("#1534 root file: a spec naming only a shared file counts as declaring", T, (t) => {
  const p = parallel(t);
  p.story({ branch: "feature/a-1-first", changed: { "docs/specs/mine-é.md": spec("- `README.md`") } });
  assert.deepEqual(Overlap.startCheck(p.store, 1, [], { readOnly: true }).refuse, []);
});

const PARTED = spec("- `src/a.js`", "- `src/b.js`", "", "## Parts", "", "| Part | One concern | Build items |", "|---|---|---|", "| A | first | 1 |", "| B | second | 1 |");

test("#1534 replace card: a narrow save keeps the earlier files claimed; --replace forgets them", T, (t) => {
  const p = parallel(t);
  p.story({ branch: "feature/a-1-first", changed: { ...BUILT, "docs/specs/parted-é.md": PARTED } });
  p.story();
  for (const files of [["src/a.js", "src/b.js"], ["src/a.js"]]) {
    const saved = p.save(1, ...files);
    assert.equal(saved.status, 0, p.say(saved));
  }
  const held = p.save(2, "src/b.js");
  assert.equal(held.status, 1, p.say(held));
  assert.match(held.stderr, /refused: [^\n]*\(#1\) declares src\/b\.js/);
  const card = path.join(p.dir, "card narrow é.md");
  fs.writeFileSync(card, cardText("src/a.js"));
  const replaced = p.run("story", ["card", "save", "1", card, "--replace"]);
  assert.equal(replaced.status, 0, p.say(replaced));
  const free = p.save(2, "src/b.js");
  assert.equal(free.status, 0, p.say(free));
});
