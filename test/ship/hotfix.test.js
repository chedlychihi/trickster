// #1314 (docs/specs/hotfix-suggestion.md, Test plan journeys): a fix whose diff fits ships without a spec, gets its
// tests-written fact outside Light mode, and only warns on a file another story claims when the trial merge is clean.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gitIn, templateSet } = require("../helpers/project");
const { shipping, put } = require("../helpers/ship");
const { gating } = require("../helpers/merge-gate");
const { parallel } = require("../helpers/parallel-builds");
const { cardText } = require("../helpers/planner-specs");

const T = { timeout: 300000 };
const template = templateSet();
test.after(() => { try { template.check(); } finally { template.dispose(); } });
const say = (run) => `${run.stdout}\n${run.stderr}`;
const code = (count, word = "v") => Array.from({ length: count }, (_, at) => `const ${word}${at + 1} = 1;\n`).join("");
const facts = (p) => {
  const file = path.join(p.state, "facts.jsonl");
  return fs.existsSync(file) ? fs.readFileSync(file, "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line)) : [];
};
const written = (p) => facts(p).filter((one) => one.kind === "tests-written");

/** `files` on main and origin before the story branches leave it */
function onMain(p, files) {
  for (const [file, text] of Object.entries(files)) put(p.main, file, text);
  p.git("add", "-A"); p.git("commit", "-qm", "base code"); p.git("push", "-q", "origin", "main");
  gitIn(p.wt, "merge", "-q", "--ff-only", "main");
}
/** the hotfix on feature/x: the failing test, then the code */
function hotfix(p, files) {
  const tests = p.commit("A/input.test.js", "// failing\n", "Tests first: input (failing)");
  for (const [file, text] of Object.entries(files)) p.commit(file, text, `Fix ${file}`);
  return tests;
}

test("journey hotfix: in Normal mode a small fix with its test ships with no spec and merges after the review", T, (t) => {
  const p = gating(t, { prGate: { profiles: { standard: { review: "one" } } }, template });
  onMain(p, { "A/input.js": code(5) });
  assert.equal(p.run("story", ["add", "Cart é", "--kind", "fix", "--branch", "feature/x"], { cwd: p.main }).status, 0);
  hotfix(p, { "A/input.js": code(5, "w") });
  const ship = p.run("ship", [...p.args, "--story", "1"]);
  assert.equal(ship.status, 0, say(ship));
  assert.deepEqual(written(p), [], "no stored fact: every gate judges the head");
  const sha = p.publish();
  const early = p.merge();
  assert.equal(early.status, 1, say(early));
  assert.equal(p.merged(), false, "not before the review");
  fs.appendFileSync(path.join(p.state, "facts.jsonl"), `${JSON.stringify({ ts: new Date().toISOString(), story: 1, kind: "verdict", by: "hook", data: { role: "card-reviewer", verdict: "APPROVED", sha } })}\n`);
  const merge = p.merge();
  assert.equal(merge.status, 0, say(merge));
  assert.equal(p.merged(), true);
  const config = require("../../scripts/lib/config").loadConfig(p.wt);
  assert.equal(require("../../scripts/ship/away-merge").blockerFix({ root: p.wt, config }, { number: 1, headRefName: "feature/x", title: "A change" }), null, "a suggested hotfix is no ship-blocker's fix");
});

for (const mode of ["Normal", "Turbo"]) {
  test(`${mode} mode: the check passes a diff that fits and stores no fact`, T, (t) => {
    const p = shipping(t, { template });
    onMain(p, { "A/input.js": code(5) });
    assert.equal(p.run("story", ["add", "Cart é", "--kind", "fix", "--branch", "feature/x"], { cwd: p.main }).status, 0);
    p.git("config", "trickster.mode", mode);
    hotfix(p, { "A/input.js": code(5, "w") });
    const run = p.run("check", ["--story", "1"]);
    assert.equal(run.status, 0, say(run));
    assert.deepEqual(facts(p).filter((one) => ["tests-written", "built"].includes(one.kind)), []);
  });
}

const WARN = "Warning: Undeclared change: A/input.js is declared by #2; a trial merge of feature/a-2-other is clean";
const LINE = "Undeclared change: A/input.js is declared by #2; #1 did not declare it. Add it to Touches or run: trickster story put 1 into 2";
const BASE = { "A/input.js": code(40), "A/other.js": code(3) };

/** story #1 (this worktree) and story #2, which claims the folder A and has `theirs` in A/input.js */
function claimed(t, { kind = "fix", theirs = code(39) + "const far = 2;\n", mine = { "A/input.js": `const near = 2;\n${code(40).slice(code(1).length)}` } } = {}) {
  const p = parallel(t);
  onMain(p, BASE);
  p.story({ branch: "feature/x", tree: false, kind });
  p.story({ files: ["A/**"], branch: "feature/a-2-other", changed: theirs === null ? {} : { "A/input.js": theirs } });
  hotfix(p, mine);
  p.pushed = () => gitIn(p.dir, "--git-dir", p.remote, "branch", "--list", "feature/x").trim() !== "";
  p.ship = () => p.run("ship", [...p.args, "--story", "1"]);
  return p;
}
function stopped(p, run = p.ship()) {
  assert.equal(run.status, 2, p.say(run));
  assert.ok(run.stderr.includes(LINE), p.say(run));
  assert.equal(p.pushed(), false, "stopped before the push");
  return run;
}

test("journey claimed folder: a clean trial merge warns, and the end check and ship go on", T, (t) => {
  const p = claimed(t);
  const check = p.run("check", ["--no-post", "--story", "1"]);
  assert.equal(check.status, 0, p.say(check));
  assert.ok(check.stderr.includes(WARN), p.say(check));
  const ship = p.ship();
  assert.equal(ship.status, 0, p.say(ship));
  assert.ok(ship.stderr.includes(WARN), p.say(ship));
  assert.equal(p.pushed(), true);
});

// conflicts with a change to line 1 or above it
const CONFLICT = `const theirs = 3;\n${code(40).slice(code(1).length)}`;

test("refused: a hotfix past a branch with no commit whose story has a saved card", { timeout: 120000 }, (t) => {
  stopped(claimed(t, { theirs: null }));
});

test("journey claimed folder: a conflicting trial merge is today's refusal", T, (t) => {
  const p = claimed(t, { theirs: CONFLICT });
  const run = stopped(p);
  assert.doesNotMatch(run.stderr, /a hotfix (changes|never)/, "the diff fits: no row to name");
});

for (const [name, mine, sentence] of [
  ["31 changed lines", { "A/input.js": code(31, "x") + code(40) }, "31 lines changed in A/input.js; a hotfix changes at most 20"],
  ["a second code file", { "A/input.js": `const near = 2;\n${code(40).slice(code(1).length)}`, "A/other.js": code(3, "w") }, "2 code files changed (A/input.js, A/other.js); a hotfix changes one"],
]) test(`journey not a hotfix: ${name} on a claimed file is refused with the row's sentence`, T, (t) => {
  const p = claimed(t, { mine, theirs: CONFLICT });
  const run = stopped(p);
  assert.ok(run.stderr.includes(sentence), p.say(run));
});

test("journey not a hotfix: a branch raising tinyMaxLines in its own config is still refused", T, (t) => {
  const p = claimed(t, { theirs: CONFLICT, mine: { "A/input.js": code(31, "x") + code(40) } });
  const file = path.join(p.wt, "trickster.config.json"), config = JSON.parse(fs.readFileSync(file, "utf8"));
  p.commit("trickster.config.json", JSON.stringify({ ...config, prGate: { ...config.prGate, router: { tinyMaxLines: 100 } } }), "Raise the limit");
  const run = stopped(p);
  assert.match(run.stderr, /a hotfix (changes|never)/);
});

test("journey not a hotfix: a feature story meets today's refusal and no hotfix words", T, (t) => {
  const p = claimed(t, { kind: "feature" });
  const run = stopped(p);
  assert.doesNotMatch(run.stderr, /hotfix/i);
});

test("journey not a hotfix: a checked fix that grows meets the tests gate and the spec gate again", T, (t) => {
  const p = shipping(t, { template });
  onMain(p, { "A/input.js": code(5) });
  assert.equal(p.run("story", ["add", "Cart é", "--kind", "fix", "--branch", "feature/x"], { cwd: p.main }).status, 0);
  hotfix(p, { "A/input.js": code(5, "w") });
  const first = p.run("check", ["--story", "1"]);
  assert.equal(first.status, 0, say(first));
  for (let at = 1; at <= 6; at += 1) p.commit(`A/more${at}.js`, code(100), `Grow ${at}`);
  const ship = p.run("ship", [...p.args, "--story", "1"]);
  assert.notEqual(ship.status, 0, say(ship));
  assert.match(say(ship), /missing tests-written fact/);
  const card = path.join(p.dir, "card é.md");
  fs.writeFileSync(card, cardText("A/**"));
  const save = p.run("story", ["card", "save", "1", card], { cwd: p.main });
  assert.notEqual(save.status, 0, say(save));
  const ready = p.run("story", ["spec-ready", "1"], { cwd: p.main });
  assert.match(say(ready), /the spec is not ready/);
});

// #1078 (docs/specs/light-one-builder.md value 11): while the builder places are full the conversation builds a hotfix
// and ships it; ship records built, so the reviewer is called
function fullHotfix(t, lines) {
  const p = shipping(t, { template, prGate: { profiles: { standard: { review: "one" } } }, work: { profiles: { normal: { builders: 1 } } } });
  onMain(p, { "A/input.js": code(40) });
  assert.equal(p.run("story", ["add", "Cart é", "--kind", "fix", "--branch", "feature/x"], { cwd: p.main }).status, 0);
  fs.mkdirSync(p.state, { recursive: true });
  fs.writeFileSync(path.join(p.state, "agents-active.json"), JSON.stringify([{ role: "builder", job: "#9 other", since: new Date().toISOString(), agentId: "b1" }]));
  hotfix(p, { "A/input.js": code(lines, "w") + code(40).split("\n").slice(lines).join("\n") });
  p.ship = () => p.run("ship", [...p.args, "--story", "1"]);
  p.built = () => facts(p).filter((one) => one.kind === "built");
  return p;
}

test("journey hotfix-full: with the places full the ship of a hotfix goes through, records built and the reviewer is called", T, (t) => {
  const p = fullHotfix(t, 1);
  const ship = p.ship();
  assert.equal(ship.status, 0, say(ship));
  assert.deepEqual(p.built().map((one) => one.data.commit), [gitIn(p.wt, "rev-parse", "HEAD").trim()]);
  const next = p.run("next", [], { cwd: p.main });
  assert.match(say(next), /card-reviewer/);
  assert.doesNotMatch(say(next), /trickster ship/, "no second ship");
});

test("journey hotfix-full: a diff that is no hotfix gets no built fact from ship", T, (t) => {
  const p = fullHotfix(t, 31);
  p.ship();
  assert.deepEqual(p.built(), []);
});
