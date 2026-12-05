// Shared by test/journeys/profile-*.test.js (#641 part b1, docs/specs/check-profiles.md, "Owner proof" and "State"): a
// throwaway story project and the `trickster profile` command, run as child processes from its worktree. The owner's proof
// is Claude Code's Allow prompt (settings rules), so no test here proves anything: the command just runs.
// Interfaces chosen by these tests (see the hand-off): the state file is <trustDir>/profile.json (trust folder = the
// clone's .git/trickster, next to approvals.json); an agent is TRICKSTER_AGENT or a call-log line (<state>/hook-calls.jsonl).
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT } = require("./project");
const { CLI, storyProject } = require("./story-mgmt");
const { trustDir } = require("../../scripts/lib/main-checkout");
const { logCall } = require("../../scripts/story/call-log");

const NAMES = ["check (ubuntu-latest)", "check (windows-latest)"];
const HOOK = path.join(ROOT, "scripts", "hooks", "guided-collab.js");

/** A project whose config is `config` (e.g. { prGate: { profiles: { default: "strict" } } }) */
function profileProject(t, config = {}) {
  const p = storyProject(t, config);
  const trust = trustDir(p.main);
  const file = path.join(trust, "profile.json");
  // a missing command is never a "refusal": the guard makes every test fail for the missing command, not pass on its exit code
  const run = (args, env = {}, cwd = p.wt) => {
    const done = spawnSync(process.execPath, [CLI, "profile", ...args], { cwd, encoding: "utf8", windowsHide: true, timeout: 90000, env: { ...process.env, ...env } });
    if (/unknown command/i.test(done.stderr)) throw new Error(`trickster profile is not built yet: ${done.stderr.trim()}`);
    return done;
  };
  const listing = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir).filter((name) => /profile/i.test(name)) : []);
  const child = (args, input) => spawnSync(process.execPath, args, { cwd: p.wt, input: JSON.stringify(input), encoding: "utf8", windowsHide: true, timeout: 60000, env: { ...process.env, CLAUDE_PROJECT_DIR: p.wt } });
  return {
    ...p, trust, file, run,
    saved: () => (fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : null),
    /** every file named profile* in the state folder and in the trust folder */
    leftovers: () => ({ state: listing(p.state), trust: listing(trust) }),
    /** the UserPromptSubmit hook, run directly, given the owner's chat message */
    prompt: (text) => child([HOOK], { prompt: text, session_id: "s1" }),
    /** the same hook through the CLI, as the plugin starts it, or as a shell call would */
    cliHook: (text) => child([CLI, "hook", "guided-collab"], { prompt: text, session_id: "s1" }),
    /** a subagent's call logged `seconds` ago, as hook fact-guard would write it */
    agentCalled: (seconds, agent = "a1") => logCall(p.state, { agent, cwd: p.wt, cmd: null, now: Date.now() - seconds * 1000 }),
    setFacts: () => p.facts().filter((fact) => fact.kind === "profile-set"),
  };
}

module.exports = { profileProject, NAMES };
