// Shared by the ask journey (#1317): one call of the shell gates in-process, its three outcomes, and the clone state it reads.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { runGates, GATES } = require("../../scripts/hooks/shell-gates");

const judge = (cwd, command, { tool = "Bash", more = { description: "the agent's own words", timeout: 5000 } } = {}) => {
  const seen = { err: "", out: "" };
  const tool_input = { command, ...more };
  const code = runGates({ hook_event_name: "PreToolUse", tool_name: tool, cwd, tool_input }, GATES, { err: (text) => { seen.err += text; }, out: (text) => { seen.out += text; } });
  return { code, ...seen, tool_input, said: seen.out ? JSON.parse(seen.out).hookSpecificOutput : {} };
};
/** The answer is `ask` with every field of tool_input kept and only the description replaced; returns the sentence */
const asked = (cwd, command, options) => {
  const got = judge(cwd, command, options);
  assert.equal(got.code, 0, `${command}: ${got.err}`);
  assert.equal(got.said.permissionDecision, "ask", `${command}: no ask answer`);
  const { description, ...kept } = got.said.updatedInput;
  const { description: _old, ...sent } = got.tool_input;
  assert.deepEqual(kept, sent, `${command}: only the description changes`);
  return description;
};
const refused = (cwd, command, wanted, options) => {
  const got = judge(cwd, command, options);
  assert.equal(got.code, 2, `${command}: not refused`);
  assert.match(got.err, wanted, command);
  assert.equal(got.out, "", `${command}: a refusal prints no answer`);
};
const silent = (cwd, command, options) => {
  const got = judge(cwd, command, options);
  assert.equal(got.code, 0, `${command}: ${got.err}`);
  assert.equal(got.out, "", `${command}: no answer`);
};
const literal = (text) => new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));

const setSwitch = (main, name, value) => {
  const file = path.join(main, ".git", "trickster", "switches.json");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const held = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {};
  fs.writeFileSync(file, JSON.stringify({ ...held, [name]: { value, at: new Date().toISOString(), by: "owner" } }));
};
const hhmm = (at) => `${String(at.getHours()).padStart(2, "0")}:${String(at.getMinutes()).padStart(2, "0")}`;
const nightOn = (main) => setSwitch(main, "nightRun", hhmm(new Date(Date.now() + 2 * 3600e3)));
const awayOn = (p) => {
  p.git("config", "trickster.mode", "away");
  p.git("config", "trickster.awayStarted", new Date().toISOString());
  p.git("config", "trickster.awayUntil", new Date(Date.now() + 3600e3).toISOString());
};
const shipAsk = (main, { file = "settings.json", rules = require("../../scripts/install/ship-ask").RULES, text } = {}) => {
  fs.mkdirSync(path.join(main, ".claude"), { recursive: true });
  fs.writeFileSync(path.join(main, ".claude", file), text ?? JSON.stringify({ permissions: { ask: rules } }));
};

module.exports = { judge, asked, refused, silent, literal, setSwitch, nightOn, awayOn, shipAsk };
