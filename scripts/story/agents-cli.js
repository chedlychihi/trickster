// `trickster agents [--session <id>] [--watch]` (#983, docs/specs/agent-pulse.md): one line per running agent and background
// command. --watch waits until a local entry of the session has been quiet for the profile's `quietMinutes` and was not asked
// yet: it prints the lines, stores `askedAt`, exits 0; exit 2 when nothing runs, 3 when the knob is 0 (off). The orchestrator
// asks the agent and starts the watch again. Cloud entries and entries with no session are listed, never watched.
const path = require("node:path");
const pulse = require("./agent-pulse");

const POLL_MS = Number(process.env.TRICKSTER_WATCH_MS) || 5000;
const MAX_MS = 8 * 3600000;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const flag = (args, name) => { const at = args.indexOf(name); return at < 0 ? null : args[at + 1] ?? null; };

/** What runs now: agent entries and background rows, each with its quiet minutes and whether it was asked */
function scan(dir, session, now) {
  const { readJson } = require("../lib/artifacts");
  const read = readJson(path.join(dir, "agents-active.json"), [], { warn: () => {} });
  const calls = pulse.callsOf(dir);
  const mine = (one) => !one.cloud && one.session_id && (!session || one.session_id === session);
  const agents = (Array.isArray(read) ? read : []).map((entry) => ({ entry, watched: mine(entry), quiet: pulse.quietFor(entry, now), asked: Boolean(entry.askedAt), line: pulse.agentLine(entry, now, pulse.waitsOn(calls, entry)) }));
  const rows = pulse.rowsOf(dir, now).map((row) => ({ row, watched: mine(row), quiet: pulse.minutes(row.since, now), asked: Boolean(row.askedAt), line: pulse.rowLine(row, now) }));
  return [...agents, ...rows];
}

async function main(args) {
  const root = require("../../hooks/pinned.js").gitPaths(process.cwd())?.top || process.cwd();
  const config = require("../lib/config").loadConfig(root);
  if (!config) { process.stderr.write("trickster agents: not a trickster project\n"); return 1; }
  const dir = require("../story/store").openStore(root).dir;
  const session = flag(args, "--session");
  if (!args.includes("--watch")) {
    const lines = scan(dir, session, Date.now()).map((one) => one.line);
    console.log(lines.length ? lines.join("\n") : "Nothing runs.");
    return 0;
  }
  const quietMinutes = require("../lib/workflow-mode").profileOf(root, config).quietMinutes ?? 10;
  if (!quietMinutes) { process.stderr.write("trickster agents --watch: off (quietMinutes is 0 in this profile)\n"); return 3; }
  const end = Date.now() + MAX_MS;
  for (;;) {
    const now = Date.now();
    if (now > end) return 2; // a dead agent's entry lives 12 h: the watch never polls longer than 8 h
    const running = scan(dir, session, now).filter((one) => one.watched);
    if (!running.length) return 2;
    const quiet = running.filter((one) => !one.asked && one.quiet >= quietMinutes);
    if (quiet.length) {
      for (const one of quiet) {
        const target = one.entry || one.row, file = path.join(dir, one.entry ? "agents-active.json" : pulse.FILE);
        pulse.markAsked(file, (item) => item.since === target.since && item.role === target.role && item.job === target.job && item.id === target.id, now);
      }
      console.log(quiet.map((one) => one.line).join("\n"));
      return 0;
    }
    await sleep(POLL_MS);
  }
}

module.exports = { main };
