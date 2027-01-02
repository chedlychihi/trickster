// #1318, #1491 (docs/specs/one-away.md, value 6; journey "prepared"): the preparation text comes at a prepare request
// only, never at a start phrase; `story orchestrate --ready` writes nothing. Real hooks and CLI in throwaway projects.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT } = require("../helpers/project");
const { chatProject } = require("../helpers/switch-chat");
const { cli, ghEnv } = require("../helpers/switch");

const T = { timeout: 120000 };
const HOOK = path.join(ROOT, "scripts", "hooks", "guided-collab.js");
const PREP = /story orchestrate --ready/;

/** One prompt through both hooks in their hooks.json order → [the switch hook's context, the guidance hook's context] */
function say(p, prompt, extra = {}) {
  const first = p.say(prompt, extra).context;
  const env = { ...process.env, CLAUDE_PROJECT_DIR: p.wt, TRICKSTER_LOAD_FACTOR: "3" };
  delete env.TRICKSTER_AGENT;
  const run = spawnSync(process.execPath, [HOOK], { cwd: p.wt, input: JSON.stringify({ hook_event_name: "UserPromptSubmit", cwd: p.wt, session_id: "s1", prompt, ...extra }), encoding: "utf8", windowsHide: true, timeout: 120000, env });
  assert.equal(run.status, 0, run.stderr);
  return [first, run.stdout.trim() ? JSON.parse(run.stdout).hookSpecificOutput?.additionalContext || "" : ""];
}

test("unattended-prep: a prepare message about Away, a night or a run brings the preparation text and starts nothing", T, (t) => {
  const p = chatProject(t);
  for (const prompt of ["prepare the night", "Prepare for a night run", "please prepare my Away", "prepare the run"]) {
    const [, prep] = say(p, prompt);
    assert.match(prep, PREP, prompt);
    assert.match(prep, /trickster rule skill:orchestrate\/preparation/, prompt);
    // value 6: the user is still there, so nothing is answered for them before their start phrase
    assert.match(prep, /only once the start phrase was sent[^.]*recommended answers[^.]*until then[^.]*waits/i, prompt);
    assert.doesNotMatch(prep, /10.minute|timer/i, prompt);
  }
  assert.equal(fs.existsSync(path.join(p.trust, "away.json")), false, "the start phrase comes after it");
});

test("unattended-prep: a start phrase brings no preparation and no question", T, (t) => {
  const p = chatProject(t);
  for (const prompt of ["away", "night run until 07:00, cap 90"]) {
    const [started, guided] = say(p, prompt);
    assert.match(started, /Away until \d\d:\d\d/, prompt);
    assert.doesNotMatch(`${started}\n${guided}`, /skill:orchestrate\/preparation|question tool/, prompt);
    fs.rmSync(path.join(p.trust, "away.json"), { force: true });
  }
});

test("unattended-prep: no preparation for a subagent's prompt or a prepare message about something else", T, (t) => {
  const p = chatProject(t);
  assert.match(say(p, "prepare the night")[1], PREP, "the control: the user's own request");
  assert.doesNotMatch(say(p, "prepare the night", { agent_id: "a1" })[1], PREP, "a subagent");
  assert.doesNotMatch(say(p, "prepare the release notes")[1], PREP);
});

test("unattended-prep: --ready shows the rows and the counts and writes nothing", T, (t) => {
  const p = chatProject(t);
  const env = { ...ghEnv(p.dir), TRICKSTER_AGENT: "" };
  const story = (...args) => { const done = cli(["story", ...args], p.wt, env); assert.equal(done.status, 0, done.stderr); return done.stdout; };
  story("add", "Cart é", "--kind", "docs");
  story("line", "after", "1");
  const saved = () => ["stories.json", "facts.jsonl"].map((name) => { const file = path.join(p.main, ".trickster", name); return fs.existsSync(file) ? fs.readFileSync(file, "utf8") : ""; });
  const before = saved();
  const lines = story("orchestrate", "--ready").trimEnd().split("\n");
  assert.ok(lines.some((line) => /#1(?!\d).*\bready, no spec needed/.test(line)), lines.join("\n"));
  assert.match(lines.at(-1), /\b1\b/, "the counts");
  assert.deepEqual(saved(), before, "nothing written");
});
