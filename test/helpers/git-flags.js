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
/** The nesting refusal (docs/specs/git-flags-nested.md): `<word> reached through <runner> can't be checked`, or the
 *  substitution backstop's words for the same two (docs/specs/smoother-work.md value 6) */
const nested = (word, runner = ".+?") => new RegExp(`${word} reached through ${runner} can't be checked|with "${runner}" and "${word}" can't be checked`, "i");

/** The other refusals of value 6, whole: an interpreter's call, the substitution backstop, a protected file */
const coded = (word, runner) => new RegExp(`git-flags: a ${runner} call naming "${word}" can't be checked\\. A guarded command: run it plainly, on its own\\. Code or text that only names it: use the Write tool\\.`, "i");
const backstop = (word, runner) => `git-flags: $( ) or a backtick with "${runner}" and "${word}" can't be checked. A guarded command: run it plainly, on its own, without them. Text that only names it: use the Write tool.`;
const kept = (word, runner = ".+?") => new RegExp(`git-flags: a line with "${word}" and "${runner}" can't be checked\\. trickster's own ${word} changes only through its own command or by the user\\. Another file of that name: the Write or Edit tool\\. Reading: the Read tool\\.`, "i");

module.exports = { HOOK, run, refusesAll, allowsAll, nested, coded, backstop, kept };
