// #1274 (docs/specs/moving-project.md values 7 and 8): what the check records of this clone say about a lane: a running
// group says it lives, and a `files: []` group that never ran green (or takes too long for a GitHub job) is named.
// Tests: test/unit/check-heartbeat.test.js, test/unit/release-lane.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { scrub } = require("../checks/secrets");

const FIRST_MS = 120000, THEN_MS = 300000;

/** The seconds of the lane's last 5 green full runs, newest last; with `command`, only runs of that command */
function greenSeconds(state, name, command) {
  const dir = path.join(state, "checks");
  let files;
  try { files = fs.readdirSync(dir).filter((one) => one.endsWith(".json")).sort(); } catch { return []; }
  const found = [];
  for (let at = files.length - 1; at >= 0 && found.length < 5; at--) { // the name starts with the run's time
    let record;
    try { record = JSON.parse(fs.readFileSync(path.join(dir, files[at]), "utf8")); } catch { continue; }
    for (const lane of record.lanes || []) {
      if (lane.name === name && lane.status === "green" && !lane.narrowed && (!command || lane.command === command)) found.unshift(lane.seconds || 0);
    }
  }
  return found;
}

const middle = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];
// eslint-disable-next-line no-control-regex
const printable = (line) => String(line).replace(/\u001b\[[0-9;?]*[A-Za-z]/g, "").replace(/[\u0000-\u001f\u007f-\u009f]/g, "");

/** The sign of life of one check: start(index, name), tail(index, lines), end(index), tick() on the record's own timer */
function heartbeat(state) {
  const running = new Map();
  return {
    start(index, name) {
      const times = greenSeconds(state, name);
      running.set(index, { name, from: Date.now(), next: Date.now() + FIRST_MS, last: "", usual: times.length ? Math.round(middle(times) / 60) : null });
    },
    tail(index, lines) {
      const one = running.get(index), last = lines.map((line) => printable(line).trim()).filter(Boolean).at(-1);
      if (one && last) one.last = scrub(last).slice(0, 120);
    },
    end(index) { running.delete(index); },
    tick() {
      for (const one of running.values()) {
        if (Date.now() < one.next) continue;
        one.next = Date.now() + THEN_MS; // after a sleeping computer: one line, not one per missed five minutes
        console.log(`${one.name}: ${Math.floor((Date.now() - one.from) / 60000)} min${one.usual === null ? "" : ` (usually ${one.usual})`}${one.last ? `, last: "${one.last}"` : ""}`);
      }
    },
  };
}

/** The lines about `files: []` groups: never green with their present command, and longer than a GitHub job may run */
function releaseNotes(ctx, names) {
  if (!names.length) return [];
  const limit = Math.min(...Object.values(require("../install/ci-workflow").limitsOf(ctx.config.prGate)));
  return require("./plan").allLanes(ctx.config).filter((lane) => names.includes(lane.name)).flatMap((lane) => {
    const times = greenSeconds(ctx.state, lane.name, lane.command);
    const minutes = times.length ? Math.ceil(middle(times) / 60) : lane.timeoutMinutes ?? 15;
    return [...(times.length ? [] : [`${lane.name}: never green with this command`]),
      ...(minutes > limit ? [`warning: ${lane.name} takes ${minutes} min, a GitHub job stops at ${limit}`] : [])];
  });
}

module.exports = { heartbeat, releaseNotes, greenSeconds };
