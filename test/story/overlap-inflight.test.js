// Story #742 (docs/specs/parallel-builds.md, Test plan rows 4, 5, 6, 8, 14): who is "in flight" (an open PR blocks, a
// closed or merged one does not, really changed files count), globs and too-wide globs, a story with no Touches, two
// starts at once under the lock, and the plan line for old cards. Each fails today: the check only warns (exit 0),
// skips globs, needs no Touches and has no lock; the key planner.requireTouches is unknown to the config schema.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { parallel } = require("../helpers/parallel-builds");
const Cards = require("../../scripts/story/cards");

const T = { timeout: 120000 };
// a card whose only file is a shared one declares nothing of its own (a card with no File at all is refused as incomplete)
const NO_FILES = require("../helpers/card").smallCard({ files: ["docs/shared.md"] });
const SHARED = { sharedFiles: ["docs/shared.md"] };

test("row 4: a story whose PR is open blocks a start on its file", T, (t) => {
  const p = parallel(t);
  p.story({ files: ["src/a.js"], branch: "feature/a-1-first", pr: { state: "OPEN" } });
  p.story();
  const run = p.save(2, "src/a.js");
  assert.equal(run.status, 1, p.say(run));
  assert.match(run.stderr, /refused: [^\n]*\(#1\) declares src\/a\.js/);
});

for (const state of ["CLOSED", "MERGED"]) {
  test(`row 4: a story whose PR is ${state} no longer blocks (today its branch still warns)`, T, (t) => {
    const p = parallel(t);
    p.story({ files: ["src/a.js"], branch: "feature/a-1-first", pr: { state } });
    p.story();
    const run = p.save(2, "src/a.js");
    assert.equal(run.status, 0, p.say(run));
    assert.doesNotMatch(p.say(run), /refused|Warning|declares src\/a\.js/);
  });
}

test("row 4: a group whose part 1 merged leaves part 1 out, the later part still blocks", T, (t) => {
  const p = parallel(t);
  p.story({ files: ["src/one.js"], branch: "feature/a-1-part1", pr: { state: "MERGED" } });
  p.story({ files: ["src/two.js"], branch: "feature/a-2-part2", pr: { state: "OPEN" } });
  p.story(); p.story();
  const free = p.save(3, "src/one.js");
  assert.equal(free.status, 0, p.say(free));
  const blocked = p.save(4, "src/two.js");
  assert.equal(blocked.status, 1, p.say(blocked));
  assert.match(blocked.stderr, /refused: [^\n]*\(#2\) declares src\/two\.js/);
});

test("row 5: a glob another story declares (scripts/**) clashes with a file under it", T, (t) => {
  const p = parallel(t);
  p.story({ files: ["scripts/**"], branch: "feature/a-1-wide", tree: false });
  p.story();
  const run = p.save(2, "scripts/a.js");
  assert.equal(run.status, 1, p.say(run));
  assert.match(run.stderr, /refused: [^\n]*\(#1\) declares /);
});

test("row 5: a pattern with no literal first folder (**/*.md) is refused as too wide, even alone", T, (t) => {
  const p = parallel(t);
  p.story();
  const run = p.save(1, "**/*.md"); // the spec names **/*.js; that one makes a risky card today (a different refusal), **/*.md is the same shape
  assert.equal(run.status, 1, p.say(run));
  assert.match(run.stderr, /refused: "\*\*\/\*\.md" in .*\(#1\) is too wide; name folders or files/);
});

test("row 6: a card with no Touches and no Files is refused with the Contract 1 message", T, (t) => {
  const p = parallel(t, { planner: SHARED });
  p.story();
  const file = path.join(p.dir, "no files.md");
  fs.writeFileSync(file, NO_FILES);
  const run = p.run("story", ["card", "save", "1", file]);
  assert.equal(run.status, 1, p.say(run));
  assert.match(run.stderr, /refused: [^\n]*\(#1\) declares no Touches; add a "Touches: <files>" line to its spec or a File column step to its card, then run again/);
});

test("row 6: requireTouches=false starts it (key unknown today)", T, (t) => {
  const p = parallel(t, { planner: { requireTouches: false, ...SHARED } });
  p.story();
  const file = path.join(p.dir, "no files.md");
  fs.writeFileSync(file, NO_FILES);
  const run = p.run("story", ["card", "save", "1", file]);
  assert.equal(run.status, 0, p.say(run));
});

test("row 6: once its branch has commits, a second story on one of its changed files is refused (requireTouches=false)", T, (t) => {
  const p = parallel(t, { planner: { requireTouches: false } });
  p.story({ branch: "feature/a-1-quiet", changed: { "src/changed-é.js": "x\n" } });
  p.story();
  const run = p.save(2, "src/changed-é.js");
  assert.equal(run.status, 1, p.say(run));
  assert.match(run.stderr, /refused: [^\n]*\(#1\) declares src\/changed-é.js/);
});

test("row 8: two starts at once on one file under the lock: exactly one starts", T, async (t) => {
  const p = parallel(t);
  p.story({ branch: "feature/a-1-race", tree: false }); p.story({ branch: "feature/a-2-race", tree: false }); // both in flight (a branch); the lock lets the second see the first's card
  const starts = [1, 2].map((id) => {
    const file = path.join(p.dir, `card race ${id} é.md`);
    fs.writeFileSync(file, require("../helpers/planner-specs").cardText("src/race.js"));
    return p.start("story", ["card", "save", String(id), file]).done;
  });
  const codes = (await Promise.all(starts)).map((one) => one.code).sort();
  assert.deepEqual(codes, [0, 1]);
  assert.equal([1, 2].filter((id) => Cards.readCard(p.store.dir, id)).length, 1, "only the winner's card is saved");
});

test("row 14: plan --path prints 'N open stories declare no Touches: #a, #b' on every run while some lack it", T, (t) => {
  const p = parallel(t);
  p.story(); p.story(); p.story({ files: ["src/a.js"] });
  for (let again = 0; again < 2; again += 1) {
    const run = p.run("story", ["plan", "--path"]);
    assert.equal(run.status, 0, p.say(run));
    assert.match(run.stdout, /2 open stories declare no Touches: .*\(#1\), .*\(#2\)/);
  }
});

test("row 14 (guard, passes today): no such line when every open story declares files", T, (t) => {
  const p = parallel(t);
  p.story({ files: ["src/a.js"] }); p.story({ files: ["src/b.js"] });
  const run = p.run("story", ["plan", "--path"]);
  assert.equal(run.status, 0, p.say(run));
  assert.doesNotMatch(run.stdout, /declare no Touches/);
});

test("an unreachable gh gives no PRs and names why", T, (t) => {
  const dir = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "no gh é "));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); } catch (error) { t.diagnostic(error.message); } });
  const said = t.mock.method(console, "error", () => {});
  const prs = require("../../scripts/lib/gh").prsByBranch(dir, { ...process.env, TRICKSTER_GH: path.join(dir, "no gh.js") });
  assert.equal(prs.size, 0);
  assert.match(String(said.mock.calls[0]?.arguments[0]), /PRs not read from GitHub .*every story counts as open/);
});
