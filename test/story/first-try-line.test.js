// #1282 Part C (docs/specs/first-check-green.md, value 4), journey first-try-line: the recap says how many stories were right at
// their first GitHub check, and under 60 % the retro gets the finding. The rows are the product's own: each form is made once by a
// real end check (fake gh, test/helpers/fake-gh-draft.js) and copied under other branch names, so the row's fields stay free.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { parallel } = require("../helpers/parallel-builds");
const { put } = require("../helpers/lanes");
const { ROOT, gitIn, templateSet } = require("../helpers/project");
const { NAMES, run, both } = require("../helpers/ci-clock");
const { appendFact } = require("../../scripts/story/facts");

const templates = templateSet();
test.after(() => { try { templates.check(); } finally { templates.dispose(); } });

const T = { timeout: 240000 };
const LINE = (right, of, percent) => new RegExp(`Right at the first full check: ${right} of the last ${of} stories \\(${percent} ?%\\)`);

/** story #1 on feature/x on the GitHub check route; p.row() runs a real end check and returns the row it wrote */
function project(t) {
  const p = parallel(t, { template: templates, prGate: { ci: "github", requiredChecks: NAMES }, lint: { maxLines: 40 },
    work: { profiles: { normal: { builderCheck: "touched", builderCheckOn: "github" } } } });
  p.story({ files: ["B/only.txt"], branch: "feature/x", tree: false });
  p.env = { ...p.env, TRICKSTER_GH: path.join(ROOT, "test/helpers/fake-gh-draft.js"), TRICKSTER_CHECK_GITHUB_TIMES: JSON.stringify({ wait: 0.4, start: 0.3, poll: 0.05 }),
    TRICKSTER_AGENT: "", CLAUDECODE: "", CLAUDE_PROJECT_DIR: p.main };
  const file = path.join(p.state, "runs.jsonl");
  const all = () => fs.readFileSync(file, "utf8").trim().split("\n").map(JSON.parse);
  let made = 0;
  p.row = (bucket = "pass", log = "") => {
    p.commit("B/only.txt", `try ${++made}\n`);
    put(p.dir, "github.json.checks", JSON.stringify({ 1: bucket === "pass" ? both() : [run(NAMES[0], bucket), run(NAMES[1])] }));
    put(p.dir, "github.json.log", log);
    p.run("check", ["--no-post", "--story", "1"]);
    return all().findLast((row) => row.kind === "check");
  };
  p.dirtyRow = () => {
    put(p.wt, "B/only.txt", "not committed\n");
    p.run("check", ["--no-post", "--story", "1"]);
    gitIn(p.wt, "checkout", "--", "B/only.txt");
    return all().findLast((row) => row.kind === "check");
  };
  /** the run log becomes these rows, in this order: [branch, row] */
  p.history = (rows) => fs.writeFileSync(file, rows.map(([branch, row], at) => `${JSON.stringify({ ...row, branch, at: new Date(Date.now() - (rows.length - at) * 60000).toISOString() })}\n`).join(""));
  p.story1 = (...args) => { const done = p.run("story", args); assert.equal(done.status, 0, p.say(done)); return done.stdout; };
  return p;
}
const names = (word, count) => Array.from({ length: count }, (_, at) => `feature/${word}-${at}`);

test("the recap counts each branch's first answered GitHub check: 14 of the last 20; four stories give no line", T, (t) => {
  const p = project(t);
  const green = p.row("pass");
  const red = p.row("fail", "not ok 3 - the cart refuses a negative price\n");
  const stopped = p.dirtyRow(); // stopped before the push
  const unanswered = p.row("pending");
  p.story1("set", "1", "--done-when", "both parts");
  p.story1("step", "add", "1", "task", "Part A: the first part", "--serves", "1");
  const open = p.row("fail");
  assert.ok(JSON.stringify(red.red || "").includes("the cart refuses a negative price"), `the red row names the test: ${JSON.stringify(red)}`);
  assert.equal(Boolean(open.partsOpen), true, "a row says that a part was open");
  assert.equal(Boolean(green.partsOpen), false);

  p.story1("add", "Merged one", "--kind", "chore");
  p.story1("recap", "2", "new", "Merged one", "You get a merged thing");
  appendFact(path.join(p.state, "facts.jsonl"), { story: "2", kind: "merged", by: "merge", data: { pr: 9 } });
  const recap = () => p.story1("recap", "--since", "7d");

  p.history(names("few", 4).map((branch) => [branch, green]));
  assert.doesNotMatch(recap(), /Right at the first (full )?check/);

  const before = [["feature/s", [stopped]], ["feature/u", [unanswered]], ["feature/o", [open]]];
  p.history([
    ...names("old", 5).map((branch) => [branch, red]), // older than the last 20
    ...names("plain", 8).map((branch) => [branch, green]),
    ...before.flatMap(([word, rows]) => names(word.slice(8), 2).flatMap((branch) => [...rows.map((row) => [branch, row]), [branch, green]])),
    ...names("late", 6).flatMap((branch) => [[branch, red], [branch, green]]), // the first answer counts
    ["feature/never-pushed", stopped], ["feature/no-answer", unanswered],
  ]);
  assert.match(recap(), LINE(14, 20, 70));
});

test("under 60 percent the retro gathers the rate and the three tests that broke most often, with their files", T, (t) => {
  const p = project(t);
  const green = p.row("pass");
  const reds = ["alpha", "bravo", "charlie", "delta"].map((word) =>
    p.row("fail", `check\tRun tests\ttest at test/unit/${word}.test.js:3:1\ncheck\tRun tests\t✖ the ${word} case holds (1.5ms)\n`));
  const [alpha, bravo, charlie, delta] = reds;
  p.history([...names("g", 11).map((branch) => [branch, green]),
    ...[alpha, alpha, alpha, bravo, bravo, bravo, charlie, charlie, delta].map((row, at) => [`feature/r-${at}`, row])]);
  const out = path.join(p.dir, "gathered.json");
  p.story1("retro", "gather", "--out", out);
  const { problems, oldProblemStories, since, gatheredAt, ...gathered } = JSON.parse(fs.readFileSync(out, "utf8")); // the red runs are problems of their own
  const text = JSON.stringify(gathered);
  assert.match(text, /\b55\b|11 of (the last )?20/, "the rate");
  for (const word of ["alpha", "bravo", "charlie"]) {
    assert.ok(text.includes(`the ${word} case holds`), `${word}: ${text}`);
    assert.ok(text.includes(`test/unit/${word}.test.js`), `${word}'s file`);
  }
  assert.ok(!text.includes("the delta case holds"), "three tests, not more");
});
