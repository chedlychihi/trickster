// #1386 part B (docs/specs/review-notes.md, Spec values 3 and 4, Test plan "fact to come"): the builder's end check does not
// stop on a tests-written fact only its own report records; every other check and ship still do; a built hand-back that
// forgot the line is asked for it once.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { templateSet, gitIn, ROOT } = require("../helpers/project");
const { parallel } = require("../helpers/parallel-builds");
const { put } = require("../helpers/lanes");
const { both } = require("../helpers/ci-clock");
const { gating } = require("../helpers/review-gate");
const { NAMES } = require("../helpers/ci-clock");
const Facts = require("../../scripts/story/facts");

const T = { timeout: 300000 };
const tpls = templateSet(), hookTpls = templateSet();
test.after(() => { tpls.dispose(); hookTpls.dispose(); });

const COMING = /#1: tests-written not recorded yet; your report must end with fact: tests-written branch=\S+ commit=\S+ failing=\S+; ship asks for it/;
const MISSING = /missing tests-written fact/;
const END = ["--no-post", "--story", "1"];

test("fact to come: the end check is green with the tests commit and no fact; every other check, the full chain and a wrong fact stay red", T, (t) => {
  // builderCheck none: the end check runs the gates and no lane (end-check.js); with --all it is check.js's own run
  const p = parallel(t, { template: tpls, prGate: { ci: "github", requiredChecks: NAMES, testsFirst: ["feature", "fix"] },
    work: { profiles: { normal: { builderCheck: "none", builderCheckOn: "pc" } } } });
  p.story({ files: ["test/x.test.js", "src/x.js"], branch: "feature/x", tree: false, kind: "feature" });
  const say = (command, args) => { const run = p.run(command, args); return { status: run.status, out: p.say(run) }; };
  const red = (command, args, why) => { const run = say(command, args); assert.notEqual(run.status, 0, `${why}: ${run.out}`); assert.match(run.out, MISSING, why); };
  const green = (args, why) => { const run = say("check", args); assert.equal(run.status, 0, `${why}: ${run.out}`); assert.match(run.out, COMING, why); };
  const edit = (change) => p.store.change((list) => ({ list: { ...list, items: list.items.map((one) => (one.id === 1 ? change(one) : one)) } }));

  gitIn(p.wt, "switch", "-q", "-c", "feature/y", "main");
  p.commit("src/x.js", "module.exports = 1;\n", "code first é");
  red("check", END, "no qualifying Tests first: commit");
  gitIn(p.wt, "switch", "-q", "feature/x");
  p.commit("test/x.test.js", 'require("node:test")("x é", () => {});\n', "Tests first: x (failing)");
  const code = p.commit("src/x.js", "module.exports = 1;\n", "x é");

  red("check", ["--story", "1"], "a check without --no-post");
  red("check", ["--light", "--story", "1"], "a light check");
  red("story", ["check-tests", "1"], "the merge's own inspection");
  red("ship", p.args, "ship's own call");
  edit((one) => ({ ...one, route: { path: "risky" } }));
  red("check", END, "the full chain");
  edit(({ route, ...one }) => one);

  green(END, "the end check");
  green(["--all", ...END], "the end check with --all");
  edit((one) => ({ ...one, kind: "chore" }));
  green(END, "a chore that holds code");

  Facts.appendFact(path.join(p.state, "facts.jsonl"), { story: "1", kind: "tests-written", by: "hook", via: "tool", data: { branch: "feature/x", commit: code, failing: 1 } });
  const wrong = say("check", END);
  assert.notEqual(wrong.status, 0, wrong.out);
  assert.match(wrong.out, /not a qualifying Tests first: commit/);
});

test("fact to come: the end check on GitHub is green without the fact and names it", T, (t) => {
  const p = parallel(t, { template: tpls, prGate: { ci: "github", requiredChecks: NAMES, testsFirst: ["feature"] },
    work: { profiles: { normal: { builderCheck: "touched" } } } });
  p.story({ files: ["test/x.test.js", "src/x.js"], branch: "feature/x", tree: false, kind: "feature" });
  p.commit("test/x.test.js", 'require("node:test")("x é", () => {});\n', "Tests first: x (failing)");
  p.commit("src/x.js", "module.exports = 1;\n", "x é");
  p.env = { ...p.env, TRICKSTER_GH: path.join(ROOT, "test/helpers/fake-gh-draft.js"), TRICKSTER_CHECK_GITHUB_TIMES: JSON.stringify({ wait: 0.4, start: 0.3, poll: 0.05 }),
    TRICKSTER_AGENT: "", CLAUDECODE: "", CLAUDE_PROJECT_DIR: p.main };
  put(p.dir, "github.json.checks", JSON.stringify({ 1: both() }));
  const set = p.run("work", ["--checks", "github"]);
  assert.equal(set.status, 0, p.say(set));
  const run = p.run("check", END);
  assert.equal(run.status, 0, p.say(run));
  assert.match(p.say(run), COMING);
  assert.match(p.say(run), /Check green on GitHub/);
});

test("fact to come: a built hand-back without the tests line is asked for it once", T, (t) => {
  const p = gating(t, { template: hookTpls });
  const file = path.join(p.main, "trickster.config.json"), config = JSON.parse(fs.readFileSync(file, "utf8"));
  fs.writeFileSync(file, JSON.stringify({ ...config, prGate: { ...config.prGate, testsFirst: ["feature"] } }, null, 2));
  // started while the story is still a chore: a feature's start wants a spec
  const started = p.start("builder");
  assert.equal(started.status, 0, started.stderr);
  require("../../scripts/story/store").openStore(p.main).change((list) => ({ list: { ...list, items: list.items.map((one) => ({ ...one, kind: "feature" })) } }));
  const tests = p.commit("test/x.test.js", 'require("node:test")("x é", () => {});\n', "Tests first: x (failing)");
  p.commit("src/x.js", "module.exports = 1;\n", "x é");
  p.addRuns([p.checkRow()]);
  const built = `fact: built branch=feature/x commit=${p.head()}`;
  const handBack = (id, lines) => p.hook({ hook_event_name: "PreToolUse", tool_name: "SubagentHandback", agent_type: "trickster:builder", agent_id: id,
    tool_input: { message: ["DONE: built é", "Not run: none", "Processes left: none", ...lines].join("\n") } });

  const whole = handBack("builder-whole", [`fact: tests-written branch=feature/x commit=${tests} failing=1`, built]);
  assert.equal(whole.status, 0, `the line is there: ${whole.stderr}`);
  const asked = handBack("builder-short", [built]);
  assert.equal(asked.status, 2, "asked for the line");
  assert.match(asked.stderr, /fact: tests-written branch=/);
  const again = handBack("builder-short", [built]);
  assert.equal(again.status, 0, `asked once only: ${again.stderr}`);
});
