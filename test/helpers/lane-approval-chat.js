// Shared by the lane approval in chat tests (#972, docs/specs/lane-approval-chat.md): a project with two unapproved lanes (A, B),
// `trickster lanes --unapproved` as the main conversation runs it, the real hook run as Claude Code runs it (one UserPromptSubmit
// event on stdin; `shift` moves the hook's clock by a preload), and what the clone's trust folder holds. The verb and the hook
// are the feature: while they are missing every call fails here with its own words (never a missing import in a test).
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, minimalConfig } = require("./project");
const { fixture, put, command } = require("./lanes");
const { isApproved } = require("../../scripts/lanes/approval");

const HOOK = path.join(ROOT, "scripts", "hooks", "lane-ok-chat.js");
const CLI = path.join(ROOT, "bin", "trickster.js");

/** A project with lanes A and B; p.show, p.say, p.setLanes, p.ok(command), p.list() */
function laneProject(t) {
  const p = fixture(t);
  p.listFile = path.join(p.trust, "lanes-shown.json");
  p.clock = path.join(p.dir, "clock-shift.js"); // the hook's Date moved by CLOCK_SHIFT_MS
  fs.writeFileSync(p.clock, "const R = Date, S = Number(process.env.CLOCK_SHIFT_MS || 0);\n"
    + "globalThis.Date = class extends R { constructor(...a) { if (a.length) super(...a); else super(R.now() + S); } static now() { return R.now() + S; } };\n");
  /** `trickster lanes --unapproved` in a checkout (the worktree by default) */
  p.show = (dir = p.wt) => spawnSync(process.execPath, [CLI, "lanes", "--unapproved"], { cwd: dir, encoding: "utf8", windowsHide: true, timeout: 60000 });
  /** the hook run once: { status, stdout, context } (context: its additionalContext line, "" when it said nothing) */
  p.say = (prompt, extra = {}, { dir = p.wt, shift = 0, input } = {}) => {
    assert.ok(fs.existsSync(HOOK), "hook missing: scripts/hooks/lane-ok-chat.js");
    const event = { hook_event_name: "UserPromptSubmit", session_id: "s1", cwd: dir, ...(prompt === undefined ? {} : { prompt }), ...extra };
    const done = spawnSync(process.execPath, ["--require", p.clock, HOOK], { cwd: dir, input: input ?? JSON.stringify(event), encoding: "utf8", windowsHide: true, timeout: 120000,
      env: { ...process.env, CLAUDE_PROJECT_DIR: dir, CLOCK_SHIFT_MS: String(shift), TRICKSTER_LOAD_FACTOR: "3" } });
    let context = "";
    if (done.stdout?.trim()) context = JSON.parse(done.stdout).hookSpecificOutput?.additionalContext || "";
    return { status: done.status, stdout: done.stdout, stderr: done.stderr, context };
  };
  /** the lanes of the branch's config, changed by `edit(lanes)` (a new list), written to the worktree's config */
  p.setLanes = (edit) => {
    p.config = { ...p.config, lanes: edit(p.config.lanes) };
    put(p.wt, "trickster.config.json", minimalConfig(p.config));
  };
  /** the lane's command with another script: a changed command */
  p.changed = (name) => { p.setLanes((lanes) => lanes.map((lane) => (lane.name === name ? { ...lane, command: command(`${name}-2.js`) } : lane))); return command(`${name}-2.js`); };
  p.cmd = (name) => p.config.lanes.find((lane) => lane.name === name).command;
  p.ok = (text) => isApproved(p.trust, text);
  p.list = () => fs.readFileSync(p.listFile, "utf8");
  return p;
}

module.exports = { laneProject, HOOK, CLI };
