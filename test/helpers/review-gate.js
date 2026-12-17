// Shared by test/journeys/review-gate.test.js (#420 Part 1, docs/specs/faster-stories.md "Test plan"): story #1 on
// branch feature/x (test/helpers/guardrails.js `rounding`), a build through the real agents-status hook, a green check
// saved by the real Status writer (the clone's trust folder), and raw reviewer starts and stops through the hook's stdin.
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { gitIn, ROOT } = require("./project");
const { rounding } = require("./guardrails");
const { put } = require("./ship");
const { check } = require("./lanes");
const { NAMES, both } = require("./ci-clock");
const Facts = require("../../scripts/story/facts");
const Status = require("../../scripts/ship/status");

function gating(t, options) { // options: { template }, the file's fixture built once (#966)
  const p = rounding(t, options);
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
    if (fact) p.addRuns([p.checkRow()]); // #904: a built fact needs the builder's green end check at this commit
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
  /** a `trickster check --no-post --story 1` row of runs.jsonl as the check writes it (#904); `extra` overrides, e.g. { status: "red" } */
  p.checkRow = (extra = {}) => ({ kind: "check", branch: "feature/x", sha: p.head(), lanes: [], status: "green", story: "1", seconds: 1, at: new Date().toISOString(), ...extra });
  /** rows appended to runs.jsonl, after the ones there */
  p.addRuns = (rows) => fs.appendFileSync(path.join(p.state, "runs.jsonl"), rows.map((row) => `${JSON.stringify(row)}\n`).join(""));
  /** this clone's letter set to `a`, so a story's ref is `a-<id>` */
  p.cloneLetter = () => put(p.state, "clone.json", JSON.stringify({ cloneId: "a" }));
  p.allFacts = () => (p.read(path.join(p.state, "facts.jsonl")) || "").split(/\r?\n/).filter(Boolean).map(JSON.parse);
  p.read = (file) => (fs.existsSync(file) ? fs.readFileSync(file, "utf8") : null);
  // #715 (docs/specs/reviews-beside-check.md): the non-forced approved facts, the story log lines, a real light check
  p.approvals = () => p.factsOf("approved").filter((one) => one.via !== "forced");
  p.lines = (re) => p.item().log.map((entry) => String(entry.text)).filter((text) => re.test(text));
  p.light = (args = []) => check(p, ["--light", "--story", "1", ...args], { env: p.env });
  /** a child started beside the test (a check, a hook): { child, done: Promise<{ status, out }> }; stopped in cleanup if still running */
  p.later = (command, args, { input, cwd = p.main, env = p.env } = {}) => {
    const child = spawn(command, args, { cwd, env, windowsHide: true, stdio: ["pipe", "pipe", "pipe"] });
    let out = "";
    child.stdout.on("data", (data) => { out += data; }); child.stderr.on("data", (data) => { out += data; });
    child.stdin.end(input || "");
    t.after(() => { if (child.exitCode === null) child.kill(); });
    return { child, done: new Promise((resolve) => { child.on("error", () => resolve({ status: -1, out })); child.on("close", (status) => resolve({ status, out })); }) };
  };
  p.stopLater = (role, report, id = `${role}-late`) => p.later(process.execPath, [path.join(ROOT, "scripts", "hooks", "agents-status.js")], { env: { ...p.env, CLAUDE_PROJECT_DIR: p.main },
    input: JSON.stringify({ cwd: p.main, ...p.viaCommand({ hook_event_name: "SubagentStop", agent_type: `trickster:${role}`, agent_id: id, last_assistant_message: report }) }) });
  p.lightLater = () => p.later(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "check", "--light", "--story", "1"], { cwd: p.wt });
  p.fact = (fact) => Facts.appendFact(path.join(p.state, "facts.jsonl"), { story: "1", by: "hook", via: "tool", ...fact });
  /** the base branch's config on origin says prGate (pushed from main); the branch's own config is untouched */
  p.baseGate = (prGate = { ci: "github", requiredChecks: NAMES, ciWaitMinutes: 3 }) => {
    const file = path.join(p.main, "trickster.config.json");
    fs.writeFileSync(file, JSON.stringify({ ...JSON.parse(fs.readFileSync(file, "utf8")), prGate }, null, 2));
    p.git("add", "-A"); p.git("commit", "-qm", "base: prGate"); p.git("push", "-q", "origin", "main");
  };
  /** story #1 has PR #1 on GitHub at `head` (state `state`) with `runs` (default: both required runs green) and its non-forced pr fact */
  p.openPr = ({ head = p.head(), state = "OPEN", runs = both(), link = true } = {}) => {
    put(p.dir, "github.json", JSON.stringify([{ number: 1, state, title: "A change", body: "x", headRefName: "feature/x", headRefOid: head, baseRefName: "main", url: "https://example.test/pr/1" }]));
    put(p.dir, "github.json.checks", JSON.stringify({ 1: runs }));
    if (link) { p.fact({ kind: "pr", by: "ship", data: { pr: 1, branch: "feature/x" } }); require("../../scripts/story/store").openStore(p.main).reconcile(); }
  };
  return p;
}

module.exports = { gating };
