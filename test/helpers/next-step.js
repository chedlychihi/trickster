// Shared world of the next-step tests (#1256, docs/specs/next-step-starts.md): a shipping project (fake gh, bare remote,
// spaces and non-ASCII letters in its path) with story #1 "A change" on feature/x. Agents run through the agents-status
// hook as Claude Code runs it; facts and run rows with an older time are written straight to the state folder, so no test
// waits for the clock. Every ship and watch the hooks start is stopped with the test.
// Choices (the spec leaves them; the builder follows them):
//   - the calls are lines of `trickster next`, `"<title>" (#<id>): <what>. Start trickster:<role>: "..."` (data file samples);
//   - a command knows its session by CLAUDE_CODE_SESSION_ID (as the merge queue does), the watch by --session;
//   - TRICKSTER_WATCH_MS also sets how often the watch reads GitHub (else once a minute);
//   - the SessionStart hook (welcome) and `trickster doctor` print the overdue lines.
//
// Interfaces the tests use (name, file: in → out):
//   - rowsOf, scripts/story/workflow-map-events.js (pure): one story's snapshot → [{ row, who, waits? }]; who: "trickster",
//     "main", "owner" or a role. Snapshot keys: ci "github"|"local", route, builders, autoMerge, unattended, head, card,
//     testsWritten, spec { critiqued, findings, answered, readAsBuilder, unroutedRisky, agreed, aboveLine, side, working },
//     built { head, concerns }, part { state, part, step }, ship { head, status }, pr, run { state: open|red|green|none|unread },
//     review "running"|"APPROVED"|"CHANGES", roundCap, mergeTurn, refusal, waitingOnUser, agents [{ role, head }],
//     merged { recap, retro }, baseRun { required, state, superseded, answered }.
//   - call line, `trickster next`: story list, facts, run log, saved GitHub answer → `"<title>" (#<id>): ...`;
//     also `waits for`, `runs not read`, `concerns`, `main is red at <sha7> after "<title>" (#<id>)` first in the list,
//     and `stopped without a report, its command may still run`.
//   - `trickster agents --watch --session <id>`: exit 0 with the call line on a ship or run result, 2 with nothing open.
//   - scripts/hooks/watch-ask.js (under Stop in hooks/hooks.json): Stop input { session_id, agent_id? } → stdout
//     `A ship|run of "<title>" runs. Start in the background: trickster agents --watch --session <id>`, once; else empty.
//   - facts: agent-started data.session (the session id); built data.concerns true for "built with concerns".
//   - ship row in runs.jsonl: keeps `story`. Story log: one `auto-ship: ...` line per new skip reason, `... started` per start.
//   - PR text with no saved hand-off: <handoffDir>/<id>-pr-body.md.
//   - overdue line: `<title>: built <n> min ago, not shipped: <reason>`, at most 5, then `+N more`.
//
// Not covered by a journey test (Test plan lines): built by Codex collect and by the check in Light mode; another lens at
// the same head; shown again after a compaction; merge refused for a risky PR by day, Away or a due Look OK (Look OK is in
// the rows table); optional main red (rows table only); the per-prGate.ci trigger and role/command rule test; the real run.
// Need `can-start` (#1208): open-steps "no free place", before-build's builder call.
//
// Old tests of the data file left to the builder (only ship-gates "already linked" is rewritten):
//   - A: ship/ship-gates "no hand-off", ship/risky-approval, helpers/{review-hook,guardrails}, story/story-facts-by-check,
//     story/fact-refact-author, codex/codex-collect-lanes, docs/{switch-part-f,gaps-23-12-texts}, unit/workflow-self-fixes
//   - A, B: story/agent-pulse.  B: story/agents-per-profile, unit/workflow-map, story/workflow-map
//   - B: story/next-start (also changed on #1208's branch: edit after its merge)
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawn, spawnSync } = require("node:child_process");
const { ROOT, gitIn, withoutPlatformNote } = require("./project");
const { shipping, until, read, put } = require("./ship");
const { reviewing } = require("./review-hook");
const { appendFact } = require("../../scripts/story/facts");
const { pidAlive } = require("../../scripts/lib/parent-watch");

const GITHUB = { ci: "github", requiredChecks: ["check (ubuntu-latest)"] };
const ago = (min) => Date.now() - min * 60000;
const script = (name) => path.join(ROOT, "scripts", "hooks", `${name}.js`);

/** ci: "github" | "local"; `profile`: keys of the normal profile; `extra`: further config keys; `base`: the fixture */
function world(t, { ci = "github", profile = {}, extra = {}, base = shipping } = {}) {
  const p = reviewing(base(t, { ...(ci === "github" ? { prGate: GITHUB } : {}), work: { profiles: { normal: { builderCheck: "none", ...profile } } }, ...extra }));
  p.env.CLAUDE_CODE_SESSION_ID = "";
  const ran = new Set();
  t.after(() => {
    p.seen();
    for (const pid of ran) {
      if (pid === process.pid || !pidAlive(pid)) continue;
      try { if (process.platform === "win32") spawnSync("taskkill", ["/T", "/F", "/PID", String(pid)], { windowsHide: true, timeout: 10000 }); else process.kill(-pid, "SIGKILL"); } catch { /* gone */ }
    }
  });
  const file = (name) => path.join(p.state, name);
  const lines = (name) => (fs.existsSync(file(name)) ? fs.readFileSync(file(name), "utf8").split("\n").filter(Boolean).map(JSON.parse) : []);
  p.say = (run) => `${run.stdout}\n${run.stderr}`;
  p.story = (...args) => { const done = p.run("story", args, { cwd: p.main }); assert.equal(done.status, 0, p.say(done)); return done; };
  p.add = (title, ...args) => p.story("add", title, "--kind", "chore", ...args);
  p.item = (id = 1) => read(file("stories.json")).items.find((one) => one.id === id);
  p.head = () => gitIn(p.wt, "rev-parse", "HEAD").trim();
  p.work = (text) => p.commit("A/input.txt", text);
  p.handoff = () => p.story("handoff", "write", "1", "--status", "DONE", "--branch", "feature/x", "--worktree", p.wt, "--pr-body", p.body, "--tests", "1/1");
  /** a fact written `min` minutes ago */
  p.fact = (story, kind, data = {}, min = 0, by = "hook") => appendFact(file("facts.jsonl"), { story: String(story), kind, by, data }, ago(min));
  p.row = (row, min = 0) => { const at = new Date(ago(min)).toISOString(); fs.mkdirSync(p.state, { recursive: true }); fs.appendFileSync(file("runs.jsonl"), `${JSON.stringify({ branch: "feature/x", lanes: [], seconds: 1, at: new Date(ago(min)).toISOString(), ...row })}\n`);  if (row.kind === "check" && row.status === "green") put(p.trust, "checks.json", JSON.stringify({ greens: { [row.sha]: { sha: row.sha, at, lanes: [] } } })); }; // a green check is read from checks.json
  p.rows = () => lines("runs.jsonl").filter((one) => one.kind === "ship");
  p.queue = () => { const name = path.join(p.trust, "ship-queue.json"); return fs.existsSync(name) ? read(name).items : []; };
  p.seen = () => { for (const one of p.queue()) ran.add(one.pid); };
  p.queued = (item) => put(p.trust, "ship-queue.json", JSON.stringify({ items: [{ at: new Date().toISOString(), ...item }] }));
  /** waits for every ship the hooks started to end */
  p.settle = () => { p.seen(); return until(() => [...ran].every((pid) => pid === process.pid || !pidAlive(pid))); };
  p.created = () => p.calls().filter((args) => args[0] === "pr" && args[1] === "create");
  /** pull request #1 of feature/x at the pushed head, with `checks` as GitHub's answer */
  p.pull = (checks) => {
    put(p.dir, "github.json", JSON.stringify([{ number: 1, state: "OPEN", headRefName: "feature/x", headRefOid: p.head(), baseRefName: "main", url: "https://example.test/pr/1", title: "A change", body: "x" }]));
    put(p.dir, "github.json.checks", JSON.stringify({ 1: checks }));
  };
  p.check = (bucket, name = "check (ubuntu-latest)") => ({ name, bucket, link: "https://github.com/acme/shop/actions/runs/1/job/2", workflow: "trickster-ci", event: "pull_request" });
  let agents = 0;
  /** an agent of `session` on story `id`: start(), tool(), stop(last message), each through the hook */
  p.agent = (role, { session = "s1", id = 1, agentId = `${role}-n${++agents}` } = {}) => {
    const own = { session_id: session, agent_id: agentId, agent_type: `trickster:${role}` };
    const send = (input) => { const done = p.hook(input); p.seen(); return done; };
    return {
      start: () => {
        const done = send({ hook_event_name: "PreToolUse", session_id: session, tool_name: "Agent", tool_input: { subagent_type: `trickster:${role}`, prompt: `Job card on story #${id}, branch ${p.item(id).link?.branch || "feature/x"}. Read it with: trickster story card show ${id}` } });
        if (done.status === 0) p.hook({ ...own, hook_event_name: "SubagentStart" });
        return done;
      },
      tool: (name, args, response) => send({ ...own, hook_event_name: "PostToolUse", tool_name: name, tool_input: args, ...(response ? { tool_response: response } : {}) }),
      stop: (message) => send({ ...own, hook_event_name: "SubagentStop", last_assistant_message: message }),
    };
  };
  p.report = (head = p.head()) => `DONE: built\nProcesses left: none\nfact: built branch=feature/x commit=${head}`;
  /** a builder starts and reports built at the head */
  p.builds = () => {
    const one = p.agent("builder");
    const started = one.start();
    assert.equal(started.status, 0, started.stderr);
    const stop = one.stop(p.report());
    assert.equal(stop.status, 0, stop.stderr);
  };
  /** a builder of `session` starts and ends without building: the session that started the story's last agent */
  p.idle = (options) => {
    const one = p.agent("builder", options);
    const started = one.start();
    assert.equal(started.status, 0, started.stderr);
    one.stop("BLOCKED: nothing to say\nProcesses left: none");
  };
  p.next = (session = "s1", env = {}) => { const done = p.run("next", [], { cwd: p.main, env: { ...p.env, CLAUDE_CODE_SESSION_ID: session, ...env } }); assert.equal(done.status, 0, p.say(done)); return withoutPlatformNote(done.stdout); };
  p.welcome = (session = "s1") => {
    const done = spawnSync(process.execPath, [script("welcome")], { input: JSON.stringify({ cwd: p.main, session_id: session, source: "startup" }), cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 60000, env: { ...p.env, CLAUDE_PROJECT_DIR: p.main, CLAUDE_CODE_SESSION_ID: session } });
    assert.equal(done.status, 0, done.stderr);
    return done.stdout ? JSON.parse(done.stdout).hookSpecificOutput?.additionalContext || "" : "";
  };
  p.doctor = () => withoutPlatformNote(p.run("doctor", [], { cwd: p.main }).stdout || "");
  /** `trickster agents --watch --session <session>` started; .done resolves { code, output }; stopped with the test */
  p.watching = (session = "s1") => {
    const child = spawn(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "agents", "--watch", "--session", session], { cwd: p.main, windowsHide: true, env: { ...p.env, TRICKSTER_WATCH_MS: "100" } });
    let output = "";
    child.stdout.on("data", (chunk) => { output += chunk; });
    child.stderr.on("data", (chunk) => { output += chunk; });
    const done = new Promise((resolve) => child.on("close", (code) => resolve({ code, output })));
    t.after(() => { if (child.exitCode === null) child.kill(); });
    return { child, done };
  };
  p.add("A change", "--branch", "feature/x");
  return p;
}

/** story #1 of session s1 is built and shipped at the head; its run reads `bucket` */
function shipped(p, bucket) {
  p.work("two"); p.push();
  p.idle();
  p.pull([p.check(bucket)]);
  p.fact(1, "built", { branch: "feature/x", commit: p.head() });
  p.row({ kind: "ship", story: "1", sha: p.head(), status: "green" });
  for (const kind of ["pr", "shipped"]) p.fact(1, kind, { pr: 1, branch: "feature/x" }, 0, "ship");
}
/** story #2 "Second" of s1 whose ship stopped: a result that ends the watch at once */
function stoppedSecond(p) {
  p.add("Second", "--branch", "feature/y");
  p.idle({ id: 2 });
  p.fact(2, "built", { branch: "feature/y", commit: p.head() });
  p.row({ kind: "ship", story: "2", branch: "feature/y", sha: p.head(), status: "red", reason: "Light check red" });
}

module.exports = { shipped, stoppedSecond, world, until, read, put, script, gitIn };
