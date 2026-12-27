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
  // three quoted levels: an rtk is still left after the three rounds of behind-rtk.js
  const deep = `rtk proxy "rtk proxy 'rtk proxy \\"rtk git status\\"'"`;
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

const TOO_COMPLEX = /too complex to check/;

test("refuses a story verb or a state removal that a PowerShell assignment or a shift hides", { timeout: 120000 }, async (t) => {
  assert.deepEqual(await judge(t, [
    ...power(ENDS, `$r = ${DONE}`, `$r=${DONE}`, `try { $r = ${DONE} } catch { }`),
    ...power(OWN, "$r = Remove-Item .trickster/state/stories.json"),
    ...bash(ENDS, `echo $((1<<n))\n${DONE}`),
  ]), []);
});

test("many substitution lines pass, bodies past the cap are refused", { timeout: 120000 }, async (t) => {
  const many = 'echo "v=$(date)"\n'.repeat(500);
  const nested = `echo ${"$(echo ".repeat(100)}${"x".repeat(30000)}${")".repeat(100)}`;
  assert.deepEqual(await judge(t, [...bash(null, many), ...bash(TOO_COMPLEX, nested)]), []);
});

test("a time budget that runs out while the words are read refuses", { timeout: 60000 }, (t) => {
  const p = project(t);
  const { clock } = require(path.join(ROOT, "scripts", "hooks", "git-flags-parse.js"));
  const { commandRefusal } = require(path.join(ROOT, "scripts", "hooks", "agent-verbs.js"));
  const kept = Object.getOwnPropertyDescriptor(clock, "budget");
  // out of time exactly under tricksterArgs: a real small budget would run out earlier, in the reading of the texts
  Object.defineProperty(clock, "budget", { configurable: true, get: () => (new Error().stack.includes("tricksterArgs") ? -1 : 1e9) });
  t.after(() => Object.defineProperty(clock, "budget", kept));
  assert.match(commandRefusal("git status", { root: p.main, tool: "Bash" }), TOO_COMPLEX);
});

/** n lines that change folder and back, as an honest build script does */
const moves = (n, line) => Array.from({ length: n }, (_, i) => line(i)).join("\n");
const testRun = (i) => `cd pkg${i}; npm test > /dev/null 2>&1; cd ..`;

test("many cd lines: a removal behind them is refused and an honest end passes", { timeout: 120000 }, async (t) => {
  const p = project(t);
  const parent = path.basename(p.main);
  const rows = [
    [`${moves(20, testRun)}\ngit clean -fdx`, /trickster's own folders/],
    [`${moves(20, testRun)}\nrm -rf "../${parent}"`, /trickster's own folders/],
    [`${moves(20, testRun)}\ngit status`, null],
    [`${moves(100, testRun)}\ngit status`, null],
    [`${moves(100, (i) => `cd pkg${i} && rm -f out.log; cd ..`)}\ngit status`, null],
  ];
  const wrong = [];
  for (const [command, message] of rows) {
    const done = await hook(p, command, "Bash");
    if (message ? done.status !== 2 || !message.test(done.stderr) : done.status !== 0) wrong.push(`${command.slice(-60)}: ${done.status} ${done.stderr.trim()}`);
  }
  assert.deepEqual(wrong, []);
});

test("a time budget that runs out inside the folder check refuses", { timeout: 60000 }, (t) => {
  const p = project(t);
  const { clock } = require(path.join(ROOT, "scripts", "hooks", "git-flags-parse.js"));
  const { commandRefusal } = require(path.join(ROOT, "scripts", "hooks", "agent-verbs.js"));
  const kept = Object.getOwnPropertyDescriptor(clock, "budget");
  Object.defineProperty(clock, "budget", { configurable: true, get: () => (new Error().stack.includes("commandHit") ? -1 : 1e9) });
  t.after(() => Object.defineProperty(clock, "budget", kept));
  assert.match(commandRefusal("git clean -fdx", { root: p.main, tool: "Bash" }), TOO_COMPLEX);
});

test("a time budget that runs out while a Write's path is judged refuses", { timeout: 60000 }, (t) => {
  const p = project(t);
  const { clock } = require(path.join(ROOT, "scripts", "hooks", "git-flags-parse.js"));
  const { fileRefusal } = require(path.join(ROOT, "scripts", "hooks", "agent-verbs.js"));
  const kept = Object.getOwnPropertyDescriptor(clock, "budget");
  Object.defineProperty(clock, "budget", { configurable: true, get: () => -1 });
  t.after(() => Object.defineProperty(clock, "budget", kept));
  assert.match(fileRefusal(path.join(p.main, "notes.md"), { root: p.main }), /could not finish/);
});
