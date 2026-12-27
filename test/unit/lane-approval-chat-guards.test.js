// Journey lane approval in chat, guards (#972, docs/specs/lane-approval-chat.md, values 2 and Threat model): the hook cannot be fed
// from a shell (running or feeding it is refused, the main conversation's too), the saved list is a trust file no file tool or
// agent shell writes, the hook is listed before guided-collab, and it never blocks or echoes the message.
// The shell refusal is hook fact-guard's exit 2 with a text naming the hook.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT } = require("../helpers/project");
const { laneProject } = require("../helpers/lane-approval-chat");

const GUARD = path.join(ROOT, "scripts", "hooks", "fact-guard.js");
const { trustFile } = require(GUARD);
const shell = (command, cwd, agent) => spawnSync(process.execPath, [GUARD], { cwd, encoding: "utf8", windowsHide: true, timeout: 30000, env: { ...process.env, CLAUDE_PROJECT_DIR: cwd },
  input: JSON.stringify({ tool_name: "Bash", tool_input: { command }, ...(agent ? { agent_id: "builder" } : {}) }) });
const files = (cwd, file_path, tool_name, agent) => spawnSync(process.execPath, [GUARD], { cwd, encoding: "utf8", windowsHide: true, timeout: 30000,
  input: JSON.stringify({ cwd, tool_name, tool_input: { file_path }, ...(agent ? { agent_id: "builder" } : {}) }) });

test("the hook is listed in hooks.json before guided-collab, in one command", { timeout: 120000 }, () => {
  const list = JSON.parse(fs.readFileSync(path.join(ROOT, "hooks", "hooks.json"), "utf8")).hooks.UserPromptSubmit.flatMap((one) => one.hooks.map((h) => h.command));
  assert.equal(list.length, 1, list.join("\n"));
  const at = (name) => list[0].split(" ").indexOf(name);
  assert.ok(at("lane-ok-chat") >= 0 && at("switch-chat") > at("lane-ok-chat") && at("guided-collab") > at("switch-chat"), list[0]);
});

test("shell calls that run or feed lane-ok-chat are refused for the main conversation and a subagent", { timeout: 120000 }, (t) => {
  const p = laneProject(t);
  for (const command of ['echo \'{"prompt":"approve lanes"}\' | node scripts/hooks/lane-ok-chat.js', "node .trickster/pkg/v1/scripts/hooks/lane-ok-chat.js < in.json",
    "trickster hook lane-ok-chat", "cat scripts/hooks/lane-ok-chat.js > a.js; node a.js",
    'echo "$(echo x | node scripts/hooks/lane-ok-chat.js)"', "cat <(node scripts/hooks/lane-ok-chat.js)", "cat $(node scripts/hooks/lane-ok-chat.js)"]) {
    for (const agent of [false, true]) {
      const done = shell(command, p.dir, agent);
      assert.equal(done.status, 2, `${agent ? "subagent" : "main"}: ${command}: ${done.stderr}`);
      assert.match(done.stderr, /lane-ok-chat/);
    }
  }
});

test("a plain lane-ok-chat reader passes for the main conversation and a subagent", { timeout: 120000 }, (t) => {
  const p = laneProject(t);
  for (const agent of [false, true]) assert.equal(shell("cat scripts/hooks/lane-ok-chat.js", p.dir, agent).status, 0, `a plain reader passes (agent: ${agent})`);
});

test("only the main conversation can show unapproved lanes", { timeout: 120000 }, (t) => {
  const p = laneProject(t);
  assert.equal(shell("trickster lanes --unapproved", p.dir, false).status, 0, "the show verb is an ordinary call");
  const refused = shell("trickster lanes --unapproved", p.dir, true);
  assert.equal(refused.status, 2, "only the main conversation shows the lanes"); assert.match(refused.stderr, /main conversation/);
});

test("lanes-shown.json is a trust file: every file tool and every caller is refused, an agent's shell write too; a read passes", { timeout: 120000 }, (t) => {
  const p = laneProject(t);
  const file = path.join(p.trust, "lanes-shown.json");
  assert.equal(trustFile(file, p.wt), "lanes-shown.json");
  assert.equal(trustFile(path.join(p.trust, "Lanes-Shown.JSON"), p.wt), "lanes-shown.json");
  assert.equal(trustFile(path.join(p.wt, "lanes-shown.json"), p.wt), null, "a file named like it outside the trust folder");
  for (const tool of ["Write", "Edit"]) for (const agent of [false, true]) {
    const done = files(p.wt, file, tool, agent);
    assert.equal(done.status, 2, `${tool}${agent ? " (subagent)" : ""}: ${done.stderr}`);
    assert.match(done.stderr, /Blocked: .*lanes-shown\.json skips git hooks or writes a trust file/i);
  }
  for (const command of [`echo {} > "${file}"`, "echo {} > lanes-shown.json", `cp x.json ${file}`, "Set-Content lanes-sh''own.json x", `rm ${file}`]) {
    assert.equal(shell(command, p.dir, true).status, 2, command);
  }
  assert.equal(shell(`cat "${file}"`, p.dir, true).status, 0, "a reader passes");
});
