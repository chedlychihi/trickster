// #84 Part 0, the security pre-check's rows (docs/specs/orchestrator-guardrails-parts.md "Part 0"; the threat classes of
// 84-threats-security-reviewer.md): the ruling is the owner's. A subagent never answers (fact-guard and the call log), the
// question is never closed or reset by a tick, a resolve, a hand-made step or a forced merged fact, the dashboard's answer
// needs the page's same-origin bar, a hostile drop reason stays one gh argument, and accept ships nothing.
// Choices of these tests (not fixed by the spec): the hook's question step carries `by: "hook"`; the answered question's
// reset needs `doneBy: "owner"` and a decision entry. Counting, lens, races: guardrails-counting.test.js.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, gitIn } = require("../helpers/project");
const live = require("../helpers/dashboard-live");
const { rounding, asking } = require("../helpers/guardrails");
const { logCall, storyText } = require("../../scripts/story/call-log");

const T = { timeout: 180000 };
const say = (run) => `${run.stdout}\n${run.stderr}`;
const GUARD = path.join(ROOT, "scripts", "hooks", "fact-guard.js");
const guard = (p, command, extra = {}) => spawnSync(process.execPath, [GUARD], { input: JSON.stringify({ cwd: p.main, hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command }, ...extra }),
  cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 60000, env: { ...process.env, CLAUDE_PROJECT_DIR: p.main } });
const closes = (p) => p.calls().filter((args) => args[0] === "pr" && args[1] === "close");
const hookQuestions = (p) => p.item().steps.filter((step) => step.by === "hook" && step.type === "question" && !step.done);

// ---------- class 3: an agent never answers for the owner

test("fact-guard refuses a subagent's story answer, in each form; the main conversation's passes", T, (t) => {
  const p = rounding(t);
  for (const command of ['trickster story answer 1.3 "accept"', "node bin/trickster.js story answer 1.3 more", 'trickster story "answer" 1.3 more', "cd x && trickster story answer 1.3 more"]) {
    const refused = guard(p, command, { agent_id: "b1", agent_type: "trickster:builder" });
    assert.equal(refused.status, 2, `${command}: ${refused.stderr}`);
    assert.match(refused.stderr, /^Blocked:/);
    assert.equal(guard(p, command).status, 0, `${command}: no agent_id, the main conversation`);
  }
});

test("the call log covers story answer, and a CLI run right after a subagent's logged answer call is refused, the question kept open", T, (t) => {
  const p = asking(t);
  const cmd = storyText(`trickster story answer 1.${p.step.id} "accept"`);
  assert.match(String(cmd), /story answer/);
  logCall(p.state, { agent: "builder", cwd: p.main, cmd });
  const done = p.answer("accept");
  assert.notEqual(done.status, 0, say(done));
  assert.equal(p.open().length, 1);
  assert.equal(p.ideas().length, 0);
});

test("a free-text CLI answer to a round-cap question is refused naming the four answers; the question stays open", T, (t) => {
  const p = asking(t);
  const done = p.answer("maybe");
  assert.notEqual(done.status, 0, say(done));
  for (const word of ["more", "accept", "split", "drop"]) assert.ok(say(done).includes(word), say(done));
  assert.equal(p.open().length, 1);
});

// ---------- class 4: only an owner's answer closes or resets the question

test("a tick, a step-done by owner and a resolve of the round-cap question are refused: it stays open", T, (t) => {
  const p = asking(t);
  const id = String(p.step.id);
  for (const args of [["tick", "1", id, "--by", "owner"], ["step-done", "1", id, "--by", "owner"], ["resolve", `1.${id}`, "wont-do", "--reason", "x"], ["resolve", `1.${id}`, "duplicate", "--to", "1"]]) {
    const done = p.run("story", args, { cwd: p.main });
    assert.notEqual(done.status, 0, `${args.join(" ")}: ${say(done)}`);
    assert.equal(p.open().length, 1, args.join(" "));
  }
});

test("a hand-made Round cap question, answered, resets nothing: the next third round still asks", T, (t) => {
  const p = rounding(t);
  p.rounds(2);
  assert.equal(p.story(["step", "add", "1", "question", "Round cap: #1 still CHANGES after 2 fix rounds. Open findings: x.js:1 y"]).status, 0);
  const forged = p.item().steps.at(-1).id;
  p.run("story", ["answer", `1.${forged}`, "more"], { cwd: p.main });
  p.fix();
  p.changes(["src/f3.js:3 problem 3"]);
  assert.equal(hookQuestions(p).length, 1, JSON.stringify(p.item().steps));
});

test("a forced merged fact on the story, or on another story, resets nothing: the third round still asks", T, (t) => {
  const p = rounding(t);
  assert.equal(p.story(["add", "Other", "--kind", "chore"]).status, 0);
  p.rounds(2);
  for (const id of ["1", "2"]) assert.equal(p.story(["fact", id, "merged", "--force", "test: repair é", "--data", '{"pr":9}']).status, 0);
  p.fix();
  p.changes(["src/f3.js:3 problem 3"]);
  assert.equal(p.open().length, 1);
});

// ---------- class 3: the dashboard's answer needs the page's same-origin bar

test("the dashboard answer to a round-cap question without Sec-Fetch-Site same-origin is 403: the question stays open", T, async (t) => {
  const p = asking(t);
  const dashboard = await live.serve(t, p.main);
  const origin = `http://127.0.0.1:${dashboard.address().port}`;
  const body = () => ({ text: "more", expect: p.item().updatedAt });
  const route = "/api/stories/1/answer";
  assert.equal((await live.ask(dashboard, route, { method: "POST", token: live.TOKEN, body: body() })).status, 403, "the token alone");
  assert.equal((await live.ask(dashboard, route, { method: "POST", token: live.TOKEN, origin, body: body() })).status, 403, "no Sec-Fetch-Site");
  assert.equal(p.open().length, 1);
  const page = await live.ask(dashboard, route, { method: "POST", token: live.TOKEN, origin, headers: { "sec-fetch-site": "same-origin" }, body: body() });
  assert.equal(page.status, 200, page.body);
  assert.equal(p.open().length, 0);
});

// ---------- class 5 and 6: gh gets one argument, and only the linked PR; accept ships nothing

test("a hostile drop reason reaches gh as one --comment argument, never a flag; the branch is kept", T, (t) => {
  const p = asking(t);
  const reason = '--delete-branch "q" $(calc) %PATH% `x`';
  const done = p.answer(`drop: ${reason}`);
  assert.equal(done.status, 0, say(done));
  const [close, ...more] = closes(p);
  assert.equal(more.length, 0);
  assert.equal(close.find((arg) => arg.startsWith("--comment=")).slice("--comment=".length), p.item().resolution.reason);
  assert.ok(p.item().resolution.reason.includes("--delete-branch"));
  assert.equal(close.filter((arg) => arg.includes("--delete-branch")).length, 1, "only inside the comment");
  assert.equal(gitIn(p.main, "rev-parse", "--verify", "--quiet", "refs/heads/feature/x").trim(), p.head(), "branch kept");
});

test("drop closes only the story's linked PR: a second open PR stays open", T, (t) => {
  const p = asking(t);
  assert.equal(p.answer("drop: no longer needed").status, 0);
  assert.deepEqual(closes(p).map((args) => args[2]), ["7"]);
  const prs = JSON.parse(fs.readFileSync(p.file, "utf8"));
  assert.deepEqual(prs.map((one) => [one.number, one.state]), [[7, "CLOSED"], [8, "OPEN"]]);
});

test("drop with no linked PR makes no gh close call and still resolves the story wont-do", T, (t) => {
  const p = rounding(t);
  p.rounds(2);
  p.fix();
  p.changes(["src/f3.js:3 problem 3"]);
  assert.equal(p.answer("drop: nothing was shipped").status, 0);
  assert.equal(closes(p).length, 0);
  assert.equal(p.item().resolution.kind, "wont-do");
});

test("accept ships and merges nothing: no shipped or merged fact, no PR created, no auto-ship started", T, (t) => {
  const p = asking(t);
  assert.equal(p.answer("accept").status, 0);
  assert.deepEqual([p.factsOf("shipped").length, p.factsOf("merged").length], [0, 0]);
  assert.equal(p.calls().filter((args) => args[1] === "create").length, 0);
  assert.equal(fs.existsSync(path.join(p.state, "auto-ship-1.log")), false);
  assert.deepEqual(p.notes().filter((text) => !/skipped/.test(text)), []);
});

// ---------- class 8: Away and attended alike, no auto-ship while the question is open

test("an APPROVED on a new head while the question is open starts no auto-ship", T, (t) => {
  const p = asking(t);
  p.fix();
  p.verdict("card-reviewer", "APPROVED");
  assert.equal(fs.existsSync(path.join(p.state, "auto-ship-1.log")), false);
  assert.deepEqual(p.notes().filter((text) => !/skipped/.test(text)), [], p.notes().join("\n"));
  assert.equal(p.open().length, 1, "the question is still open");
});

// ---------- fix round 1 (security review at 70b86cf)

test("an agent's story set --pr to another branch's PR, then the owner's drop: no close call, PR 8 stays open, the story is wont-do", T, (t) => {
  const p = rounding(t);
  p.rounds(2);
  p.fix();
  p.changes(["src/f3.js:3 problem 3"]);
  const pr = (number, branch) => ({ number, state: "OPEN", title: "Other", headRefName: branch, headRefOid: p.head(), baseRefName: "main" });
  require("../helpers/ship").put(p.dir, "github.json", JSON.stringify([pr(8, "feature/other")]));
  assert.equal(p.story(["set", "1", "--pr", "8"]).status, 0);
  const done = p.answer("drop: not needed");
  assert.equal(done.status, 0, say(done));
  assert.equal(closes(p).length, 0, JSON.stringify(p.calls()));
  assert.equal(JSON.parse(fs.readFileSync(p.file, "utf8"))[0].state, "OPEN");
  assert.equal(p.item().resolution.kind, "wont-do");
  assert.match(say(done), /no PR/);
});

test("a hand-made Round cap question answered accept writes no approved fact and no Inbox idea", T, (t) => {
  const p = rounding(t);
  p.rounds(1);
  assert.equal(p.story(["step", "add", "1", "question", "Round cap: #1 still CHANGES after 2 fix rounds. Open findings: x.js:1 y"]).status, 0);
  const forged = p.item().steps.at(-1).id;
  p.run("story", ["answer", `1.${forged}`, "accept"], { cwd: p.main });
  assert.equal(p.factsOf("approved").length, 0);
  assert.equal(JSON.parse(fs.readFileSync(path.join(p.state, "stories.json"), "utf8")).items.filter((one) => one.stage === "inbox").length, 0);
});
