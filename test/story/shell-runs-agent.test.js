// #1200 part A2 (docs/specs/guards-judge-what-runs.md, values 3 and 4; rows 8 to 18): fact-guard judges what a
// subagent's command really runs. Every command is only text on the hook's stdin; none is run.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { ROOT, project } = require("../helpers/project");

const GUARD = path.join(ROOT, "scripts", "hooks", "fact-guard.js");
const DONE = "trickster story done 5";
const RM = "rm .trickster/state/stories.json";
const ENDS = /ending a story or restoring the list/;
const OWN = /trickster's own folders/;
const UNREAD = /could not be read to its end/;

/** One hook run as a subagent: { status, stderr } */
const hook = (p, command, tool) => new Promise((done, fail) => {
  const child = spawn(process.execPath, [GUARD], { cwd: p.main, windowsHide: true, timeout: 60000, env: { ...process.env, CLAUDE_PROJECT_DIR: p.main } });
  let stderr = "";
  child.stderr.on("data", (chunk) => { stderr += chunk; });
  child.stdout.resume();
  child.on("error", (error) => { child.kill(); fail(error); });
  child.on("close", (status) => done({ status, stderr }));
  child.stdin.end(JSON.stringify({ cwd: p.main, hook_event_name: "PreToolUse", tool_name: tool, tool_input: { command }, agent_id: "a1", agent_type: "trickster:builder" }));
});

/** rows: [command, tool, message or null (allowed)], a few at a time; returns what went wrong */
async function judge(t, rows) {
  const p = project(t);
  const left = [...rows], wrong = [];
  const next = async () => {
    for (let row = left.shift(); row; row = left.shift()) {
      const [command, tool, message] = row;
      const done = await hook(p, command, tool);
      const good = message ? done.status === 2 && message.test(done.stderr) : done.status === 0;
      if (!good) wrong.push(`${tool} ${JSON.stringify(command)}: want ${message ? `2 ${message}` : 0}, got ${done.status} ${done.stderr.trim()}`);
    }
  };
  await Promise.all(Array.from({ length: 6 }, next));
  return wrong.sort();
}

const bash = (message, ...commands) => commands.map((command) => [command, "Bash", message]);
const power = (message, ...commands) => commands.map((command) => [command, "PowerShell", message]);

test("refuses a story verb after a text that today swallows the line", { timeout: 120000 }, async (t) => {
  assert.deepEqual(await judge(t, [
    ...bash(ENDS, `cat <<E"O"F\ndon't\nEOF\n${DONE}`, `cat <<EOF\n  EOF\ndon't\nEOF\n${DONE}`, `echo $'it\\'s'\n${DONE}`),
    ...power(ENDS, `<# don't #>\n${DONE}`),
  ]), []);
});

test("refuses a story verb or a state removal inside a substitution", { timeout: 120000 }, async (t) => {
  assert.deepEqual(await judge(t, [
    ...bash(ENDS, `echo "$(${DONE})"`, `cat <<EOF\n$(${DONE})\nEOF`, `echo "\`${DONE}\`"`),
    ...bash(OWN, `echo "$(${RM})"`, `cat <<EOF\n$(${RM})\nEOF`, `echo "\`${RM}\`"`, `bash -c 'echo "$(${RM})"'`,
      "cd .trickster/state && echo \"$(rm stories.json)\""),
    ...power(ENDS, `$x = @"\n$(${DONE})\n"@`),
    ...power(OWN, `$x = @"\n$(${RM})\n"@`),
  ]), []);
});

test("refuses a story verb or a state removal behind rtk", { timeout: 120000 }, async (t) => {
  // each level is quoted once more: an rtk is still left after the three rounds of behind-rtk.js
  let deep = "rtk git status";
  for (let level = 0; level < 3; level++) deep = `rtk proxy "${deep.replace(/["\\]/g, "\\$&")}"`;
  assert.deepEqual(await judge(t, [
    ...bash(ENDS, `rtk ${DONE}`, `rtk bypass ${DONE}`, `rtk proxy "${DONE}"`, `echo "$(rtk ${DONE})"`),
    ...bash(OWN, `rtk proxy "${RM}"`),
    ...bash(UNREAD, deep),
  ]), []);
});

test("refuses a story verb or a state removal behind a wrapper", { timeout: 120000 }, async (t) => {
  assert.deepEqual(await judge(t, [
    ...bash(ENDS, `timeout 60 ${DONE}`, `exec ${DONE}`, `sudo -u me ${DONE}`, `env X=1 ${DONE}`, `npx ${DONE}`, `npx -y ${DONE}`,
      `npx -p trickster ${DONE}`, `npx --package trickster ${DONE}`, `if true; then ${DONE}; fi`, `timeout 60 sudo -u me ${DONE}`,
      "npx trickster@latest story done 5"),
    ...bash(OWN, `exec ${RM}`, `sudo -u me ${RM}`, `npx ${RM}`, `xargs -n 1 ${RM}`, "rimraf .trickster", "npx rimraf@5 .trickster"),
  ]), []);
});

test("still refuses the PowerShell forms refused today", { timeout: 120000 }, async (t) => {
  assert.deepEqual(await judge(t, [
    ...power(ENDS, `$env:X=1; ${DONE}`, `icm -ScriptBlock { ${DONE} }`, `Start-Job { ${DONE} }`),
    ...power(OWN, `% { ${RM} }`),
  ]), []);
});

test("a cd inside a body, a PowerShell backtick and harmless wrapped commands pass", { timeout: 120000 }, async (t) => {
  assert.deepEqual(await judge(t, [
    ...bash(null, "echo \"$(cd .trickster/state && pwd)\"; rm stories.json", "timeout 60 trickster story list", "npx rimraf dist"),
    ...power(null, `"\`${RM}\`"`),
  ]), []);
});
