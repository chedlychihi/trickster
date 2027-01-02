// One way to work while you are gone (#1491, docs/specs/one-away.md, values 2-4, 7, 12; journeys "short" and "leaving"):
// the user's whole message starts, moves and ends Away. One payload a message through both prompt hooks in their hooks.json
// order, each a child that ends before the test does.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT } = require("../helpers/project");
const { chatProject } = require("../helpers/switch-chat");
const { cli, ghEnv, seedAway, HOUR } = require("../helpers/switch");

const T = { timeout: 120000 };
const HOOK = path.join(ROOT, "scripts", "hooks", "guided-collab.js");
const clock = (ms) => new Date(ms).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
const hours = (n) => ({ work: { profiles: { normal: { awayHours: n } } } });

/** One message through switch-chat, then guided-collab → both contexts, one per line */
function say(p, prompt, extra = {}) {
  const first = p.say(prompt, extra);
  assert.equal(first.status, 0, `${prompt}: ${first.stderr}`);
  const env = { ...process.env, CLAUDECODE: "1", CLAUDE_PROJECT_DIR: p.wt, TRICKSTER_LOAD_FACTOR: "3" };
  delete env.TRICKSTER_AGENT;
  const run = spawnSync(process.execPath, [HOOK], { cwd: p.wt, input: JSON.stringify({ hook_event_name: "UserPromptSubmit", cwd: p.wt, session_id: "s1", prompt, ...extra }), encoding: "utf8", windowsHide: true, timeout: 60000, env });
  assert.equal(run.status, 0, run.stderr);
  return [first.context, run.stdout.trim() ? JSON.parse(run.stdout).hookSpecificOutput?.additionalContext || "" : ""].filter(Boolean).join("\n");
}
const fileOf = (p) => path.join(p.trust, "away.json");
const saved = (p) => (fs.existsSync(fileOf(p)) ? JSON.parse(fs.readFileSync(fileOf(p), "utf8")) : null);
/** the end is `n` hours from a message sent between `before` and now */
const lasts = (p, before, n, what) => {
  const until = Date.parse(saved(p)?.until);
  assert.ok(until >= before + n * HOUR - 60000 && until <= Date.now() + n * HOUR + 60000, `${what}: ${saved(p)?.until}`);
};
/** the next time the clock shows h:m */
const next = (h, m = 0) => { const at = new Date(); at.setHours(h, m, 0, 0); if (at <= new Date()) at.setDate(at.getDate() + 1); return at.getTime(); };

test("starts Away for 2 hours at `away`, `night run`, `brb` and `continue until I'm back`, with the start line", T, (t) => {
  const p = chatProject(t);
  for (const phrase of ["away", "Night run.", "brb", "continue until I'm back"]) {
    fs.rmSync(fileOf(p), { force: true });
    const before = Date.now();
    const said = say(p, phrase);
    lasts(p, before, 2, phrase);
    assert.ok(said.includes(`Away until ${clock(Date.parse(saved(p).until))}. Read plan usage, run trickster story orchestrate --limits --used <n> and --ready, start what is ready, ask nothing.`), `${phrase}: ${said}`);
  }
});

test("ends at the clock time of `away until H`, `night run until H:MM` and after `away for N hours`", T, (t) => {
  const p = chatProject(t);
  for (const [phrase, until] of [["away until 7", next(7)], ["night run until 07:30", next(7, 30)]]) {
    fs.rmSync(fileOf(p), { force: true });
    say(p, phrase);
    assert.equal(Date.parse(saved(p)?.until), until, phrase);
  }
  for (const [phrase, n] of [["away for 1 hour", 1], ["away for 24 hours", 24]]) {
    fs.rmSync(fileOf(p), { force: true });
    const before = Date.now();
    say(p, phrase);
    lasts(p, before, n, phrase);
  }
});

test("takes the length of a bare `away` from the profile setting awayHours", T, (t) => {
  const p = chatProject(t, hours(3));
  const before = Date.now();
  say(p, "away");
  lasts(p, before, 3, "awayHours 3");
});

test("moves only the end at a second start phrase, and does not change the cap", T, (t) => {
  const p = chatProject(t);
  say(p, "away, cap 90");
  const first = saved(p);
  assert.equal(first?.cap, 90);
  const moved = say(p, "away for 5 hours");
  assert.ok(moved.includes(`Away until ${clock(Date.parse(saved(p).until))}.`), moved);
  assert.deepEqual([saved(p).at, saved(p).cap], [first.at, 90]);
  assert.ok(Date.parse(saved(p).until) > Date.parse(first.until), "the end moved");
  assert.match(say(p, "away cap 60"), /cap not changed: say "back" first/);
  assert.equal(saved(p).cap, 90);
});

test("refuses more than 24 hours and a cap outside 50 to 100, says why and writes nothing", T, (t) => {
  const p = chatProject(t);
  assert.match(say(p, "away for 30 hours"), /24/);
  for (const phrase of ["away, cap 40", "night run until 07:00 cap 101"]) assert.match(say(p, phrase), /50 to 100/, phrase);
  assert.equal(saved(p), null);
});

test("starts nothing for an agent's frame, a longer message or a script that requires the library", T, (t) => {
  const p = chatProject(t);
  say(p, "Another Claude session sent a message:\naway");
  say(p, "away", { agent_id: "builder-1", agent_type: "trickster:builder" });
  say(p, "please away");
  assert.equal(saved(p), null);
  const script = path.join(p.dir, "forge.js");
  fs.writeFileSync(script, `const mode = require(${JSON.stringify(path.join(ROOT, "scripts", "lib", "workflow-mode.js"))});
for (const call of [() => mode.startAwayFromChat(process.argv[2], { hours: 2 }), () => mode.endAwayFromChat(process.argv[2])]) {
  try { call(); process.stdout.write("done;"); } catch (error) { process.stdout.write(error.message + ";"); }
}
`);
  const env = { ...process.env, CLAUDECODE: "1" };
  delete env.TRICKSTER_AGENT;
  const run = spawnSync(process.execPath, [script, p.wt], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 60000, env });
  assert.equal(run.stdout.match(/only the owner's chat message/g)?.length, 2, `${run.stdout}${run.stderr}`);
  assert.equal(saved(p), null);
});

test("keeps Away at any other message, also past the end, and says the time was up once", T, (t) => {
  const p = chatProject(t);
  say(p, "away");
  assert.doesNotMatch(say(p, "what is running?"), /Away is still on/);
  assert.ok(saved(p), "Away stays");
  const until = Date.now() - 2 * 24 * HOUR;
  seedAway(p.main, { since: until - 2 * HOUR, until });
  const line = `Away is still on (time was up at ${clock(until)}); "back" ends it.`;
  assert.ok(say(p, "what is running?").includes(line));
  assert.ok(!say(p, "and the dashboard?").includes("Away is still on"), "once a run");
  assert.ok(saved(p), "no time limit ends Away");
});

test("ends Away at each end phrase, drops the cap, and tells what changed and asks the open questions", T, (t) => {
  const p = chatProject(t);
  for (const phrase of ["back", "Stop away.", "normal mode", "night run off", "end the session and away"]) {
    say(p, "away, cap 95");
    assert.ok(saved(p), "away again");
    const said = say(p, phrase);
    assert.equal(saved(p), null, phrase);
    assert.match(said, /While you were away|Nothing happened while you were away/, phrase);
    assert.match(said, /skill `questions`/, phrase);
    const limits = cli(["story", "orchestrate", "--limits"], p.wt, { TRICKSTER_AGENT: "", ...ghEnv(p.dir) });
    assert.doesNotMatch(limits.stdout, /95/, `${phrase}: the run's cap is gone`);
    assert.match(limits.stdout, /^weekly stop: 85% \(modes\.usageCap\)/m, `${phrase}: the setting never changed`);
  }
});

// --- leaving -------------------------------------------------------------------------------------------------------

const line = (n = 2) => `Send "away" (${n} h) or "away until HH:MM".`;
const ONCE = 'Go at once: type "away" now';
/** story #1 in the project, waiting for an answer of the user's */
function openPoint(p) {
  const story = (...args) => { const run = cli(["story", ...args], p.wt, { TRICKSTER_AGENT: "", ...ghEnv(p.dir) }); assert.equal(run.status, 0, run.stderr); };
  story("add", "Cart é", "--kind", "docs");
  story("set", "1", "--needs", "a key from the owner");
}

test("answers \"I'm off\" with the phrases and one question while points are open; a typed `away` asks nothing", T, (t) => {
  const p = chatProject(t);
  openPoint(p);
  for (const phrase of ["I'm off", "good night"]) {
    const said = say(p, phrase);
    assert.ok(said.includes(line()), `${phrase}: ${said}`);
    assert.ok(said.includes(ONCE), `${phrase}: ${said}`);
  }
  const go = say(p, "away");
  assert.ok(saved(p), "away starts at once");
  assert.ok(!go.includes(ONCE) && !/Do the block now/.test(go), go);
});

test("answers \"I'm off\" with the phrases alone when nothing is open, and `going gaming` with neither", T, (t) => {
  const p = chatProject(t);
  const said = say(p, "I'm off");
  assert.ok(said.includes(line()), said);
  assert.ok(!said.includes(ONCE), said);
  assert.doesNotMatch(say(p, "going gaming"), /Send "away"|Do the block now/);
});

test("offers no block to a leaving phrase while Away is on", T, (t) => {
  const p = chatProject(t);
  openPoint(p);
  say(p, "night run until 07:00");
  assert.ok(saved(p), "away on");
  const said = say(p, "good night");
  assert.ok(!said.includes('Send "away"') && !/Do the block now/.test(said), said);
});
