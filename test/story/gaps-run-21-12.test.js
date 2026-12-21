// #1142 (docs/specs/workflow-gaps-run-21-12-hook-caller-iden.md) Parts A and B. Part A: the main conversation is not refused as
// "a subagent" while an agent runs (`lanes --unapproved`; the `story batch` verbs); Part B: a late verdict is judged against its own
// branch and a refusal names the brief form. Parts C to E: gaps-run-21-12-carry/-links/-related.test.js; rules: test/unit/gaps-run-21-12.test.js.
// Every call is logged by the real fact-guard hook (as the harness runs it) and run through the real CLI or hook, in a temp project with
// spaces and non-ASCII letters. GUARD marks a test that passes today (it holds the old behaviour); the others are red today.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { laneProject, CLI } = require("../helpers/lane-approval-chat");
const { setup, guardEnv, loggedCmd } = require("../helpers/story-facts-setup");
const { gating } = require("../helpers/review-gate");
const { put } = require("../helpers/ship");
const { storyText } = require("../../scripts/story/call-log");
const { appendFact } = require("../../scripts/story/facts");

const AGENT = { agent_id: "rev-1", agent_type: "trickster:card-reviewer" };
const shell = (p, command, extra = {}) => { const done = guardEnv(p, { tool_name: "Bash", tool_input: { command }, ...extra }); assert.equal(done.status, 0, done.stderr); };
/** a logged line of `agent` ("card-reviewer", or null: the main conversation) for `text`, as the hook would log it, `ago` ms ago */
const line = (p, agent, text, ago = 1000) => { fs.mkdirSync(p.state, { recursive: true }); loggedCmd(p, agent, ago, storyText(text)); };

// ---------- Part A: the caller is told by the harness's agent_id, now also for `lanes --unapproved`

test("A1: the main conversation's `trickster lanes --unapproved` is shown while a reviewer runs (a logged agent line in the window)", { timeout: 60000 }, (t) => {
  const p = laneProject(t);
  shell(p, "git status", AGENT); // the reviewer's own call: an agent line with no lanes text
  shell(p, "trickster lanes --unapproved"); // the main conversation's call, logged by the hook
  const done = p.show();
  assert.ok(!/refused for a subagent/.test(done.stderr), done.stderr);
  assert.equal(done.status, 0, done.stderr);
  assert.match(done.stdout, /Reply "approve lanes" within 1 hour/);
});

test("A1: the batch verbs: the main conversation's `story batch add|order|remove` with two reviewers running is accepted (GUARD: the logged text matches today)", { timeout: 60000 }, (t) => {
  // reproduction of the spec's A1 on the real hook and CLI: it does NOT fail today (see the report): the batch text is logged and matched,
  // so the batch verbs leave Spec value 2 unless the report's other cases show a refusal; this test holds the accepted behaviour.
  const p = setup(t);
  p.ok("add", "Second é");
  p.ok("batch", "set", "Night", "1");
  shell(p, "git status", AGENT);
  shell(p, "git log", { agent_id: "rev-2", agent_type: "trickster:security-reviewer" });
  for (const args of [["add", "2", "--why", "owner chose it é"], ["order", "2", "1"], ["remove", "2", "--why", "later é"]]) {
    shell(p, `trickster story batch ${args.join(" ")}`);
    const done = p.run("batch", ...args);
    assert.equal(done.status, 0, `${args[0]}: ${done.stderr}`);
  }
});

test("A2: an agent's lanes call stays refused with TRICKSTER_AGENT, and a call with no logged lanes line of its own while an agent runs (GUARD)", { timeout: 60000 }, (t) => {
  const p = laneProject(t);
  const named = spawnSync(process.execPath, [CLI, "lanes", "--unapproved"], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 60000, env: { ...process.env, TRICKSTER_AGENT: "card-reviewer" } });
  assert.equal(named.status, 1);
  assert.match(named.stderr, /refused for a subagent/);
  shell(p, "git status", AGENT); // a hook-blind call (no logged lanes text) while an agent line is in the window: the window rule refuses
  const blind = p.show();
  assert.equal(blind.status, 1, blind.stdout);
  assert.match(blind.stderr, /refused for a subagent/);
});

/** two lines of one verb at the very same instant: nothing tells them apart; `last` is the line written last, "main" or "agent" */
function sameSecond(p, text, last) {
  const at = new Date(Date.now() - 900).toISOString();
  fs.mkdirSync(p.state, { recursive: true });
  for (const agent of last === "main" ? ["card-reviewer", null] : [null, "card-reviewer"]) fs.appendFileSync(path.join(p.state, "hook-calls.jsonl"), `${JSON.stringify({ at, agent, cwd: p.main, cmd: storyText(text) })}\n`);
}

test("A2: same second, lanes: an agent line and a main line of one verb together: both refused (GUARD: the window rule refuses today)", { timeout: 60000 }, (t) => {
  const p = laneProject(t);
  sameSecond(p, "trickster lanes --unapproved", "main");
  const done = p.show();
  assert.equal(done.status, 1, done.stdout);
  assert.match(done.stderr, /refused for a subagent/);
});

test("A2: same second, batch, the agent's line written last: both refused (GUARD: the latest matching line, the agent's, decides today)", { timeout: 60000 }, (t) => {
  const p = setup(t);
  p.ok("batch", "set", "Night", "1");
  sameSecond(p, "trickster story batch order 1", "agent");
  assert.equal(p.run("batch", "order", "1").status, 1);
});

test("A2: same second, batch, the main conversation's line written last: both refused (red: today the latest matching line, the main's, passes)", { timeout: 60000 }, (t) => {
  const p = setup(t);
  p.ok("batch", "set", "Night", "1");
  sameSecond(p, "trickster story batch order 1", "main");
  const done = p.run("batch", "order", "1");
  assert.equal(done.status, 1, done.stdout);
  assert.match(done.stderr, /only the main conversation changes the plan/);
});

// ---------- Part B: a late verdict is judged against its own branch; the refusal names the brief form

/** story #1 at Waiting merge on PR #7 (feature/x, head p.pr, the local branch one commit ahead); a stale pr fact of another story's PR on top */
function late(t, stale) {
  const p = gating(t);
  p.pr = p.head();
  const pr = (number, branch, state = "OPEN", oid = p.pr) => ({ number, state, title: `PR ${number}`, headRefName: branch, headRefOid: oid, baseRefName: "main" });
  const facts = path.join(p.state, "facts.jsonl");
  const fact = (kind, data) => appendFact(facts, { story: "1", kind, by: "ship", via: "tool", data });
  fact("pr", { pr: 7, branch: "feature/x" });
  put(p.dir, "github.json", JSON.stringify([pr(7, "feature/x"), pr(5, "feature/older", "MERGED", "c".repeat(40)), pr(9, "feature/other", "OPEN", "d".repeat(40))]));
  put(p.state, "view.json", JSON.stringify({ at: new Date().toISOString(), prs: { 7: { state: "OPEN", branch: "feature/x" } }, branches: {} }));
  const raw = JSON.parse(fs.readFileSync(path.join(p.state, "stories.json"), "utf8"));
  for (const one of raw.items) if (one.id === 1) { one.link = { ...one.link, pr: 7 }; if (stale === "merged") one.reopenedPr = 5; }
  fs.writeFileSync(path.join(p.state, "stories.json"), JSON.stringify(raw, null, 2));
  if (stale === "merged") { fact("pr", { pr: 5, branch: "feature/older" }); fact("merged", { pr: 5 }); } // an older PR of the story, merged: its pr fact is the newest
  if (stale === "branch") fact("pr", { pr: 9, branch: "feature/other" }); // the newest pr fact is another branch's
  require("../../scripts/story/store").openStore(p.main).reconcile();
  p.fix();
  assert.notEqual(p.head(), p.pr);
  assert.equal(require("../../scripts/story/store").openStore(p.main).read().items.find((one) => one.id === 1).stage, "merge");
  return p;
}

test("B1: a resumed reviewer under a story whose newest pr fact is a merged PR: the verdict is recorded at the brief branch's local head, the merged PR is not read", { timeout: 120000 }, (t) => {
  const p = late(t, "merged");
  p.verdict("card-reviewer", "APPROVED", { sha: p.head() });
  assert.deepEqual(p.verdicts().map((one) => [one.data.verdict, one.data.sha]), [["APPROVED", p.head()]], JSON.stringify(p.item().log.filter((one) => one.type === "finding")));
});

test("B1: the newest pr fact names another branch than the brief's: it is skipped, the story's own PR head judges the verdict", { timeout: 120000 }, (t) => {
  const p = late(t, "branch");
  p.verdict("card-reviewer", "APPROVED", { sha: p.pr });
  assert.deepEqual(p.verdicts().map((one) => [one.data.verdict, one.data.sha]), [["APPROVED", p.pr]], JSON.stringify(p.item().log.filter((one) => one.type === "finding")));
});

/** a reviewer starts on `prompt` and reports APPROVED at the head → the findings the refusal left on the story */
function refusedBrief(t, prompt) {
  const p = gating(t);
  const started = p.hook({ hook_event_name: "PreToolUse", tool_name: "Agent", tool_input: { subagent_type: "trickster:card-reviewer", prompt } });
  assert.equal(started.status, 0, started.stderr);
  p.stop("card-reviewer", `APPROVED: reviewed é\nProcesses left: none\nverdict: APPROVED sha=${p.head()}`);
  assert.deepEqual(p.verdicts(), []);
  return p.findings().map((one) => `${one.text || ""} ${one.why || ""} ${JSON.stringify(one)}`).join("\n");
}

test("B2: a brief with no `Job card on story #N, branch B` line: the refusal names the form and the story id", { timeout: 120000 }, (t) => {
  const text = refusedBrief(t, "Review story #1 please é. Read it with: trickster story card show 1");
  assert.match(text, /does not resolve/);
  assert.ok(text.includes('start the brief with "Job card on story #1, branch <branch>"'), text);
  assert.ok(text.includes("trickster story card brief 1"), text);
});

test("B2: a brief whose branch is not a local branch: the refusal says so", { timeout: 120000 }, (t) => {
  const text = refusedBrief(t, "Job card on story #1, branch feature/gone. Read it with: trickster story card show 1");
  assert.ok(text.includes("branch feature/gone is not a local branch here"), text);
});
