// #891 (docs/specs/gate-lessons.md): each gate refusal is counted by rule and kind, a pattern seen twice joins the brief as
// "Known gate failures", the thresholds are work-profile settings, the agent prompts say to audit before reporting.
// Fake gh, temp folders with spaces and non-ASCII letters (the fixtures'); every child is run to its end by spawnSync.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gating } = require("./helpers/merge-gate");
const { NAMES } = require("./helpers/ci-clock");
const { shipping } = require("./helpers/ship");
const { reviewing, approving, routeOf } = require("./helpers/review-hook");
const { commitSpec } = require("./helpers/probe-spec");
const { gitIn } = require("./helpers/project");
const { validateConfig, FORMAT } = require("../scripts/lib/config");

const BARE = "const test = require('node:test');\ntest('runs', () => {});\n"; // test( with no literal timeout
const NO_TOUCHES = "<!-- template: spec v3 -->\n# A spec\n\n## Spec values\n1. x\n\n## Alternatives and non-goals\nnone\n";
const SECTIONS = ["Problem", "Tests", "Spec values", "Don't touch", "Done", "You'd accept when"];
const github = (t, extra = {}) => gating(t, { prGate: { ci: "github", requiredChecks: NAMES }, ...extra });
const lessonsFile = (p) => path.join(p.main, ".git", "trickster", "gate-lessons.json");
const lessons = (p) => (fs.existsSync(lessonsFile(p)) ? JSON.parse(fs.readFileSync(lessonsFile(p), "utf8")) : {});
const seedLessons = (p, table) => {
  fs.mkdirSync(path.dirname(lessonsFile(p)), { recursive: true });
  fs.writeFileSync(lessonsFile(p), JSON.stringify(Object.fromEntries(Object.entries(table).map(([key, count]) => {
    const [rule, kind] = key.split(":"); return [key, { rule, kind, count, last: new Date().toISOString() }];
  }))));
};

test("ship audit refusals count test-quality:no-timeout once per refusal, never keyed by file", { timeout: 120000 }, (t) => {
  const p = github(t);
  p.commit("test/a.test.js", BARE);
  assert.equal(p.run("ship", p.args).status, 4);
  assert.equal(lessons(p)["test-quality:no-timeout"]?.count, 1, JSON.stringify(lessons(p)));

  p.commit("test/b.test.js", BARE);
  assert.equal(p.run("ship", p.args).status, 4);

  assert.equal(lessons(p)["test-quality:no-timeout"].count, 2, "two refusals, two files: still one key");
  assert.ok(Object.keys(lessons(p)).every((key) => !key.includes("test/")), Object.keys(lessons(p)).join());
});

test("a changed spec missing a template section is logged as doc-templates:missing-section", { timeout: 120000 }, (t) => {
  const p = github(t);
  p.commit("docs/specs/x.md", NO_TOUCHES);

  const run = p.run("ship", p.args);

  assert.equal(run.status, 4, p.say(run));
  assert.equal(lessons(p)["doc-templates:missing-section"]?.count, 1, JSON.stringify(lessons(p)));
});

test("a reviewer's verdict with a short sha is logged as agent-gates:verdict-sha", { timeout: 120000 }, (t) => {
  const p = approving(t);
  routeOf(p, 1, "risky");
  p.env.TRICKSTER_AUTO_SHIP_EXEC = path.join(p.dir, "no such node é", "node.exe");

  p.review("security-reviewer", { verdict: "APPROVED", sha: gitIn(p.wt, "rev-parse", "HEAD").trim().slice(0, 7) });

  assert.equal(lessons(p)["agent-gates:verdict-sha"]?.count, 1, JSON.stringify(lessons(p)));
});

/** story #1 with a saved normal-route card; p.story(args) runs the story CLI from the main checkout */
function briefed(t, extra = {}) {
  const p = reviewing(shipping(t, extra));
  p.story = (...args) => p.run("story", args, { cwd: p.main });
  assert.equal(p.story("add", "Cart é", "--kind", "feature").status, 0);
  commitSpec(p, 1);
  const card = path.join(p.dir, "card.md");
  fs.writeFileSync(card, ["## Files\n- `src/cart.js`\n", "## Build\n- The change\n", ...SECTIONS.map((name) => `## ${name}\n- text ${name} é\n`)].join("\n"));
  const saved = p.story("card", "save", "1", card, "--for", "builder"); assert.equal(saved.status, 0, saved.stdout + saved.stderr);
  p.brief = () => { const run = p.story("card", "brief", "1"); assert.equal(run.status, 0, run.stdout + run.stderr); return run.stdout; };
  return p;
}
const WORK = (knobs) => ({ work: { profiles: { light: knobs, normal: knobs, turbo: knobs, night: knobs } } });

test("card brief lists a gate failure seen twice with its fix, and nothing at one sighting", { timeout: 120000 }, (t) => {
  const p = briefed(t);
  seedLessons(p, { "test-quality:no-timeout": 1 });
  assert.doesNotMatch(p.brief(), /Known gate failures/);

  seedLessons(p, { "test-quality:no-timeout": 2 });

  assert.match(p.brief(), /Known gate failures:\n- test-quality:no-timeout \(seen 2x\): .*timeout: 120000/);
});

test("lessonThreshold 3 hides a key seen twice; lessonMax 1 keeps the highest count", { timeout: 120000 }, (t) => {
  const high = briefed(t, WORK({ lessonThreshold: 3 }));
  seedLessons(high, { "test-quality:no-timeout": 2 });
  assert.doesNotMatch(high.brief(), /Known gate failures/);

  const cap = briefed(t, WORK({ lessonMax: 1 }));
  seedLessons(cap, { "test-quality:no-timeout": 2, "agent-gates:verdict-sha": 4 });
  const out = cap.brief();
  assert.match(out, /agent-gates:verdict-sha \(seen 4x\)/);
  assert.doesNotMatch(out, /test-quality:no-timeout/);
});

test("story lessons prints the block for test-writer and reviewer briefs, and nothing when none is known", { timeout: 120000 }, (t) => {
  const p = briefed(t);
  const none = p.story("lessons");
  assert.equal(none.status, 0, none.stderr);
  assert.equal(none.stdout.trim(), "");

  seedLessons(p, { "doc-templates:missing-section": 3 });
  const some = p.story("lessons");

  assert.equal(some.status, 0, some.stderr);
  assert.match(some.stdout, /^Known gate failures:\n- doc-templates:missing-section \(seen 3x\): /);
});

test("config: lessonThreshold and lessonMax are valid work-profile keys; 0 is refused naming the key", { timeout: 120000 }, () => {
  const base = { version: FORMAT, trickster: require("./helpers/project").PIN };
  assert.deepEqual(validateConfig({ ...base, work: { profiles: { light: { lessonThreshold: 2, lessonMax: 5 } } } }), []);
  const bad = validateConfig({ ...base, work: { profiles: { normal: { lessonThreshold: 0 } } } });
  assert.ok(bad.some((line) => line.startsWith("work.profiles.normal.lessonThreshold")), bad.join(" | "));
});

for (const name of ["builder", "test-writer", "pr-shipper"]) {
  test(`agents/${name}.md says to run trickster doctor --audit on its files before reporting`, { timeout: 120000 }, () => {
    const text = fs.readFileSync(path.join(__dirname, "..", "agents", `${name}.md`), "utf8").replace(/\s+/g, " ");
    assert.match(text, /run `trickster doctor --audit` on your files before reporting/);
  });
}
