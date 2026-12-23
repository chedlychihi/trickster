// #1210: after a night run or Away the open points come as questions, unasked. The real prompt hook in throwaway projects.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT } = require("../helpers/project");
const { switchProject, entry } = require("../helpers/switch");

const HOOK = path.join(ROOT, "scripts", "hooks", "guided-collab.js");
const QUESTIONS = /skill `questions`.*then what comes next/; // #1213: the round is the skill's
/** One message through the hook; returns the context it adds */
function say(p, prompt) {
  const env = { ...process.env, CLAUDE_PROJECT_DIR: p.wt, TRICKSTER_LOAD_FACTOR: "3" };
  delete env.TRICKSTER_AGENT;
  const run = spawnSync(process.execPath, [HOOK], { cwd: p.wt, input: JSON.stringify({ cwd: p.wt, session_id: "s1", prompt }), encoding: "utf8", windowsHide: true, timeout: 120000, env });
  assert.equal(run.status, 0, run.stderr);
  return run.stdout.trim() ? JSON.parse(run.stdout).hookSpecificOutput?.additionalContext || "" : "";
}

test("a night run that ended: the owner's first message brings the question round, once; an agent's report does not use it up", { timeout: 240000 }, (t) => {
  const p = switchProject(t);
  p.seed({ nightRun: entry("12:00", 30) });
  assert.doesNotMatch(say(p, "<task-notification>\n<status>completed</status>\n</task-notification>"), QUESTIONS);
  const first = say(p, "morning");
  assert.match(first, QUESTIONS);
  assert.match(first, /has not done yet, repeat nothing: show its recap.*skill `questions`/,"a round already asked at the night's end is not asked again");
  assert.doesNotMatch(say(p, "morning"), QUESTIONS, "once per night");
  p.seed({ nightRun: entry("12:00", 29) });
  assert.match(say(p, "hello"), QUESTIONS, "the next night has its own round");
});

test("no question round while the night runs, without a night, for one set over a week ago, or on a broken state file", { timeout: 240000 }, (t) => {
  const p = switchProject(t);
  assert.doesNotMatch(say(p, "morning"), QUESTIONS);
  const soon = new Date(Date.now() + 2 * 36e5);
  p.seed({ nightRun: entry(`${String(soon.getHours()).padStart(2, "0")}:00`) });
  assert.doesNotMatch(say(p, "morning"), QUESTIONS, "still on");
  p.seed({ nightRun: entry("off", 30) });
  assert.doesNotMatch(say(p, "morning"), QUESTIONS, "switched off");
  p.seed({ nightRun: entry("12:00", 24 * 9) });
  assert.doesNotMatch(say(p, "morning"), QUESTIONS, "an old one");
  p.seed("{ broken");
  assert.doesNotMatch(say(p, "morning"), QUESTIONS);
});

test("back from Away brings the same round, also when its time ran out", { timeout: 120000 }, (t) => {
  const p = switchProject(t);
  p.git("config", "--local", "trickster.mode", "away");
  p.git("config", "--local", "trickster.awayUntil", new Date(Date.now() + 36e5).toISOString());
  assert.match(say(p, "back"), QUESTIONS);
  p.git("config", "--local", "trickster.mode", "away");
  p.git("config", "--local", "trickster.awayUntil", new Date(Date.now() - 6e4).toISOString());
  assert.match(say(p, "hello"), QUESTIONS, "ran out");
});

test("modes.md names skill questions for the round, for a night ended early too", { timeout: 120000 }, () => {
  const text = fs.readFileSync(path.join(ROOT, "skills", "orchestrate", "modes.md"), "utf8").replace(/\s+/g, " ");
  assert.match(text, /night run or an Away block ends with one recap of it \(skill `recap`\), then[^.]*skill `questions`[^.]*then what comes next/);
});
