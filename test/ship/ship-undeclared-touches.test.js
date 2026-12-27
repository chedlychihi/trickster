// Story #742 (docs/specs/parallel-builds.md, "Touches semantics", Test plan rows 7 and 16): at ship, a changed file
// outside the story's declared Touches that another in-flight story declares stops the ship (exit 2, before the push) with
// the Contract line; a file nobody declares only prints a note; under planner.overlap=warn the same line is a warning and
// the ship goes on. Each fails today: ship does not look at declared files at all.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { parallel, put } = require("../helpers/parallel-builds");
const { gitIn } = require("../helpers/project");

const T = { timeout: 120000 };
const LINE = "Undeclared change: A/input.txt is declared by #2; #1 did not declare it. Add it to Touches or run: trickster story put 1 into 2";

/** story #1 is this worktree's branch and declares B/only.txt; #2 declares A/input.txt; the worktree changes `file` */
function shipping(t, file, extra = {}) {
  const p = parallel(t, extra);
  p.story({ files: ["B/only.txt"], branch: "feature/x", tree: false });
  p.story({ files: ["A/input.txt"], branch: "feature/a-2-other", tree: false });
  p.commit(file, "changed by story 1\n");
  p.pushed = () => gitIn(p.dir, "--git-dir", p.remote, "branch", "--list", "feature/x").trim() !== "";
  p.ship = () => p.run("ship", [...p.args, "--story", "1"]);
  return p;
}

test("row 7: a changed file another story declares stops the ship (exit 2) with the one line, nothing pushed", { timeout: 120000 }, (t) => {
  const p = shipping(t, "A/input.txt");
  const run = p.ship();
  assert.equal(run.status, 2, p.say(run));
  assert.ok(run.stderr.includes(LINE), run.stderr);
  assert.equal(p.pushed(), false, "stopped before the push");
  assert.equal(p.calls().some((args) => args[0] === "pr" && args[1] === "create"), false);
});

test("row 7: a changed file nobody declares only prints a note and the ship goes on", { timeout: 120000 }, (t) => {
  const p = shipping(t, "B/nobody.txt");
  const run = p.ship();
  assert.equal(run.status, 0, p.say(run));
  assert.match(p.say(run), /B\/nobody\.txt/, "the note names the file");
  assert.doesNotMatch(p.say(run), /Undeclared change:.*declared by/);
});

test("row 16: under planner.overlap=warn the same line is a warning and the ship goes on (key unknown today)", { timeout: 120000 }, (t) => {
  const p = shipping(t, "A/input.txt", { planner: { overlap: "warn" } });
  const run = p.ship();
  assert.equal(run.status, 0, p.say(run));
  assert.ok(p.say(run).includes(LINE), p.say(run));
  assert.equal(p.pushed(), true);
});

test("#888 row 8: a file the other story's spec says its change stays out of does not stop the ship", { timeout: 120000 }, (t) => {
  const mark = require("../../scripts/audit/doc-templates").SPEC_MARKS.at(-1);
  const p = parallel(t);
  p.story({ files: ["B/only.txt"], branch: "feature/x", tree: false });
  p.story({ branch: "feature/a-2-other", changed: { "docs/specs/other-é.md": `<!-- template: ${mark} -->\n# Spec: other (story #2)\n\n## Touches\n\n- \`A/input.txt\`: the change stays out of this file\n\n## Test plan\n\n- none\n` } });
  p.commit("A/input.txt", "changed by story 1\n");
  const run = p.run("ship", [...p.args, "--story", "1"]);
  assert.equal(run.status, 0, p.say(run));
  assert.doesNotMatch(p.say(run), /Undeclared change:.*declared by/);
});

// #1408 (docs/specs/ship-false-stops.md): a fix, and an area page for every kind, pass a clash on a clean trial merge.
const code = (count, word = "v") => Array.from({ length: count }, (_, at) => `const ${word}${at + 1} = 1;\n`).join("");
const REST = code(40).slice(code(1).length);
const NEAR = `const near = 2;\n${REST}`; // story 1 changes line 1
const FAR = `${code(39)}const far = 2;\n`; // merges cleanly with NEAR
const CLASH = `const theirs = 3;\n${REST}`; // conflicts with NEAR
const OTHER = "feature/a-2-other";
const PAGE = "docs/features/cart.md";
const SUB = "docs/features/sub/x.md"; // below the folder: no area page
const FIX = { "A/input.js": NEAR, "A/other.js": code(3, "w") }; // two code files: no hotfix
const PAGED = { [PAGE]: NEAR, "A/other.js": code(3, "w") };

/** story #1 on feature/x: its failing test, then `mine`, and the tests-written fact */
function built(t, { kind = "fix", mine = FIX, extra } = {}) {
  const p = parallel(t, extra);
  for (const [file, text] of Object.entries({ "A/input.js": code(40), "A/other.js": code(3), [PAGE]: code(40), [SUB]: code(40) })) put(path.join(p.main, file), text);
  p.git("add", "-A"); p.git("commit", "-qm", "base code"); p.git("push", "-q", "origin", "main");
  gitIn(p.wt, "merge", "-q", "--ff-only", "main");
  p.story({ branch: "feature/x", tree: false, kind });
  const tests = p.commit("A/input.test.js", "// failing\n", "Tests first: input (failing)");
  for (const [file, text] of Object.entries(mine)) p.commit(file, text, `Fix ${file}`);
  p.store.record({ story: 1, kind: "tests-written", data: { branch: "feature/x", commit: tests, failing: 1 } });
  p.pushed = () => gitIn(p.dir, "--git-dir", p.remote, "branch", "--list", "feature/x").trim() !== "";
  p.ship = () => p.run("ship", [...p.args, "--story", "1"]);
  p.endCheck = () => p.run("check", ["--no-post", "--story", "1"]);
  return p;
}
/** the next story: declares `file`, its branch commits `theirs` there (null: no commit), with or without a pull request */
/** fields addStory refuses or drops here: a route, a project's own kind */
const own = (p, fields) => p.store.change((list) => ({ status: 200, list: { ...list, items: list.items.map((item) => (item.id === 1 ? { ...item, ...fields } : item)) } }));
const claim = (p, { file = "A/input.js", theirs = FAR, branch = OTHER, pr = true } = {}) =>
  p.story({ files: [file], branch, changed: theirs === null ? {} : { [file]: theirs }, pr: pr ? {} : undefined });
const clean = (file = "A/input.js") => `Warning: Undeclared change: ${file} is declared by #2; a trial merge of ${OTHER} is clean`;
function passes(p, file) {
  const run = p.ship();
  assert.equal(run.status, 0, p.say(run));
  assert.ok(run.stderr.includes(clean(file)), p.say(run));
  assert.equal(p.pushed(), true);
}
function refuses(p, file = "A/input.js") {
  const run = p.ship();
  assert.equal(run.status, 2, p.say(run));
  assert.ok(run.stderr.includes(`Undeclared change: ${file} is declared by #2; #1 did not declare it`), p.say(run));
  assert.equal(p.pushed(), false, "stopped before the push");
  return run;
}

test("journey clean fix: the end check and the ship warn and go on past a file an open pull request declares", { timeout: 120000 }, (t) => {
  const p = built(t);
  claim(p);
  const check = p.endCheck();
  assert.equal(check.status, 0, p.say(check));
  assert.ok(check.stderr.includes(clean()), p.say(check));
  passes(p);
});

test("clean fix: a kind like fix passes the same way", { timeout: 120000 }, (t) => {
  const p = built(t, { extra: { extensions: [{ kind: "kind", name: "repair", like: "fix" }] } });
  own(p, { kind: "repair" });
  assert.equal(p.store.read().items[0].kind, "repair");
  claim(p);
  passes(p);
});

test("clean fix: a fix on the risky route passes the end check too", { timeout: 120000 }, (t) => {
  const p = built(t);
  claim(p);
  own(p, { route: { path: "risky" } });
  assert.equal(p.store.read().items.find((one) => one.id === 1).route?.path, "risky");
  const check = p.endCheck();
  assert.equal(check.status, 0, p.say(check));
  assert.ok(check.stderr.includes(clean()), p.say(check));
});

test("refused fix: a conflicting trial merge", { timeout: 120000 }, (t) => {
  const p = built(t);
  claim(p, { theirs: CLASH });
  refuses(p);
});

test("refused fix: a conflict only in the other story's unpushed commit", { timeout: 120000 }, (t) => {
  const p = built(t);
  const id = claim(p);
  p.git("push", "-q", "origin", OTHER);
  put(path.join(p.trees[id], "A", "input.js"), CLASH);
  gitIn(p.trees[id], "commit", "-qam", "unpushed");
  refuses(p);
});

test("refused: the same clean case on a feature", { timeout: 120000 }, (t) => {
  const p = built(t, { kind: "feature" });
  claim(p);
  refuses(p);
});

test("refused fix: of two other stories on the file one merges cleanly and one conflicts", { timeout: 120000 }, (t) => {
  const p = built(t);
  claim(p);
  claim(p, { theirs: CLASH, branch: "feature/a-3-third" });
  const run = p.ship();
  assert.equal(run.status, 2, p.say(run));
  assert.ok(run.stderr.includes("Undeclared change: A/input.js is declared by #3; #1 did not declare it"), p.say(run));
  assert.equal(p.pushed(), false, "stopped before the push");
});

// git has nothing left to merge here, so only the shared commit tells; the end check first shows the pass it takes away
test("refused fix: the other story's branch is merged into the fix branch", { timeout: 120000 }, (t) => {
  const p = built(t);
  claim(p);
  const check = p.endCheck();
  assert.equal(check.status, 0, p.say(check));
  assert.ok(check.stderr.includes(clean()), p.say(check));
  gitIn(p.wt, "merge", "-q", "--no-edit", OTHER);
  refuses(p);
});

test("other side: a branch with commits and no pull request passes", { timeout: 120000 }, (t) => {
  const p = built(t);
  claim(p, { pr: false });
  passes(p);
});

test("other side: commits only on origin's copy, the local branch has none, passes", { timeout: 120000 }, (t) => {
  const p = built(t);
  claim(p, { theirs: null, pr: false });
  p.land({ "A/input.js": FAR }, OTHER);
  assert.equal(p.git("rev-parse", OTHER), p.git("rev-parse", "main~0"), "the local branch has no commit");
  passes(p);
});

test("refused: the other branch has no commit and its story has a saved card", { timeout: 120000 }, (t) => {
  const p = built(t);
  claim(p, { theirs: null, pr: false });
  refuses(p);
});

for (const kind of ["feature", "fix"]) {
  test(`area page: a ${kind} passes a claimed docs/features page on a clean trial merge`, { timeout: 120000 }, (t) => {
    const p = built(t, { kind, mine: PAGED });
    claim(p, { file: PAGE });
    passes(p, PAGE);
  });
}

test("refused: an area page with a conflicting trial merge", { timeout: 120000 }, (t) => {
  const p = built(t, { kind: "feature", mine: PAGED });
  claim(p, { file: PAGE, theirs: CLASH });
  refuses(p, PAGE);
});

test("refused: a claimed area page passes alone, not the code file or sub-folder page claimed beside it", { timeout: 120000 }, (t) => {
  const p = built(t, { kind: "feature", mine: { ...PAGED, [SUB]: NEAR } });
  p.story({ files: [PAGE, "A/other.js", SUB], branch: OTHER, changed: { [PAGE]: FAR }, pr: {} });
  const run = p.ship();
  assert.equal(run.status, 2, p.say(run));
  for (const file of ["A/other.js", SUB]) assert.ok(run.stderr.includes(`Undeclared change: ${file} is declared by #2; #1 did not declare it`), p.say(run));
  assert.ok(run.stderr.includes(clean(PAGE)), p.say(run));
  assert.equal(p.pushed(), false, "stopped before the push");
});

for (const [name, files, beside, extra] of [
  ["the sub-folder page under one docs/** claim", ["docs/**"], SUB],
  ["the script beside it under a folder-wide claim", [PAGE], "docs/features/x.js", { planner: { overlapGranularity: "folder" } }],
]) test(`refused: a claimed area page does not hide ${name}`, { timeout: 120000 }, (t) => {
  const p = built(t, { kind: "feature", mine: { [PAGE]: NEAR, [beside]: NEAR }, extra });
  p.story({ files, branch: OTHER, changed: { "D/theirs.txt": "story 2\n" }, pr: {} });
  const run = refuses(p, beside);
  assert.ok(run.stderr.includes(clean(PAGE)), p.say(run));
});

// Copied work (the owner, 27-12: "Refuse it"): git merges it cleanly, also beside other edits of the same file
const APART = { "A/other.js": code(3, "w"), "A/more.js": code(3, "m") }; // story 1's own two code files
const pick = (p, id) => gitIn(p.wt, "cherry-pick", p.head(id));
const take = (p, id, file) => { gitIn(p.wt, "checkout", OTHER, "--", file); gitIn(p.wt, "commit", "-qm", "taken"); };
const BOTH = `const near = 2;\n${FAR.slice(code(1).length)}`;
const again = (p, id, file) => { put(path.join(p.trees[id], file), FAR.replace("v20 = 1", "v20 = 2")); gitIn(p.trees[id], "commit", "-qam", "again"); };
for (const [how, kind, file, copy, gone] of [
  ["a cherry-pick", "fix", "A/input.js", pick],
  ["git checkout of the file", "fix", "A/input.js", take],
  ["a cherry-picked area page", "feature", PAGE, pick],
  ["a cherry-picked deletion", "fix", "A/input.js", pick, true],
  ["a cherry-pick with an own edit after it", "fix", "A/input.js", (p, id, file) => { pick(p, id); p.commit(file, BOTH); }],
  ["a cherry-pick with an own edit before it", "fix", "A/input.js", (p, id, file) => { p.commit(file, NEAR); pick(p, id); }],
  ["a cherry-pick of a file the other story then changes again", "fix", "A/input.js", (p, id, file) => { pick(p, id); again(p, id, file); }],
  ["a cherry-pick beside a sibling the name matches as a pattern", "fix", "app/[id]/p.js", (p, id) => { pick(p, id); p.commit("app/i/p.js", code(1)); }],
]) test(`refused: the other story's work copied by ${how}`, { timeout: 120000 }, (t) => {
  const p = built(t, { kind, mine: APART });
  const id = claim(p, { file, theirs: gone ? null : FAR });
  if (gone) { gitIn(p.trees[id], "rm", "-q", file); gitIn(p.trees[id], "commit", "-qm", "gone"); }
  copy(p, id, file);
  refuses(p, file);
});
