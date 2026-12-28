// Fixture of test/install/rtk-step*.test.js (#908, docs/features/install-and-update.md, "Journey rtk-step"): the safety step run as Claude Code runs it,
// `node <copy of scripts/install/rtk-step.js> <rtk program's full path>` with the hook's JSON on stdin, cwd the project; exit code 0 always; on
// stdout either nothing (the command runs as typed) or rtk's own answer ({ hookSpecificOutput: { updatedInput: { command } } }).
// How the fake rtk is reached, without a hole in the step: the program is a PLAIN FILE (no program of ours is ever started); the test sets, in the
// environment of the step process only, NODE_OPTIONS=--require test/helpers/rtk-setup.js and FAKE_STEP_PRELOAD=1. That is node's own preload: it
// makes the step's child_process starts of an existing file named rtk run the fake instead (the step is not changed, reads no variable and no file
// beside it for this) and logs every start of the step. Needs control of the process environment, which the step does not read.
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const H = require("./rtk-setup");

const SOURCE = path.join(__dirname, "..", "..", "scripts", "install", "rtk-step.js");

/** A world with the step copied to ~/.trickster/bin and a plain-file rtk; w.run(command, options) runs the step */
function stepWorld(t) {
  const w = H.world(t);
  fs.mkdirSync(w.bin, { recursive: true });
  fs.copyFileSync(SOURCE, w.step);
  w.rtk = H.program(path.join(w.root, "rtk bin é", H.PROG));
  w.side = (side) => fs.writeFileSync(`${w.rtk}.fake.json`, JSON.stringify({ version: "1.2.1", hook: "ok", claude: "allow", ...side }));
  w.side({});
  Object.assign(w, { user: w.settings, proj: path.join(w.project, ".claude", "settings.json"), local: path.join(w.project, ".claude", "settings.local.json") });
  w.stepEnv = { ...w.env, FAKE_STEP_PRELOAD: "1", NODE_OPTIONS: `--require "${H.forward(require.resolve("./rtk-setup"))}"` };
  w.put = (file, json) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, typeof json === "string" ? json : JSON.stringify(json)); };
  /** Settings with `rule` in permissions.<list> ("ask", "deny", "allow") */
  w.rule = (file, list, ...rules) => w.put(file, { permissions: { [list]: rules } });
  w.run = (command, { mode = "bypassPermissions", cwd = w.project, input, rtk = w.rtk, env = {}, timeout = 20000 } = {}) => {
    fs.mkdirSync(cwd, { recursive: true });
    const payload = input ?? JSON.stringify({ hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: { command }, ...(mode ? { permission_mode: mode } : {}), cwd });
    return spawnSync(process.execPath, [w.step, rtk], { cwd, input: payload, env: { ...w.stepEnv, ...env }, encoding: "utf8", windowsHide: true, timeout });
  };
  return w;
}

/** The command runs as typed: exit code 0, no output at all, no refusal */
const typed = (assert, ran, why = "") => {
  assert.equal(ran.status, 0, `${why}: exit code ${ran.status} ${ran.stderr}`);
  assert.equal(ran.stdout, "", `${why}: nothing on stdout`);
  assert.equal(ran.stderr, "", `${why}: nothing on stderr`);
};
/** rtk's shortened command, passed on */
const shortened = (assert, ran, command, why = "") => {
  assert.equal(ran.status, 0, `${why}: exit code ${ran.status} ${ran.stderr}`);
  assert.equal(JSON.parse(ran.stdout).hookSpecificOutput.updatedInput.command, command, why);
};

module.exports = { stepWorld, typed, shortened, SOURCE };
