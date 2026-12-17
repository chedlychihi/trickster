// Shared by the owner switches from chat tests (#998, docs/specs/switches-from-chat.md): a switch project (test/helpers/switch.js) and
// the real hook run as Claude Code runs it (one UserPromptSubmit event on stdin). The hook is the feature: while it is missing every
// call fails here with its own words (never a missing import in a test). Choices of these tests (the spec leaves them): the answer
// is the hook's additionalContext, its two lines may be joined any way (a test looks for each text, never the joint); the fact's data
// carries via: "chat"; a hook run never throws and exits 0.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT } = require("./project");
const { switchProject } = require("./switch");
const { SWITCHES } = require("../../scripts/lib/switches");

const HOOK = path.join(ROOT, "scripts", "hooks", "switch-chat.js");
const row = (name) => SWITCHES.find((one) => one.name === name);
/** the two lines the verb prints for a switch set to `value` (the default value prints no second line) */
const lines = (name, value) => {
  const one = row(name);
  const second = value === one.default ? null : `${one.stricter ? "stricter" : "looser"}: ${one.looser}. Restore with trickster switch ${name} --clear`;
  return { first: one.line(value), second };
};

/** A switch project with p.say(prompt, extra, { dir, input }) = the hook once: { status, stdout, stderr, context } */
function chatProject(t, config) {
  const p = switchProject(t, config);
  p.say = (prompt, extra = {}, { dir = p.wt, input } = {}) => {
    assert.ok(fs.existsSync(HOOK), "hook missing: scripts/hooks/switch-chat.js");
    const event = { hook_event_name: "UserPromptSubmit", session_id: "s1", cwd: dir, ...(prompt === undefined ? {} : { prompt }), ...extra };
    const env = { ...process.env, CLAUDECODE: "1", CLAUDE_PROJECT_DIR: dir, TRICKSTER_LOAD_FACTOR: "3" };
    delete env.TRICKSTER_AGENT;
    const done = spawnSync(process.execPath, [HOOK], { cwd: dir, input: input ?? JSON.stringify(event), encoding: "utf8", windowsHide: true, timeout: 120000, env });
    let context = "";
    if (done.stdout?.trim()) context = JSON.parse(done.stdout).hookSpecificOutput?.additionalContext || "";
    return { status: done.status, stdout: done.stdout, stderr: done.stderr, context };
  };
  /** the clone is in Away for an hour */
  p.away = () => {
    p.git("config", "--local", "trickster.mode", "away");
    p.git("config", "--local", "trickster.awayUntil", new Date(Date.now() + 3600e3).toISOString());
  };
  /** nothing changed: no state entry, no switch-set fact */
  p.unchanged = (message) => { assert.equal(p.saved(), null, message); assert.equal(p.setFacts().length, 0, message); };
  return p;
}

module.exports = { chatProject, HOOK, row, lines };
