// `trickster approve <lane>` (#42, #20): records the owner's approval of a lane's exact command (with the config's env.pass
// names) in this clone's trust folder and says what it saved, or why it did not. Lane names: every config and extension
// lane, `screenshot` (ui.screenshotLane), `local-check` (a custom prGate.localCheck). The config is the checkout's own (a
// worktree's branch config), the file always the clone's. Claude runs it, and setup's `ask` permission rule makes Claude
// Code show the owner an Allow prompt first, so Claude never approves its own lanes. Tests: test/journeys/approve.test.js.
const path = require("node:path");
const { git } = require("../ship/context");
const { loadConfig, CONFIG_FILE } = require("../lib/config");
const { trustDir } = require("../lib/main-checkout");
const { record, isApproved, keys, readSaved, testParts } = require("./approval");
const { laneRows } = require("./unapproved");

// Every key saved (an approval from before #315 lacks the head key); a bad file shows when written
const approved = (dir, command, pass, glob) => {
  try { const saved = readSaved(dir); return isApproved(dir, command, pass, undefined, glob) && keys(command, pass, glob).every((key) => saved[key] === true); } catch { return false; }
};

function main(args, { cwd = process.cwd(), out = console.log, err = (line) => process.stderr.write(`${line}\n`) } = {}) {
  const [name] = args;
  if (args.length !== 1 || !name) { err("trickster approve <lane>: name one lane of trickster.config.json (or screenshot, local-check)"); return 1; }
  let top = null;
  try { top = path.resolve(git(cwd, "rev-parse", "--show-toplevel")); } catch { /* not in a git checkout */ }
  const config = top && loadConfig(top);
  if (!config) { err(`trickster approve: no ${CONFIG_FILE} in ${top || cwd}: run /trickster:setup first`); return 1; }
  if (require("../lib/workflow-mode").currentMode(top, config) === "Away") { err("trickster approve: Away never approves a lane: only you approve; any message from you ends Away"); return 1; }
  const rows = laneRows(config);
  const lane = rows.find((one) => one.name === name);
  if (!lane?.command) {
    err(`trickster approve: no lane ${name} in ${top}'s ${CONFIG_FILE} (lanes: ${rows.map((one) => one.name).join(", ") || "none"})${/[\/, ]/.test(name) ? ": approve one lane per line" : ""}`);
    return 1;
  }
  const trust = trustDir(top), file = path.join(trust, "approvals.json"), pass = config.env.pass;
  const said = `Approved in this clone: lane ${name} runs ${lane.command}${lane.testGlob ? `; testGlob ${JSON.stringify(lane.testGlob)}` : ""}${pass.length ? ` with env.pass ${[...new Set(pass)].sort().join(", ")}` : ""}${testParts(lane.command) ? "; test file paths under test/ may change without a new approval" : ""}`;
  if (approved(trust, lane.command, pass, lane.testGlob)) { out(`${said}; already approved; ${file}`); return 0; }
  let reason;
  try {
    record(trust, lane.command, pass, lane.testGlob);
    if (!approved(trust, lane.command, pass, lane.testGlob)) reason = "file does not hold the approval";
  } catch (error) {
    if (/^refused command /.test(error.message)) { err(`trickster approve: ${error.message}`); return 1; }
    reason = error.message;
  }
  if (reason) { err(`trickster approve: lane ${name} was not saved in ${file} (${reason})`); return 1; }
  out(`${said}; saved in ${file}`);
  return 0;
}

module.exports = { main };
