// #631 (docs/specs/session-settings.md, Threat model): the layer file is a trust file like switches.json. Hook fact-guard refuses a file
// tool's write for every caller and a subagent's shell write; another settings.json (Claude Code's own) stays allowed.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT } = require("../helpers/project");
const { settingsProject } = require("../helpers/session-settings");

const GUARD = path.join(ROOT, "scripts", "hooks", "fact-guard.js");
const { refusal } = require(GUARD);
const guard = (tool_name, file_path, cwd, agent) => spawnSync(process.execPath, [GUARD], { cwd, encoding: "utf8", windowsHide: true, timeout: 30000,
  input: JSON.stringify({ cwd, tool_name, tool_input: { file_path }, ...(agent ? { agent_id: "builder" } : {}) }) });

test("fact-guard refuses a Write or Edit of the trust folder's settings.json for every caller, from a worktree too", { timeout: 180000 }, (t) => {
  const p = settingsProject(t);
  const file = path.join(p.trust, "settings.json");
  for (const tool of ["Write", "Edit"]) for (const agent of [false, true]) for (const cwd of [p.wt, p.main]) {
    const done = guard(tool, file, cwd, agent);
    assert.equal(done.status, 2, `${tool}${agent ? " (subagent)" : ""} in ${cwd}: ${done.stderr}`);
    assert.match(done.stderr, /Blocked: .*settings\.json/i);
  }
  assert.equal(p.saved(), null);
});

test("fact-guard allows a settings.json outside the trust folder (Claude Code's own)", { timeout: 180000 }, (t) => {
  const p = settingsProject(t);
  for (const file of [path.join(p.wt, ".claude", "settings.json"), path.join(p.main, ".claude", "settings.json"), path.join(p.state, "settings.json")]) {
    for (const agent of file.startsWith(p.state) ? [false] : [false, true]) assert.equal(guard("Write", file, p.wt, agent).status, 0, `${agent ? "subagent " : ""}${file}`);
  }
});

test("fact-guard refuses a subagent's shell write of the layer file, and allows reading it", { timeout: 180000 }, () => {
  for (const command of [`echo {} > .git/trickster/settings.json`, `echo {} >> .git/trickster/settings.json`, `Set-Content .git/trickster/settings.json '{}'`,
    `cp other.json .git/trickster/settings.json`, `node -e "require('fs').writeFileSync('.git/trickster/settings.json','{}')"`]) {
    assert.ok(refusal(command), `refused: ${command}`);
  }
  assert.equal(refusal("cat .git/trickster/settings.json"), null);
});
