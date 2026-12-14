#!/usr/bin/env node
// `trickster hook statusline` (docs/specs/status-line.md): Claude Code's status line JSON on stdin; on stdout one line
// about the session, then this session's running agents (<state>/agents-active.json) in columns. Not a hooks.json hook:
// `trickster setup --statusline` writes the command into the clone's local settings. It never prints an error: what can
// be shown is shown, exit 0. Tests: test/unit/status-line.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { gitPaths } = require("../../hooks/pinned");
const { loadConfig } = require("../lib/config");
const { STATE_DIR } = require("../lib/main-checkout");
const { agentsOf } = require("../dashboard/running");

const CELL = 30, ROWS = 5, BAR = 10;
const GREY = [150, 150, 150], ORANGE = [230, 145, 56], RED = [224, 80, 80];
const COLOURS = { blue: [86, 156, 214], cyan: [86, 182, 194], green: [152, 195, 121], yellow: [229, 192, 123], orange: ORANGE, purple: [198, 120, 221], pink: [224, 108, 180], red: RED, gray: GREY };

const clean = (value) => (typeof value === "string" ? value.replace(/[\x00-\x1f\x7f-\x9f]/g, "") : "");
// #937: every agent row starts with this invisible mark (SGR 22;55: normal weight, not overlined) so the agents band, which draws the same agents, cuts them (hooks/band/draw.mjs AGENT_MARK)
const AGENT_MARK = "\x1b[22;55m";
const paint = (rgb, text) => `\x1b[38;2;${rgb.join(";")}m${text}\x1b[39m`;

function firstLine(input, cwd, where) {
  let branch = "";
  try { branch = execFileSync("git", ["symbolic-ref", "--short", "-q", "HEAD"], { cwd, encoding: "utf8", windowsHide: true, stdio: ["ignore", "pipe", "ignore"] }).trim(); } catch { branch = ""; /* detached or no git: left out */ }
  const used = input.context_window?.used_percentage;
  const percent = Number.isFinite(used) ? Math.round(Math.min(100, Math.max(0, used))) : null;
  const filled = Math.round((percent ?? 0) / (100 / BAR));
  const { total_lines_added: added, total_lines_removed: removed } = input.cost || {};
  return [
    clean(path.basename(where?.top || cwd)),
    clean(branch),
    percent === null ? "--%" : `${"█".repeat(filled)}${"░".repeat(BAR - filled)} ${percent}%`,
    [Number.isFinite(added) ? `+${added}` : "", Number.isFinite(removed) ? `-${removed}` : ""].filter(Boolean).join(" "),
    clean(input.model?.display_name),
  ].filter(Boolean).join("  ");
}

/** The `color:` of the role's agent file; only a plain name reaches a path */
function colourOf(role) {
  if (!/^[a-z0-9-]+$/.test(role)) return GREY;
  try { return COLOURS[/^color:\s*(\w+)/m.exec(fs.readFileSync(path.join(__dirname, "..", "..", "agents", `${role}.md`), "utf8"))?.[1]] || GREY; } catch { return GREY; }
}

/** One agent, padded to a column (the last cell is the gap) */
function cell(agent, now) {
  const minutes = Math.max(0, Math.floor((now - (Date.parse(agent.since) || now)) / 60000));
  const age = minutes < 60 ? `${minutes}m` : `${Math.floor(minutes / 60)}h${String(minutes % 60).padStart(2, "0")}`;
  const story = agent.story ? ` #${agent.story}` : "";
  const room = Math.max(1, CELL - 1 - 2 - story.length - 1 - age.length);
  const letters = Array.from(clean(agent.role));
  const role = letters.length > room ? `${letters.slice(0, room - 1).join("")}…` : letters.join("");
  const pad = " ".repeat(Math.max(1, CELL - 2 - Array.from(role).length - story.length - 1 - age.length));
  const shownAge = minutes >= 60 ? paint(RED, age) : minutes >= 30 ? paint(ORANGE, age) : age;
  return `${paint(colourOf(agent.role), "●")} ${role}${story} ${shownAge}${pad}`;
}

/** The rows of the layout: columns by the width, at most ROWS, then `+N more` */
function layout(agents, width, now) {
  const columns = Math.max(1, Math.floor((Number(width) || 0) / CELL));
  const shown = agents.slice(0, ROWS * columns);
  const rows = [];
  for (let at = 0; at < shown.length; at += columns) rows.push(AGENT_MARK + shown.slice(at, at + columns).map((agent) => cell(agent, now)).join("").trimEnd());
  if (agents.length > shown.length) rows.push(`${AGENT_MARK}+${agents.length - shown.length} more`);
  return rows;
}

/** This session's agents (and those with no session), oldest first. Read only: a bad list is left where it is */
function agentsIn(where, session, now) {
  try {
    let state = STATE_DIR;
    try { state = loadConfig(where.top)?.state.dir ?? STATE_DIR; } catch { state = STATE_DIR; /* invalid config: doctor names it */ }
    const entries = JSON.parse(fs.readFileSync(path.join(where.main, state, "agents-active.json"), "utf8"));
    return agentsOf(entries, { now })
      .filter((agent) => !agent.session_id || !session || agent.session_id === session)
      .sort((a, b) => Date.parse(a.since) - Date.parse(b.since));
  } catch {
    return [];
  }
}

function main() {
  let input;
  try { input = JSON.parse(fs.readFileSync(0, "utf8")); } catch { input = {}; }
  input = input && typeof input === "object" ? input : {};
  const cwd = [input.workspace?.current_dir, input.cwd].find((one) => typeof one === "string" && one) || process.cwd();
  const where = gitPaths(cwd);
  const now = Date.now();
  const rows = where ? layout(agentsIn(where, input.session_id, now), process.env.COLUMNS, now) : [];
  process.stdout.write(`${[firstLine(input, cwd, where), ...rows].join("\n")}\n`);
}

main();
