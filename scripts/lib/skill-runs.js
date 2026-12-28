// #1190 (docs/specs/short-menu.md value 5): one line per run of one of our skills, <state>/skill-runs.jsonl: when, which,
// by an agent or not. No text of the chat. Doctor's role note reads it. Tests: test/unit/skill-used.test.js.
// shortcut: never trimmed (a few short lines a day); trim by state.retentionDays, keeping the first line, if it grows.
const fs = require("node:fs");
const path = require("node:path");

const FILE = "skill-runs.jsonl";

/** A Skill call's input: written when the skill is ours; never throws */
function record(root, input, now = Number(process.env.TRICKSTER_HOOK_NOW) || Date.now()) {
  try {
    const skill = /^(?:trickster:)?([a-z][a-z0-9-]*)$/.exec(input.tool_input?.skill || "")?.[1];
    if (!skill || !fs.existsSync(path.join(__dirname, "..", "..", "skills", skill, "SKILL.md"))) return;
    const config = require("./config").loadConfig(root);
    if (!config) return;
    const dir = require("./main-checkout").stateDir(root, { config });
    fs.mkdirSync(dir, { recursive: true });
    fs.appendFileSync(path.join(dir, FILE), `${JSON.stringify({ at: new Date(now).toISOString(), skill, agent: Boolean(input.agent_id) })}\n`);
  } catch { return; } // a record only: the tool call goes on
}

/** [{ at (ms), skill }], oldest first; a torn line or no file: left out */
function runs(state) {
  let text = "";
  try { text = fs.readFileSync(path.join(state, FILE), "utf8"); } catch { return []; }
  return text.split("\n").flatMap((line) => {
    try { const row = JSON.parse(line); return Number.isFinite(Date.parse(row.at)) ? [{ at: Date.parse(row.at), skill: row.skill }] : []; } catch { return []; }
  }).sort((a, b) => a.at - b.at);
}

module.exports = { record, runs };
