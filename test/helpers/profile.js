// Shared by test/journeys/profile-*.test.js (#641 part b1, docs/specs/check-profiles.md): a throwaway story project and
// the `trickster profile` command, the owner's proofs and the prompt hook, all run as child processes from its worktree.
// Interfaces chosen by these tests (the spec leaves them; see the hand-off): the state file <state>/profile.json, the
// decision file <state>/profile-decisions.jsonl (one { type, source, at, profile, story } line per owner message), the
// start token read from <state>/dashboard.json and sent as `--token <t>`.
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT } = require("./project");
const { CLI, storyProject } = require("./story-mgmt");

const NAMES = ["check (ubuntu-latest)", "check (windows-latest)"];
const HOOK = path.join(ROOT, "scripts", "hooks", "guided-collab.js");
const START = "start-for-tests";

/** A project whose config is `config` (e.g. { prGate: { profiles: { default: "strict" } } }) */
function profileProject(t, config = {}) {
  const p = storyProject(t, config);
  const file = path.join(p.state, "profile.json");
  const decisions = path.join(p.state, "profile-decisions.jsonl");
  // a missing command is never a "refusal": the guard makes every test fail for the missing command, not pass on its exit code
  const run = (args, env = {}) => {
    const done = spawnSync(process.execPath, [CLI, "profile", ...args], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 90000, env: { ...process.env, ...env } });
    if (/unknown command/i.test(done.stderr)) throw new Error(`trickster profile is not built yet: ${done.stderr.trim()}`);
    return done;
  };
  return {
    ...p, file, decisions, run,
    saved: () => (fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : null),
    /** the dashboard is "running": its pid file holds the start token */
    startToken() {
      fs.mkdirSync(p.state, { recursive: true });
      fs.writeFileSync(path.join(p.state, "dashboard.json"), JSON.stringify({ pid: process.pid, port: 7777, url: "http://127.0.0.1:7777", token: START, startedAt: new Date().toISOString() }));
      return START;
    },
    /** an owner decision entry of `ageMinutes` ago, as the prompt hook would write it */
    decided(profile, { story = null, ageMinutes = 1 } = {}) {
      fs.mkdirSync(p.state, { recursive: true });
      const at = new Date(Date.now() - ageMinutes * 60000).toISOString();
      fs.appendFileSync(decisions, `${JSON.stringify({ type: "decision", source: "owner", at, profile, story })}\n`);
    },
    entries: () => (fs.existsSync(decisions) ? fs.readFileSync(decisions, "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line)) : []),
    /** the UserPromptSubmit hook given the owner's chat message */
    prompt: (text) => spawnSync(process.execPath, [HOOK], { cwd: p.wt, input: JSON.stringify({ prompt: text, session_id: "s1" }), encoding: "utf8", windowsHide: true, timeout: 60000, env: { ...process.env, CLAUDE_PROJECT_DIR: p.wt } }),
    setFacts: () => p.facts().filter((fact) => fact.kind === "profile-set"),
  };
}

module.exports = { profileProject, NAMES, START };
