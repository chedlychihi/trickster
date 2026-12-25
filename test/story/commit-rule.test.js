// #1307 part A (docs/specs/trial-finds.md, values 5 to 8, journey "rule"): a project whose commit rule accepts only `type: subject`.
// The rule is a real commit-msg hook (test/helpers/commit-hook.js). Titles: test/ship/commit-rule-titles.test.js. The fact:
// test/story/fact-recording.test.js. Codex: test/codex/codex-collect-gaps.test.js, codex-partial.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, project, minimalConfig, gitIn } = require("../helpers/project");
const { inbox, idea } = require("../helpers/inbox-work");
const { readySpec, critic } = require("../helpers/spec-ready");
const { commitHook, flat, WHY } = require("../helpers/commit-hook");
const { openStore } = require("../../scripts/story/store");
const { branchCommits, testsFirst } = require("../../scripts/checks/feature-tests");

const T = { timeout: 300000 };
const WORDS = "Spec: agreed on docs/specs/ready-1.md (#1)";

/** story #1 on feature/x, its spec one `spec-ready --agreed` away from done */
function agreeable(t, { file } = {}) {
  const p = inbox(t, [idea(1, { kind: "feature", link: { branch: "feature/x" } })]);
  const draft = readySpec(p, 1, { branch: "feature/x", file, critique: false });
  assert.equal(critic(p, draft, { id: 1, findings: 1 }).status, 0);
  readySpec(p, 1, { branch: "feature/x", file, at: draft.sha.slice(0, 9), owner: null });
  p.agree = (...more) => p.cli(["spec-ready", "1", "--agreed", ...more]);
  p.message = () => p.git("-C", p.wt, "log", "-1", "--format=%B").replace(/\r/g, "").trimEnd();
  return p;
}

test("spec-ready with no commit rule commits today's words", T, (t) => {
  const p = agreeable(t);
  const done = p.agree();
  assert.equal(done.status, 0, done.stderr);
  assert.equal(p.message(), WORDS);
});

test("spec-ready in a strict project is refused once, then commits as chore: with today's words in the body", T, (t) => {
  const p = agreeable(t);
  const hook = commitHook(p.main);
  const done = p.agree();
  assert.equal(done.status, 0, done.stderr);
  const chore = "chore: spec: agreed on docs/specs/ready-1.md (#1)";
  assert.equal(p.message().split("\n")[0], chore);
  assert.ok(p.message().split("\n").slice(1).join("\n").includes(WORDS), p.message());
  assert.deepEqual(hook.asked().map((one) => [one.head, one.ok]), [[WORDS, false], [chore, true]]);
});

test("a long chore: header is cut at 100 characters and the body keeps every word in lines of at most 100", T, (t) => {
  const file = `${"a-long-spec-name-".repeat(4)}cart.md`;
  const p = agreeable(t, { file });
  commitHook(p.main);
  const done = p.agree();
  assert.equal(done.status, 0, done.stderr);
  const lines = p.message().split("\n");
  assert.equal(lines[0].length, 100);
  assert.ok(lines.every((line) => line.length <= 100), p.message());
  assert.ok(flat(p.message()).includes(`Spec: agreed on docs/specs/${file} (#1)`));
});

test("a rule that refuses both forms leaves the spec unchanged, names the hook's line and --subject; --subject then commits", T, (t) => {
  const p = agreeable(t);
  commitHook(p.main, "^JIRA-\\d+ ");
  const before = p.git("-C", p.wt, "rev-parse", "HEAD").trim();
  const refused = p.agree();
  assert.notEqual(refused.status, 0, refused.stdout);
  assert.ok(refused.stderr.includes(WHY), refused.stderr);
  assert.match(refused.stderr, /--subject/);
  assert.equal(p.git("-C", p.wt, "rev-parse", "HEAD").trim(), before);
  assert.equal(p.git("-C", p.wt, "status", "--porcelain").trim(), "");
  const done = p.agree("--subject", "JIRA-7 agree the cart spec");
  assert.equal(done.status, 0, done.stderr);
  assert.deepEqual(p.message().split("\n").filter(Boolean).slice(0, 2), ["JIRA-7 agree the cart spec", WORDS]);
});

// ---------- the label in the body, at its readers

const CARD = require("../helpers/card").smallCard({ change: "The cart total" });
const LABELLED = "test: cart totals\n\nThe totals fail today.\nMore on why.\n\nTests first: cart totals (failing)";
const OK = /^Order: a .*comes before the code/;

/** a branch `b` from main with `commits` ([message, ...files]) → { shas, order(): card review's Order line, qualifying(): the gate's commits } */
function branch(t, commits) {
  const p = project(t, { config: minimalConfig({ branches: { base: "main" } }) });
  p.git("switch", "-q", "-c", "b");
  const shas = commits.map(([message, ...files]) => {
    for (const file of files) { fs.mkdirSync(path.dirname(path.join(p.main, file)), { recursive: true }); fs.appendFileSync(path.join(p.main, file), "\n"); }
    p.git("add", "-A"); p.git("commit", "-qm", message);
    return p.git("rev-parse", "HEAD").trim();
  });
  p.git("switch", "-q", "main");
  const card = path.join(p.dir, "card.md"), stat = path.join(p.dir, "stat.txt");
  fs.writeFileSync(card, CARD); fs.writeFileSync(stat, "");
  const cli = path.join(ROOT, "bin", "trickster.js");
  const order = () => spawnSync(process.execPath, [cli, "story", "card", "review", card, stat, "--base", "main", "--branch", "b"], { cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 120000 })
    .stdout.split("\n").find((line) => line.startsWith("Order:"));
  const qualifying = () => { const store = openStore(p.main); return testsFirst(branchCommits(p.main, store, "b"), store.config).tests.map((one) => one.hash); };
  return { shas, order, qualifying };
}

test("a Tests first: line anywhere in the body counts for the merge gate and the card order", T, (t) => {
  const p = branch(t, [[LABELLED, "test/cart.test.js"], ["feat: cart", "src/cart.js"]]);
  assert.deepEqual(p.qualifying(), [p.shas[0]]);
  assert.match(p.order(), OK);
});

test("the label must start its line, and after the first code commit it does not count", T, (t) => {
  const middle = branch(t, [["test: cart\n\nno Tests first: here", "test/cart.test.js"]]);
  assert.deepEqual(middle.qualifying(), []);
  assert.doesNotMatch(middle.order(), OK);
  const late = branch(t, [["feat: cart", "src/cart.js"], [LABELLED, "test/cart.test.js"]]);
  assert.deepEqual(late.qualifying(), []);
  assert.match(late.order(), /changes code before/);
});

test("card order skips a labelled commit that touches no test file", T, (t) => {
  const p = branch(t, [["docs: how\n\nTests first: comes next", "docs/how.md"], [LABELLED, "test/cart.test.js"]]);
  assert.match(p.order(), OK);
});

test("card order refuses a labelled commit that also changes code, judged as the gate judges code", T, (t) => {
  const code = branch(t, [[LABELLED, "test/cart.test.js", "src/cart.js"]]);
  assert.deepEqual(code.qualifying(), [], "no tests before the first code commit");
  assert.doesNotMatch(code.order(), OK);
  const config = branch(t, [[LABELLED, "test/cart.test.js", "settings.json"]]);
  assert.match(config.order(), OK, "a .json file is no code for the gate");
});

test("card order sees a code file with a non-ASCII name before the tests", T, (t) => {
  const p = branch(t, [["feat: cart", "src/hé.js"], [LABELLED, "test/cart.test.js"]]);
  assert.match(p.order(), /changes code before/);
});

// ---------- setup's first commit

test("setup's first commit in a strict project is chore: set up trickster", T, (t) => {
  const p = project(t);
  const main = path.join(p.dir, "fresh é");
  fs.mkdirSync(main);
  gitIn(main, "init", "-q", "-b", "main");
  for (const [key, value] of [["user.email", "t@example.com"], ["user.name", "t"], ["commit.gpgsign", "false"]]) gitIn(main, "config", key, value);
  fs.writeFileSync(path.join(main, "trickster.config.json"), minimalConfig());
  commitHook(main);
  const said = [], say = (line) => said.push(line);
  const code = require("../../scripts/install/fresh-repo").after(main, { commit: true }, { out: say, err: say, env: process.env });
  assert.equal(code, 0, said.join("\n"));
  assert.equal(gitIn(main, "log", "-1", "--format=%s").trim(), "chore: set up trickster");
});
