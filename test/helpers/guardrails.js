// Shared by test/story/guardrails-rounds.test.js and guardrails-answers.test.js (#84 Part 0, docs/specs/orchestrator-
// guardrails-parts.md): story #1 on branch feature/x (test/helpers/review-hook.js `approving`), reviewers reporting
// through the real agents-status hook, rounds of CHANGES on distinct heads, and the round-cap question's reads.
// Choices of these tests (not fixed by the spec): the findings of a report are its `<file>:<line> <problem>` lines (a
// leading "- " allowed); the open findings of the question are those reported on its sha; the question is the open
// `question` step whose text starts "Round cap: #<id>".
const { gitIn } = require("./project");
const path = require("node:path");
const { approving } = require("./review-hook");
const { put } = require("./ship");

const FIRST_LINE = "reviewed é";

/** story #1 with its hand-off; an auto-ship attempt logs a line and starts nothing */
function rounding(t, options) { // options: { template } as approving takes it (#966)
  const p = approving(t, options);
  p.env.TRICKSTER_AUTO_SHIP_EXEC = path.join(p.dir, "no such node é", "node.exe");
  let count = 0;
  p.head = () => gitIn(p.wt, "rev-parse", "HEAD").trim();
  /** one reviewer started and stopped with `message` as its last message → the stop's run */
  p.say = (role, message, { branch = "feature/x", brief } = {}) => {
    const started = p.hook({ hook_event_name: "PreToolUse", tool_name: "Agent", tool_input: { subagent_type: `trickster:${role}`,
      prompt: `Job card on story #1, branch ${branch}. Read it with: trickster story card show 1${brief ? `\n${brief}` : ""}` } });
    if (started.status !== 0) throw new Error(`start: ${started.stderr}`);
    const stop = p.hook({ hook_event_name: "SubagentStop", agent_type: `trickster:${role}`, agent_id: `${role}-${++count}`, last_assistant_message: message });
    if (stop.status !== 0) throw new Error(`stop: ${stop.stderr}`);
    return stop;
  };
  /** a report: first line, the findings, "Processes left", the verdict line (`line` replaces it, "" drops it) */
  p.verdict = (role, verdict, { sha = p.head(), findings = [], line, brief, branch } = {}) => p.say(role, [`${verdict}: ${FIRST_LINE}`, ...findings, "Processes left: none",
    line ?? `verdict: ${verdict} sha=${sha}`].filter(Boolean).join("\n"), { brief, branch });
  p.changes = (findings = [], role = "card-reviewer") => p.verdict(role, "CHANGES", { findings });
  p.fix = () => p.commit("A/input.txt", `fix ${++count} é`);
  /** `n` CHANGES rounds, each on its own head (a fix commit between them); the last head stays the branch's head */
  p.rounds = (n) => { for (let at = 1; at <= n; at += 1) { p.changes([`src/f${at}.js:${at} problem ${at}`]); if (at < n) p.fix(); } };
  p.questions = () => p.item().steps.filter((step) => step.type === "question" && /^Round cap: #1/.test(step.text));
  p.open = () => p.questions().filter((step) => !step.done);
  p.answer = (text, env = p.env) => p.run("story", ["answer", `1.${p.open()[0].id}`, text], { cwd: p.main, env });
  p.verdicts = () => p.factsOf("verdict");
  p.findings = () => p.item().log.filter((entry) => entry.type === "finding"); // the story's finding log entries (#438 Fix 9b tests)
  return p;
}

const LAST = ["src/f3.js:3 problem 3", "src/s.js:4 security finding"];

/** #1493: the one refusal of any other answer, how to split and how to stop in it (the story's number or `<id>`) */
const REFUSAL = /A round-cap question is answered with more or accept\. Split: trickster story idea "<text>" --from (?:<id>|\d+)\. Stop: close its PR, then trickster story end (?:<id>|\d+) dropped --why "<reason>"/;

/** story #1 asked at the round cap: three CHANGES heads, the last with two findings, PR #7 linked and open (and PR #8, not its) */
function asking(t) {
  const p = rounding(t);
  p.rounds(2);
  p.fix();
  p.changes([LAST[0]]);
  p.changes([LAST[1]], "security-reviewer");
  if (p.open().length !== 1) throw new Error("the question is not open");
  const pr = (number, branch) => ({ number, state: "OPEN", title: "A change", headRefName: branch, headRefOid: p.head(), baseRefName: "main" });
  put(p.dir, "github.json", JSON.stringify([pr(7, "feature/x"), pr(8, "feature/other")]));
  // the PR link a ship tool wrote (a non-forced pr fact: the drop closes only such a PR)
  require("../../scripts/story/facts").appendFact(path.join(p.state, "facts.jsonl"), { story: p.verdicts()[0].story, kind: "pr", by: "ship", via: "tool", data: { pr: 7, branch: "feature/x" } });
  require("../../scripts/story/store").openStore(p.main).reconcile();
  p.step = p.open()[0];
  p.items = () => JSON.parse(require("node:fs").readFileSync(path.join(p.state, "stories.json"), "utf8")).items;
  p.ideas = () => p.items().filter((one) => one.inbox === true);
  return p;
}

module.exports = { rounding, asking, LAST, REFUSAL };
