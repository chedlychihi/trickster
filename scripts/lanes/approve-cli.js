// `trickster approve <lane>` (#42): records the owner's approval of a lane's exact command (with the config's env.pass
// names) in this clone's trust folder; `screenshot` names ui.screenshotLane. Claude runs it, and setup's `ask`
// permission rule makes Claude Code show the owner an Allow prompt first, so Claude never approves its own lanes.
// Tests: test/journeys/approve.test.js.
const { gitPaths } = require("../../hooks/pinned");
const { loadConfig, CONFIG_FILE } = require("../lib/config");
const { trustDir } = require("../lib/main-checkout");
const { record } = require("./approval");

function main(args, { cwd = process.cwd(), out = console.log, err = (line) => process.stderr.write(`${line}\n`) } = {}) {
  const [name] = args;
  if (args.length !== 1 || !name) { err("trickster approve <lane>: name one lane of trickster.config.json (or screenshot)"); return 1; }
  const top = gitPaths(cwd)?.top;
  const config = top && loadConfig(top);
  if (!config) { err(`trickster approve: no ${CONFIG_FILE} here: run /trickster:setup first`); return 1; }
  if (require("../lib/workflow-mode").currentMode(top, config) === "Away") { err("trickster approve: Away never approves a lane: only you approve; any message from you ends Away"); return 1; }
  const lane = name === "screenshot" && config.ui?.screenshotLane ? config.ui.screenshotLane : config.lanes.find((one) => one.name === name);
  if (!lane?.command) { err(`trickster approve: no lane ${name} (lanes: ${config.lanes.map((one) => one.name).join(", ") || "none"})`); return 1; }
  try { record(trustDir(top), lane.command, config.env.pass); } catch (error) { err(`trickster approve: ${error.message}`); return 1; }
  const pass = config.env.pass.length ? ` with env.pass ${config.env.pass.join(", ")}` : "";
  out(`Approved in this clone: lane ${name} runs ${lane.command}${pass}`);
  return 0;
}

module.exports = { main };
