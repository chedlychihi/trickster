// Runs hook git-flags as the plugin runs it: a child process with the PreToolUse JSON on stdin; exit 2 refuses.
// Shared by test/install/hook-unwrap.test.js and test/install/git-flags-nested.test.js.
const assert = require("node:assert/strict");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const HOOK = path.join(__dirname, "..", "..", "scripts", "hooks", "git-flags.js");

/** { code, stderr } of the hook for one command, as the Bash or the PowerShell tool (null: no tool_name), as a subagent
 *  when agent is set, with extra environment variables (a test seam) when env is given */
function run(command, tool = "Bash", agent = false, env = null) {
  const child = spawnSync(process.execPath, [HOOK], {
    input: JSON.stringify({ ...(tool ? { tool_name: tool } : {}), tool_input: { command }, ...(agent ? { agent_id: "a388" } : {}) }),
    encoding: "utf8", windowsHide: true, timeout: 20000, ...(env ? { env: { ...process.env, ...env } } : {}),
  });
  return { code: child.status, stderr: child.stderr || "" };
}
/** Each command refused by the hook with its message, or each allowed (exit 0) */
function refusesAll(commands, tool, message, agent = false, env = null) {
  for (const command of commands) {
    const done = run(command, tool, agent, env);
    assert.equal(done.code, 2, `${tool}${agent ? ", subagent" : ""}: should refuse ${command} (stderr: ${done.stderr})`);
    assert.match(done.stderr, message, `${tool}: ${command}`);
  }
}
function allowsAll(commands, tool, agent = false, env = null) {
  for (const command of commands) {
    const done = run(command, tool, agent, env);
    assert.equal(done.code, 0, `${tool}${agent ? ", subagent" : ""}: should allow ${command} (stderr: ${done.stderr})`);
  }
}
/** The nesting refusal (docs/specs/git-flags-nested.md): `<word> reached through <runner> can't be checked` */
const nested = (word, runner = ".+?") => new RegExp(`${word} reached through ${runner} can't be checked`, "i");

/** The same refusal from an interpreter's own code (docs/specs/smoother-work.md value 6): the whole text */
const coded = (word, runner) => new RegExp(`git-flags: ${runner} code holds "${word}": write it to a file with the Write tool, then run ${runner} <file>`, "i");

module.exports = { HOOK, run, refusesAll, allowsAll, nested, coded };
