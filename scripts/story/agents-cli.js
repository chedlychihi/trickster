// `trickster agents [--session <id>] [--watch]` (#983): one line per running agent and background
// command. --watch waits until a local entry of the session has been quiet for the profile's `quietMinutes` and was not asked
// yet (it stores `askedAt`), or until a ship or run of the session's story has a result (#1256, watch-results.js; #1382: a green
// run somebody already said ends it only for a call not told yet), or a line is
// queued for the session (#1273: an answer from the dashboard; it stays while a question of the session is open): it prints
// the lines and exits 0. A line told to the session is not printed again while it stays true (#1375), and a second watch
// of a session waits silently for the first to end. Exit 2 when nothing runs, 3 when the knob is 0 (off) and no ship or
// run is open. The orchestrator reads the lines and starts the watch again. Cloud entries and entries with no session are listed, never watched.
const path = require("node:path");
const pulse = require("./agent-pulse");
const results = require("./watch-results");

const POLL_MS = Number(process.env.TRICKSTER_WATCH_MS) || 5000;
const MAX_MS = 8 * 3600000;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const flag = (args, name) => { const at = args.indexOf(name); return at < 0 ? null : args[at + 1] ?? null; };

/** What runs now: agent entries and background rows, each with its quiet minutes and whether it was asked */
function scan(dir, session, now) {
  const { readJson } = require("../lib/artifacts");
  const read = readJson(path.join(dir, "agents-active.json"), [], { warn: () => {} });
  const calls = pulse.callsOf(dir);
  const background = pulse.rowsOf(dir, now);
  const mine = (one) => !one.cloud && one.session_id && (!session || one.session_id === session);
  const agents = (Array.isArray(read) ? read : []).filter((entry) => pulse.listed(entry, background, now)).map((entry) => ({ entry, watched: mine(entry), quiet: pulse.quietFor(entry, now), asked: Boolean(entry.askedAt), line: pulse.agentLine(entry, now, pulse.waitsOn(calls, entry)) }));
  const rows = background.map((row) => ({ row, watched: mine(row), quiet: pulse.minutes(row.since, now), asked: Boolean(row.askedAt), line: pulse.rowLine(row, now) }));
  return [...agents, ...rows];
}

/** #1375: a draft that only waits for its check, a held story, or one whose agent is at work, ends no watch (`id`: the story, else the one of `pr`) */
function idle(store, reasons) {
  const { atWork } = require("./steps-plan"), { items } = store.read();
  return reasons.filter((one) => {
    if (one.waits) return false;
    const item = items.find((each) => (one.id ? each.id === one.id : each.link?.pr === one.pr));
    return !item || (!item.hold && !atWork(store, item.id));
  });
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
  const every = Number(process.env.TRICKSTER_WATCH_MS) || 60000; // how often an open run is read from GitHub
  const marker = results.markerOf(dir, session);
  const end = Date.now() + MAX_MS;
  // #1375: a watch with no parent has no one to wake. shortcut: the direct parent only; a shell that outlives its session hides it
  const parent = process.ppid, { pidAlive } = require("../lib/parent-watch");
  /** the call lines and the key each is told by: the line and its story's head */
  const callsOf = (store) => {
    const heads = new Map();
    return require("./steps-plan").callLines(store, session, { watch: true, heads }).map((line) => ({ line, key: `${heads.get(line) || ""} ${line}` }));
  };
  const shipping = new Set();
  let looked = 0, open = [], reasons = [], asked = false, everAsked = false;
  const closedOr = (code) => { if (!everAsked) return code; console.log("The question is closed: nothing left to wait for."); return 0; };
  try {
    for (;;) {
      const now = Date.now();
      if (now > end || !pidAlive(parent)) return 2; // a dead agent's entry lives 12 h: the watch never polls longer than 8 h
      // marked before the first read, so Stop asks for no second watch; a second one that was started all the same waits here
      if (!results.mark(marker)) { await sleep(Math.min(POLL_MS, every)); continue; }
      const store = require("./store").openStore(root);
      // #1273 value 12: the watch stays while a question of the session is open, one round longer (the line follows the close)
      const questions = results.questionsOf(store, session).length > 0, asking = questions || asked;
      asked = questions;
      everAsked ||= questions;
      const lib = require("../hooks/agents-status-lib"), lines = session ? lib.take(lib.queueOf(dir, session)) : [];
      if (lines.length) { console.log(lines.join("\n")); return 0; }
      // `reasons`: why a head that waits is not shipped, from the state: the builder's end has logged it long before
      if (now - looked >= every) { // #1256 value 1: the watch asks for the ships too
        looked = now;
        for (const one of results.openOf(store, session)) if (results.unsettled(one)) results.readRun(store, one, quietMinutes);
        require("./steps-merge").readBase(store);
        try {
          require("../ship/auto-next").askShips(root, store, results.openOf(store, session).map((one) => one.id));
          reasons = idle(store, [...results.reasonsOf(store, results.openOf(store, session)), ...require("../ship/opens-green").readSaved(store)]); // #1282: waiting drafts are named
          results.prune(dir, "called", session, callsOf(store).map((call) => call.key));
        } catch (error) { process.stderr.write(`auto-ship not asked: ${error.message}\n`); }
      }
      open = results.openOf(store, session);
      open.filter((one) => one.kind === "ship" || one.kind === "due").forEach((one) => shipping.add(one.id));
      const ended = open.filter((one) => one.kind === "red" || one.kind === "ran" || (one.kind === "base" && one.red) || (one.kind === "shipped" && shipping.has(one.id)));
      const why = reasons.map((one) => one.line); // told by its text: the same line at a new head is not news
      const told = [...ended.map((one) => one.key), ...why];
      results.prune(dir, "told", session, [...open.map((one) => one.key), ...why]);
      if (results.unseen(dir, "told", session, told).length) {
        const lines = ended.filter((one) => one.kind !== "base" && !one.said).map((one) => ({ key: one.key, line: results.lineOf(one) }));
        const calls = callsOf(store).filter((call) => !why.includes(call.line)); // a call may be a reason's own line
        // #1375: every line is worked out above: stored as told only now, right before the print
        const news = results.fresh(dir, "told", session, told);
        if (news.length) {
          const called = results.fresh(dir, "called", session, calls.map((call) => call.key));
          const out = [...why.filter((line) => news.includes(line)), ...lines.filter((one) => news.includes(one.key)).map((one) => one.line),
            ...calls.filter((call) => called.includes(call.key)).map((call) => call.line)];
          if (out.length) { console.log(out.join("\n")); return 0; } // #1382: a said green with no call to print is no end
        }
      }
      const starts = require("./steps-merge").read(dir).starts || {};
      const held = open.some((one) => starts[one.id]?.held === "red" && starts[one.id].head === one.head)
        && require("../lib/switches").get(root, "autoMerge").value === "on";
      const waiting = held || open.some((one) => ["ship", "due", "base"].includes(one.kind) || one.merging || one.worked || results.unsettled(one));
      const running = scan(dir, session, now).filter((one) => one.watched);
      if (!quietMinutes && !waiting && !asking) { if (!everAsked) process.stderr.write("trickster agents --watch: off (quietMinutes is 0 in this profile)\n"); return closedOr(3); }
      if (!running.length && !waiting && !asking) return closedOr(2);
      const quiet = quietMinutes ? running.filter((one) => !one.asked && one.quiet >= quietMinutes) : [];
      if (quiet.length) {
        for (const one of quiet) {
          const target = one.entry || one.row, file = path.join(dir, one.entry ? "agents-active.json" : pulse.FILE);
          pulse.markAsked(file, (item) => item.since === target.since && item.role === target.role && item.job === target.job && item.id === target.id, now);
        }
        console.log(quiet.map((one) => one.line).join("\n"));
        return 0;
      }
      await sleep(Math.min(POLL_MS, every));
    }
  } finally {
    results.unmark(marker);
    results.forget(dir, "asked", session); // the watch is over: Stop asks again for what is still open
  }
}

module.exports = { main };
