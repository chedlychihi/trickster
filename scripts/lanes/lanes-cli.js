// `trickster lanes --unapproved` (#972): prints every unapproved lane command together and saves
// what it printed in the clone's trust folder (`lanes-shown.json`); the owner's chat reply `approve lanes` is recorded by hook
// lane-ok-chat from that list only. Outside `approve`, so no Allow prompt; it approves nothing and works in Away. Tests:
// test/journeys/lane-approval-chat.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { git } = require("../ship/context");
const { loadConfig, CONFIG_FILE } = require("../lib/config");
const { trustDir } = require("../lib/main-checkout");
const { writeJson } = require("../lib/artifacts");
const { refusal, HIDING, passNames } = require("./approval");
const { laneRows } = require("./unapproved");

const FILE = "lanes-shown.json";
const TTL_MS = 3600e3;

/** The saved list of a trust folder: { list } (null when none), or { error } for a file that cannot be read */
function readShown(trust) {
  let text;
  try { text = fs.readFileSync(path.join(trust, FILE), "utf8").replace(/^﻿/, ""); } catch (error) { return error.code === "ENOENT" ? { list: null } : { error: error.message }; }
  try {
    const list = JSON.parse(text);
    const ok = list && Array.isArray(list.lanes) && Number.isFinite(Date.parse(list.shownAt))
      && list.lanes.every((lane) => lane && typeof lane.name === "string" && typeof lane.command === "string" && (!lane.pass || (Array.isArray(lane.pass) && lane.pass.every((one) => typeof one === "string"))));
    return ok ? { list } : { error: "the list is not in the form this version saves" };
  } catch (error) { return { error: error.message }; }
}

function main(args, { cwd = process.cwd(), out = console.log, err = (line) => process.stderr.write(`${line}\n`) } = {}) {
  if (args.length !== 1 || args[0] !== "--unapproved") { err("trickster lanes: only --unapproved is known (the lanes this clone has not approved, shown together)"); return 1; }
  let top = null;
  try { top = path.resolve(git(cwd, "rev-parse", "--show-toplevel")); } catch { top = null; } // not in a git checkout
  const config = top && loadConfig(top);
  if (!config) { err(`trickster lanes: no ${CONFIG_FILE} in ${top || cwd}: run /trickster:setup first`); return 1; }
  const agent = process.env.TRICKSTER_AGENT || require("../story/call-log").callerAgent(require("../lib/main-checkout").stateDir(top, { config }), Date.now(), ["lanes", "--unapproved"]);
  if (agent) { err("trickster lanes: refused for a subagent: only the main conversation shows the lanes to the owner; report the list. Main conversation: an agent's call is in the last 30 s, run it again after the agent stops"); return 1; }
  const trust = trustDir(top), pass = passNames(config.env.pass);
  const rows = laneRows(config).map((row) => ({ ...row, why: refusal(trust, row.command, pass, top, row.testGlob) })).filter((row) => row.why !== null);
  // a refusal no record can fix: a hidden mark, or a test path that is not free
  const fixable = (row) => !HIDING.test(row.command) && !/^\(test file paths may change; /.test(row.why);
  const lanes = rows.filter(fixable), others = rows.filter((row) => !fixable(row));
  const line = (row) => `- ${row.name}: ${row.command}${row.testGlob ? `; testGlob ${JSON.stringify(row.testGlob)}` : ""}${pass.length ? ` with env.pass ${pass.join(", ")}` : ""}`;
  if (!rows.length) out("No unapproved lanes.");
  for (const row of lanes) out(line(row));
  for (const row of others) out(`Not approvable by reply: ${row.name}: ${HIDING.test(row.command) ? "its command holds a control character or invisible mark that can hide text" : row.why}`);
  if (!lanes.length) { fs.rmSync(path.join(trust, FILE), { force: true }); return 0; } // nothing shown, nothing to answer
  const saved = lanes.map((row) => ({ name: row.name, command: row.command, ...(row.testGlob ? { testGlob: row.testGlob } : {}), pass }));
  const before = readShown(trust).list; // an unanswered list that this one changes is marked replaced (the reply then records nothing)
  const live = before && Date.now() - Date.parse(before.shownAt) <= TTL_MS;
  const replaced = Boolean(live && (before.replaced || JSON.stringify(before.lanes) !== JSON.stringify(saved)));
  fs.mkdirSync(trust, { recursive: true });
  writeJson(path.join(trust, FILE), { shownAt: new Date().toISOString(), ...(replaced ? { replaced } : {}), lanes: saved });
  out(`Reply "approve lanes" within 1 hour to approve all ${lanes.length} commands.`);
  return 0;
}

module.exports = { main, readShown, FILE, TTL_MS };
