#!/usr/bin/env node
// `trickster hook statusline`: Claude Code's status line JSON on stdin; on stdout one line
// about the session, then this session's running agents (<state>/agents-active.json), one a row: role name, title with its
// number, time (#1258). Not a hooks.json hook:
// `trickster setup --statusline` writes the command into the clone's local settings. It never prints an error: what can
// be shown is shown, exit 0. Tests: test/unit/status-line.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { execFileSync } = require("node:child_process");
const { gitPaths } = require("../../hooks/pinned");
const { loadConfig } = require("../lib/config");
const { STATE_DIR } = require("../lib/main-checkout");
const { agentsOf } = require("../dashboard/running");

const ROWS = 5, BAR = 10, TITLE = 60;
// the longest role name of the band's role table and one space; another plugin's longer name is cut
const ROLE = 18;
const GREY = [150, 150, 150], ORANGE = [230, 145, 56], RED = [224, 80, 80];
const COLOURS = { blue: [86, 156, 214], cyan: [86, 182, 194], green: [152, 195, 121], yellow: [229, 192, 123], orange: ORANGE, purple: [198, 120, 221], pink: [224, 108, 180], red: RED, gray: GREY };

// no escapes, control signs or direction marks reach the terminal
const clean = (value) => (typeof value === "string" ? value.replace(/\x1b\[[0-?]*[ -\/]*[@-~]|\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)?/g, "")
  .replace(/[\x00-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/g, "") : "");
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

const size = (text) => Array.from(text).length;
const cut = (text, n) => (size(text) > n ? `${Array.from(text).slice(0, n - 1).join("").trimEnd()}…` : text);
const pad = (text, n) => text + " ".repeat(Math.max(0, n - size(text)));

/** The band's role table gives the name and colour; without it the raw name, in the agent file's colour */
async function roleTable() {
  try {
    const { look, roleOf } = await import(pathToFileURL(path.join(__dirname, "..", "..", "hooks", "band", "rows.mjs")).href);
    return (role) => (/[\\/]/.test(role) ? null : look(roleOf(role)));
  } catch {
    return () => null; /* a copy without the band: the raw name shows */
  }
}

/** The rows: role name, the job's words with its number once after them, the time; at most ROWS, then `+N more` */
function layout(agents, width, now, roleOf) {
  const rows = agents.slice(0, ROWS).map((agent) => {
    const found = roleOf(clean(agent.role));
    const minutes = Math.max(0, Math.floor((now - (Date.parse(agent.since) || now)) / 60000));
    const age = minutes < 1 ? "<1 min" : minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, "0")}`;
    const number = agent.story ? `#${agent.story}` : "";
    const words = clean(agent.job).replace(/^#\d+(?!\d)\s*/, "").trim();
    return { name: cut(found?.name ?? clean(agent.role), ROLE - 1), rgb: found?.term ?? colourOf(agent.role), words, number, age, minutes };
  });
  // the title gives way to the width; the number and the time are never cut
  const room = Math.max(12, Math.min(TITLE, (Number(width) || 120) - ROLE - 20));
  for (const row of rows) row.title = [cut(row.words, room), row.number].filter(Boolean).join(" ");
  const titles = Math.max(0, ...rows.map((row) => size(row.title)));
  const lines = rows.map(({ name, rgb, title, age, minutes }) => {
    const shown = minutes >= 60 ? paint(RED, age) : minutes >= 30 ? paint(ORANGE, age) : age;
    return `${AGENT_MARK}${paint(rgb, name)}${" ".repeat(ROLE - size(name))}${pad(title, titles)}  ${shown}`;
  });
  if (agents.length > lines.length) lines.push(`${AGENT_MARK}+${agents.length - lines.length} more`);
  return lines;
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

async function main() {
  let input;
  try { input = JSON.parse(fs.readFileSync(0, "utf8")); } catch { input = {}; }
  input = input && typeof input === "object" ? input : {};
  const cwd = [input.workspace?.current_dir, input.cwd].find((one) => typeof one === "string" && one) || process.cwd();
  const where = gitPaths(cwd);
  const now = Date.now();
  const agents = where ? agentsIn(where, input.session_id, now) : [];
  const rows = agents.length ? layout(agents, process.env.COLUMNS, now, await roleTable()) : [];
  process.stdout.write(`${[firstLine(input, cwd, where), ...rows].join("\n")}\n`);
}

main().catch(() => { process.exitCode = 0; }); // it never prints an error
