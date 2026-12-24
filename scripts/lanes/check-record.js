// One file per check, replaced at each planned lane transition. Stop files are requests, never pid signals.
const fs = require("node:fs");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const { writeJson, readJson } = require("../lib/artifacts");
const { openStore } = require("../story/store");
const { git } = require("../ship/context");
const { scrub } = require("../checks/secrets");
const { heartbeat } = require("./heartbeat");
function checkRecord(ctx, plan) {
  const id = `${Date.now()}-${randomUUID()}`, file = path.join(ctx.state, "checks", `${id}.json`), request = path.join(ctx.state, "checks", `${id}.stop`);
  const sha = git(ctx.root, "rev-parse", "HEAD"), branch = ctx.branch || sha.slice(0, 7);
  const story = openStore(ctx.root, { config: ctx.config }).read().items.find((item) => item.link?.branch === branch);
  const record = { at: new Date().toISOString(), pid: process.pid, branch, sha, pr: story?.link?.pr || null, story: story?.id || null,
    lanes: plan.lanes.map((lane) => ({ name: lane.name, status: "waiting" })) };
  const controller = new AbortController();
  // every record write passes here: lane text (live tail, output, error, reason, attempts) is scrubbed once, so a new field cannot skip it
  const clean = ({ failed, ...lane }) => {
    for (const key of ["output", "error", "reason"]) if (typeof lane[key] === "string") lane[key] = scrub(lane[key]);
    if (Array.isArray(lane.tail)) lane.tail = lane.tail.map((line) => scrub(line));
    if (Array.isArray(lane.attempts)) lane.attempts = lane.attempts.map((one) => (typeof one?.output === "string" ? { ...one, output: scrub(one.output) } : one));
    return lane;
  };
  const write = () => writeJson(file, { ...record, lanes: record.lanes.map((lane) => clean({ ...lane })) });
  if (plan.affected) record.affected = plan.affected; // #677 A9: the whole list behind the printed block
  if (ctx.steps) Object.assign(record, { kind: "ship", steps: ctx.steps }), ctx.recordWrite = write; // a ship's steps (ship.js)
  const poll = () => {
    if (controller.signal.aborted || !fs.existsSync(request)) return;
    const wanted = readJson(request, { at: new Date().toISOString(), by: "you" });
    record.stopped = { at: wanted.at, by: wanted.by };
    controller.abort();
  };
  write();
  const beat = heartbeat(ctx.state); // #1274: ends with this timer, also after a crash
  const timer = setInterval(() => { poll(); beat.tick(); }, 500);
  const logFile = (index) => path.join(ctx.state, "checks", `${id}.${index}.log`); // the part's live log (log-writer.js)
  return { record, signal: controller.signal, poll, logFile,
    start(index, batch) { beat.start(index, record.lanes[index].name); record.lanes[index] = { ...record.lanes[index], status: "running", startedAt: new Date().toISOString(), ...(batch === undefined ? {} : { batch }) }; write(); },
    // the lane's live tail (its last lines) while it runs; the worker throttles it to once a second
    tail(index, lines) { if (record.lanes[index]?.status !== "running") return; beat.tail(index, lines); record.lanes[index] = { ...record.lanes[index], tail: lines.map(String) }; write(); },
    end(index, result) { beat.end(index); record.lanes[index] = { ...record.lanes[index], ...result }; write(); },
    close() {
      clearInterval(timer);
      if (controller.signal.aborted) {
        record.lanes = record.lanes.map((lane) => ["waiting", "running"].includes(lane.status) ? { ...lane, status: "stopped" } : lane);
        write();
      }
      fs.rmSync(request, { force: true });
      for (const [index, lane] of record.lanes.entries()) if (["green", "skipped"].includes(lane.status)) try { fs.rmSync(logFile(index), { force: true }); } catch (error) { process.stderr.write(`check log not removed: ${error.message}\n`); } // a green part leaves no log
    } };
}
module.exports = { checkRecord };
