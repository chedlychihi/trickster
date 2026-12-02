// Shared by test/journeys/review-gate.test.js (#420 Part 1, docs/specs/faster-stories.md "Test plan"): story #1 on
// branch feature/x (test/helpers/guardrails.js `rounding`), a build through the real agents-status hook, a green check
// saved by the real Status writer (the clone's trust folder), and raw reviewer starts and stops through the hook's stdin.
const fs = require("node:fs");
const path = require("node:path");
const { gitIn } = require("./project");
const { rounding } = require("./guardrails");
const { put } = require("./ship");
const Status = require("../../scripts/ship/status");

function gating(t) {
  const p = rounding(t);
  let count = 0;
  p.sha9 = () => p.head().slice(0, 9);
  /** a green check at `sha`, written the way `trickster check` writes it (a clean tree, no --lane) */
  p.green = (sha = p.head()) => Status.save({ trust: p.trust, config: p.config }, sha, p.config.lanes);
  p.red = (sha = p.head()) => Status.invalidate({ trust: p.trust, config: p.config }, sha);
  p.checks = () => path.join(p.trust, "checks.json");
  const prompt = (story, branch) => `Job card on story #${story}${branch ? `, branch ${branch}` : ""}. Read it with: trickster story card show ${story}`;
  /** a start through the hook → its run (exit 2 = refused) */
  p.start = (role, { story = 1, branch = "feature/x", lens, text } = {}) => p.hook({ hook_event_name: "PreToolUse", tool_name: "Agent",
    tool_input: { subagent_type: `trickster:${role}`, prompt: `${text ?? prompt(story, branch)}${lens ? `\nLens: ${lens}` : ""}` } });
  p.stop = (role, report) => p.hook({ hook_event_name: "SubagentStop", agent_type: `trickster:${role}`, agent_id: `${role}-${++count}`, last_assistant_message: report });
  /** the builder's start and stop: with `fact` a built fact line on the head, else a DONE_WITH_CONCERNS report (no built fact) */
  p.build = ({ fact = true, branch = "feature/x" } = {}) => {
    if (p.start("builder", { branch }).status !== 0) throw new Error("builder start refused");
    return p.stop("builder", fact ? `DONE: built é\nProcesses left: none\nfact: built branch=${branch} commit=${p.head()}` : "DONE_WITH_CONCERNS: one doubt é\nProcesses left: none");
  };
  p.approve = (role = "card-reviewer", sha = p.head()) => p.stop(role, `APPROVED: reviewed é\nProcesses left: none\nverdict: APPROVED sha=${sha}`);
  /** the refusals the hook left on the story (retro log entries) */
  p.refusals = () => p.item().log.filter((entry) => entry.type === "retro" && entry.signal === "brief-refused");
  p.findings = () => p.item().log.filter((entry) => entry.type === "finding");
  p.startedHeads = () => p.factsOf("agent-started").map((one) => one.data.head);
  p.branch = (name, at = "HEAD") => gitIn(p.wt, "branch", name, at);
  /** a forged row in the state folder's runs.jsonl */
  p.forge = (rows) => put(p.state, "runs.jsonl", rows.map((row) => JSON.stringify(row)).join("\n") + "\n");
  /** this clone's letter set to `a`, so a story's ref is `a-<id>` */
  p.cloneLetter = () => put(p.state, "clone.json", JSON.stringify({ cloneId: "a" }));
  p.allFacts = () => (p.read(path.join(p.state, "facts.jsonl")) || "").split(/\r?\n/).filter(Boolean).map(JSON.parse);
  p.read = (file) => (fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null);
  return p;
}

module.exports = { gating };
