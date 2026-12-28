// #1151 value 6 (docs/specs/board-keeps-itself.md, journey low-gate): a merge waits while a low has no answer, at night
// too, and reads them once more right before it merges. The low facts carry what value 5 names: file, text, sha, risk.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { until } = require("../helpers/ship");
const { train, say } = require("../helpers/merge-train");
const { hosted, refused } = require("../helpers/ci-hosted");
const { both } = require("../helpers/ci-clock");
const { inbox, story, line } = require("../helpers/inbox-work");
const { cli } = require("../helpers/switch");
const { templateSet } = require("../helpers/project");

const tpls = templateSet(); // the file's fixtures, built once
test.after(() => { tpls.check(); tpls.dispose(); });

const low = (sha, text = "rounds wrong") => ({ file: "A/pr1.txt", text, sha, risk: true });
const ANSWER = /story low 1\.1\b/;

test("an undecided low stops merge, auto merge at night and the train, each naming its command; answered, it merges", { timeout: 300000 }, (t) => {
  const p = train(t, [{}, {}], { template: tpls });
  p.fact(1, "low", "codex", low(p.heads[0]));
  const own = { ...p.env, TRICKSTER_AGENT: "" };
  const holds = (run) => { assert.match(say(run), ANSWER); assert.equal(p.states()[1], "OPEN", say(run)); };
  const single = p.run("merge", ["1"]);
  assert.equal(single.status, 1, say(single));
  holds(single);
  const later = new Date(Date.now() + 2 * 36e5);
  for (const args of [["autoMerge", "on"], ["nightRun", `${String(later.getHours()).padStart(2, "0")}:${String(later.getMinutes()).padStart(2, "0")}`]]) {
    const set = cli(["switch", ...args], p.wt, own);
    assert.equal(set.status, 0, say(set));
  }
  p.asked("1 --auto");
  holds(p.run("merge", ["1", "--auto"]));
  holds(p.train());
  const answered = p.run("story", ["low", "1.1", "drop not worth it"], { env: own });
  // a risk is never dropped (value 5): it becomes an idea
  assert.notEqual(answered.status, 0, say(answered));
  const filed = p.run("story", ["low", "1.1", "idea"], { env: own });
  assert.equal(filed.status, 0, say(filed));
  const done = p.run("merge", ["1"]);
  assert.equal(done.status, 0, say(done));
  assert.equal(p.states()[1], "MERGED");
});

test("a low that arrives while the merge waits for CI refuses the merge", { timeout: 240000 }, (t) => {
  // the hook is source text run in the CLI process: it writes the low fact beside the fake gh file, then turns CI green
  const arrive = new Function("n", "tools", `if (n !== 1) return;
    const state = path.join(path.dirname(file), "my project", ".trickster", "facts.jsonl");
    fs.appendFileSync(state, JSON.stringify({ ts: new Date().toISOString(), story: "1", kind: "low", by: "codex", data: ${JSON.stringify(low("a".repeat(40)))} }) + "\\n");
    tools.green();`);
  const p = hosted(t, { checks: both("pending"), on: arrive });
  assert.equal(p.run("story", ["add", "A change", "--kind", "chore", "--branch", "feature/x"], { cwd: p.main }).status, 0);
  refused(p, p.run("merge", ["1"]), ANSWER);
  assert.ok(p.waits() >= 1, "it did wait");
});

test("a low that arrives while the train runs takes that one PR out, the others merge", { timeout: 300000 }, async (t) => {
  const p = train(t, [{}, { files: { "A/pr2.txt": "change 2\n", hold: "1\n" } }, {}], { template: tpls });
  const common = path.join(p.main, ".git");
  p.asked("--train");
  const running = p.start("merge", ["--train"]);
  await until(() => fs.existsSync(path.join(common, "lane-held"))); // the gate runs: the start's own check is behind it
  p.fact(2, "low", "codex", low(p.heads[1]));
  fs.writeFileSync(path.join(common, "lane-release"), "");
  const ended = await running.done;
  assert.deepEqual(p.states(), { 1: "MERGED", 2: "OPEN", 3: "MERGED" }, ended.output);
  assert.match(ended.output, /PR #2 left the train[^\n]*story low 2\.1\b/);
});

test("after a merge on GitHub, story status names the undecided low until it is answered", { timeout: 120000 }, (t) => {
  const data = { pr: 5, base: "main", sha: "a".repeat(40) };
  const merged = [story(41, { link: { pr: 5, branch: "feature/s41" } })];
  const p = inbox(t, merged, { template: tpls, unseen: true, facts: [line(41, "low", { ...low("a".repeat(40)), risk: false }), line(41, "merged", data)] });
  assert.equal(p.cli(["orchestrate", "--fix", "--no-status"]).status, 0);
  assert.match(p.cli(["status"]).stdout, /\b41\.1\b/);
  const answered = p.cli(["low", "41.1", "drop not worth it"]);
  assert.equal(answered.status, 0, answered.stderr);
  assert.doesNotMatch(p.cli(["status"]).stdout, /\b41\.1\b/);
});
