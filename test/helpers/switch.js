// Shared by test/*/local-gate-switch*.test.js and test/*/local-gate-switch*.test.js (#749 part 1, docs/features/safety.md):
// a throwaway story project and `trickster switch`, run as a child process from its worktree. The owner's proof is Claude
// Code's Allow prompt (settings rules), so no test here proves anything: the command just runs (as test/helpers/profile.js).
// Choices of these tests (the spec leaves them): <trustDir>/switches.json = { <name>: { value: "on"|"off"|<number>, at: <ISO>, by } };
// the fact is `switch-set` with data { by, name, from, to } and no story; a missing command is never a "refusal".
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { CLI, storyProject } = require("./story-mgmt");
const { trustDir } = require("../../scripts/lib/main-checkout");
const { logCall } = require("../../scripts/story/call-log");

const HOUR = 36e5;
/** one state entry, written `hoursAgo` hours ago */
const entry = (value, hoursAgo = 0, by = "owner") => ({ value, at: new Date(Date.now() - hoursAgo * HOUR).toISOString(), by });
const OFF = (hoursAgo = 0) => ({ localGate: entry("off", hoursAgo) });
/** The state file as the command would leave it; `state` a string is written as is. Returns the file's path */
function seedState(trust, state) {
  fs.mkdirSync(trust, { recursive: true });
  const file = path.join(trust, "switches.json");
  fs.rmSync(file, { recursive: true, force: true });
  fs.writeFileSync(file, typeof state === "string" ? state : JSON.stringify(state));
  return file;
}
/** Runs the CLI in `cwd`; never throws on a refusal */
const cli = (args, cwd, env = {}) => spawnSync(process.execPath, [CLI, ...args], { cwd, encoding: "utf8", windowsHide: true, timeout: 90000, env: { ...process.env, CLAUDECODE: "", ...env } }); // a plain terminal unless a test says Claude Code

function switchProject(t, config = {}) {
  const p = storyProject(t, config);
  const trust = trustDir(p.main);
  const file = path.join(trust, "switches.json");
  const run = (args, env = {}, cwd = p.wt) => {
    const done = cli(["switch", ...args], cwd, env);
    if (/unknown command/i.test(done.stderr)) throw new Error(`trickster switch is not built yet: ${done.stderr.trim()}`);
    return done;
  };
  return {
    ...p, trust, file, run,
    seed: (state) => seedState(trust, state),
    saved: () => (fs.existsSync(file) && fs.statSync(file).isFile() ? JSON.parse(fs.readFileSync(file, "utf8")) : null),
    /** every file named switch* in the state folder and in the trust folder */
    leftovers: () => Object.fromEntries([["state", p.state], ["trust", trust]].map(([key, dir]) => [key, fs.existsSync(dir) ? fs.readdirSync(dir).filter((name) => /switch/i.test(name)) : []])),
    /** a subagent's call logged `seconds` ago, as hook fact-guard would write it */
    agentCalled: (seconds, agent = "a1") => logCall(p.state, { agent, cwd: p.wt, cmd: null, now: Date.now() - seconds * 1000 }),
    setFacts: () => p.facts().filter((fact) => fact.kind === "switch-set"),
  };
}

/** The fake gh for a command that may ask GitHub (doctor's issue intake): the real gh is never called */
function ghEnv(dir) {
  const file = path.join(dir, "gh.json");
  fs.writeFileSync(file, "[]");
  return { TRICKSTER_GH: path.join(__dirname, "fake-gh.js"), FAKE_GH_FILE: file };
}

/** #978: the autoMerge switch on in the project's clone (the old git key is no longer read) */
const autoMergeOn = (p) => seedState(trustDir(p.main), { autoMerge: entry("on") });

/** nightRun on, its end two hours from now */
const nightEntry = () => { const end = new Date(Date.now() + 2 * HOUR); return entry(`${String(end.getHours()).padStart(2, "0")}:${String(end.getMinutes()).padStart(2, "0")}`); };
/** #1407: trickster's own started merges ([{ id, pr, head }]) that ended refused because they are the owner's (merge-state.json and each log) */
function ownerRefusals(state, rows) {
  const starts = Object.fromEntries(rows.map(({ id, pr, head, from, risky }) => [id, { head, pid: 0, pr, used: true, owner: true, ...(from && { from }), ...(risky && { held: "risky" }) }]));
  fs.writeFileSync(path.join(state, "merge-state.json"), JSON.stringify({ since: new Date().toISOString(), starts }));
  for (const { id, pr } of rows) fs.writeFileSync(path.join(state, `auto-merge-${id}.log`), `trickster: PR #${pr} changes trickster.config.json: --auto never merges a config or workflow change\n`);
}

/** #1412: each story's ship ran green (runs.jsonl), one of the two things trickster needs before it merges by itself */
function shipsGreen(state, ids) {
  fs.mkdirSync(state, { recursive: true });
  fs.appendFileSync(path.join(state, "runs.jsonl"), ids.map((id) => `${JSON.stringify({ kind: "ship", story: String(id), status: "green", at: new Date().toISOString() })}\n`).join(""));
}

/** #1491: <git dir>/trickster/away.json = { at, until, cap? }, as the user's start phrase leaves it (times in ms); the only
 * thing that makes the built code away. → its path */
function seedAway(root, { since = Date.now(), until = Date.now() + HOUR, cap } = {}) {
  const file = path.join(trustDir(root), "away.json");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify({ at: new Date(since).toISOString(), until: new Date(until).toISOString(), ...(cap === undefined ? {} : { cap }) }));
  return file;
}
const AWAY_KEYS = ["mode", "awayStarted", "awayUntil"].map((name) => `trickster.${name}`);
/** Away for a test about something else, in a switch or story project `p`: away.json, and the git config keys the code read
 * before #1491 (shortcut: the keys can go once #1491 is merged) */
function setAway(p, { since = Date.now(), until = Date.now() + HOUR, cap } = {}) {
  seedAway(p.main, { since, until, cap });
  const values = ["away", new Date(since).toISOString(), new Date(until).toISOString()];
  AWAY_KEYS.forEach((key, at) => p.git("config", "--local", key, values[at]));
}
/** The user is back: both forms go */
function endAway(p) {
  fs.rmSync(path.join(trustDir(p.main), "away.json"), { force: true });
  for (const key of AWAY_KEYS) { try { p.git("config", "--local", "--unset", key); } catch { /* not set */ } }
}

module.exports = { seedAway, setAway, endAway, shipsGreen,nightEntry, ownerRefusals, switchProject, seedState, entry, OFF, HOUR, cli, ghEnv, autoMergeOn };
