// Shared by test/story/fact-refusals.test.js, fact-refact.test.js and fact-refact-guards.test.js (#1001, docs/features/reviews-and-building.md
// Part B): a test-writer or builder through the real agents-status hook (test/helpers/review-gate.js), the hand-back with a session,
// the evidence file under the clone's trust folder (`.git/trickster/report-lines.jsonl`), and `trickster story refact`.
// Choices of these tests (the spec leaves them open): an evidence row is one JSON line { story, agentId, at (ISO), line } per kept
// report line; a refusal note in the story log is a `note` entry holding the word "refused" and the cause.
const fs = require("node:fs");
const path = require("node:path");
const { gitIn, ROOT } = require("./project");

const SESSION = "s-1";

/** a branch `name` made from main with `commits` ([file, subject]) in the build worktree; the worktree goes back to feature/x → the shas */
function branchOf(p, name, commits) {
  gitIn(p.wt, "switch", "-q", "-c", name, "main");
  const shas = commits.map(([file, subject]) => p.commit(file, `${subject} é`, subject));
  gitIn(p.wt, "switch", "-q", "feature/x");
  return shas;
}

/** a test-writer's report ending in the fact line `fields` */
const report = (fields) => `DONE: tests é\nNot run: none\nProcesses left: none\nfact: tests-written ${fields}`;

/** the hand-back (PreToolUse of SubagentHandback) of agent `id` → the hook's run */
const handBack = (p, message, id = "test-writer-hb", role = "test-writer") => p.hook({ hook_event_name: "PreToolUse", tool_name: "SubagentHandback",
  session_id: SESSION, agent_type: `trickster:${role}`, agent_id: id, tool_input: { message } });

/** the stop of agent `id` → the hook's run */
const stopOf = (p, message, id = "test-writer-hb", role = "test-writer") => p.hook({ hook_event_name: "SubagentStop", session_id: SESSION,
  agent_type: `trickster:${role}`, agent_id: id, last_assistant_message: message });

/** a refused test-writer line: the commit exists (made on feature/t2, first and Tests first:) but the branch it names, feature/t, does not yet
 *  → { sha, id }; `p.branch("feature/t", sha)` later makes the same line valid */
function refusedLine(p, id = "test-writer-hb") {
  const [sha] = branchOf(p, "feature/t2", [["A/first.test.js", "Tests first: first (failing)"]]);
  if (p.start("test-writer", { branch: "feature/t" }).status !== 0) throw new Error("test-writer start refused");
  const message = report(`branch=feature/t commit=${sha} failing=2`);
  const done = stopOf(p, message, id);
  if (done.status !== 0) throw new Error(`stop: ${done.stderr}`);
  return { sha, id, message };
}

const evidenceFile = (p) => path.join(p.trust, "report-lines.jsonl");
const evidence = (p) => (fs.existsSync(evidenceFile(p)) ? fs.readFileSync(evidenceFile(p), "utf8").split("\n").filter(Boolean).map(JSON.parse) : []);

/** `trickster story refact <id>` from the main checkout; `env` adds variables (TRICKSTER_AGENT: a subagent) */
const refact = (p, args = ["1"], env = {}) => p.run("story", ["refact", ...args], { cwd: p.main, env: { ...p.env, ...env } });

const queueText = (p) => { const file = path.join(p.state, `untold-facts-${SESSION}.jsonl`); return fs.existsSync(file) ? fs.readFileSync(file, "utf8") : ""; };

module.exports = { branchOf, report, handBack, stopOf, refusedLine, evidence, evidenceFile, refact, queueText, SESSION, ROOT };
