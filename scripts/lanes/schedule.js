// #706 (docs/specs/parallel-lanes.md): which lanes of a check run side by side, in what order, and what each such lane is
// started with. Tests: test/lib/parallel-lanes.test.js, test/journeys/parallel-lanes.test.js.
const fs = require("node:fs");
const path = require("node:path");

/** runtime.parallelLanes as the most lanes at once; true: one per 4 usable processors, 2 to 4 */
const atOnce = (setting, usable) => (setting === true ? Math.min(4, Math.max(2, Math.floor(usable / 4))) : setting || 1);

// shortcut: the newest 50 check records; a lane not in them keeps its config place after the timed ones
/** { <lane>: seconds } of each lane's last recorded run */
function wallTimes(state) {
  const dir = path.join(state, "checks"), times = new Map();
  const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter((name) => name.endsWith(".json")).sort().reverse().slice(0, 50) : [];
  for (const file of files) {
    let lanes = [];
    // a record that does not parse (or was just removed) only loses its times
    try { lanes = [...JSON.parse(fs.readFileSync(path.join(dir, file), "utf8")).lanes]; }
    catch (error) { console.error(`check record ${file} not read: ${error.message}`); }
    for (const lane of lanes)
      if (lane && !times.has(lane.name) && ["green", "red"].includes(lane.status) && lane.seconds > 0) times.set(lane.name, lane.seconds);
  }
  return times;
}

/** The plan's lanes as [{ items: [{ lane, index }], width }], run one batch after the other */
function batches(lanes, { setting, usable, handlers, reused, state }) {
  const items = lanes.map((lane, index) => ({ lane, index }));
  const most = atOnce(setting, usable);
  if (most < 2) return [{ items, width: 1 }];
  const times = wallTimes(state);
  const longest = (list) => list.sort((a, b) => (times.get(b.lane.name) || 0) - (times.get(a.lane.name) || 0));
  const own = items.filter(({ lane }) => handlers[lane.name]); // the local check and the screenshots, last
  const rest = items.filter(({ lane }) => !handlers[lane.name]);
  const side = longest(rest.filter(({ lane }) => !lane.alone));
  const running = side.filter(({ lane }) => !reused.has(lane.name)).length; // a reused green takes no processor
  return [{ items: side, width: Math.max(1, Math.min(most, running)) }, { items: [...longest(rest.filter(({ lane }) => lane.alone)), ...own], width: 1 }];
}

/** Runs `one` over each batch, `width` at a time. A throw starts nothing new, calls `crash` (which stops the running
 * lanes) and goes on only once they ended. */
async function inBatches(queue, one, { stopped, crash }) {
  let failed;
  for (const [place, { items, width }] of queue.entries()) {
    const waiting = [...items], running = new Set();
    for (;;) {
      while (!failed && waiting.length && running.size < width && !stopped()) {
        const task = one(waiting.shift(), width, place)
          .catch((error) => { if (!failed) { failed = { error }; crash(); } })
          .finally(() => running.delete(task));
        running.add(task);
      }
      if (!running.size) break;
      await Promise.race(running);
    }
    if (failed) throw failed.error;
  }
}

const NODE_TEST = /^\s*(?:"(?:[^"]*[\\/])?node(?:\.exe)?"|(?:[^\s"']*[\\/])?node(?:\.exe)?)(?:\s+(?:(?:-r|--require|--import|--loader)\s+(?:"[^"]*"|[^\s"-]\S*)|-\S+))*?\s+--test(?![-\w=])/i;

/** The command and args to start: a side-by-side `node --test` lane gets its share of the processors. The lane itself
 * stays as written (approval, cache and testGlob read it). */
function started({ command, args }, cpus, width) {
  if (width < 2 || command.includes("--test-concurrency") || !NODE_TEST.test(command)) return { command, args };
  const flag = `--test-concurrency=${Math.max(1, Math.floor(cpus / width))}`;
  return { command: command.replace(NODE_TEST, `$& ${flag}`), args: args?.includes("--test") ? args.toSpliced(args.indexOf("--test") + 1, 0, flag) : args };
}

module.exports = { atOnce, batches, inBatches, started };
