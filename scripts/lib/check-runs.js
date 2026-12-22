// The check results a `trickster check` leaves, <state>/checks/*.json, and whether one still runs. Read by the dashboard
// and by `story status` (story code never requires a dashboard file); moved here from dashboard/data.js and run-rows.js (#698).
// Tests: test/story/status-view.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { readJson } = require("./artifacts");
const { startedAtSync } = require("./process-start");

const RUN_ID = /^[\w-]{1,80}$/;
const pendingLane = (lane) => ["running", "waiting"].includes(lane.status);
const alive = (pid) => { if (!Number.isInteger(pid) || pid <= 0) return false; try { process.kill(pid, 0); return true; } catch (error) { return error.code === "EPERM"; } };
const writtenAt = (file) => fs.statSync(file, { throwIfNoEntry: false })?.mtimeMs;

/** The record's own process still runs: not one that started after the record and took over its pid (2 s tolerance) */
function ownerAlive(run) {
  if (!alive(run.pid)) return false;
  if (!run.written) return true; // not read from a file: nothing to compare with
  const start = startedAtSync(run.pid);
  return start === null || start <= Math.max(run.written, Date.parse(run.at) || 0) + 2000;
}
const isRunning = (run, now = Date.now()) => (run.lanes.some(pendingLane) || (run.steps || []).some(pendingLane)) && (Number.isInteger(run.pid) && run.pid > 0 ? ownerAlive(run) : now - Date.parse(run.at) < 12 * 3600000);

const kept = new Map(); // file -> { key, run }: a parsed record while path, size, time and file number are the same; memory only

/** Only a red part keeps its output; the attempts are the longest text of a record and no reader shows them (#1175) */
const slim = (parts) => (Array.isArray(parts) ? parts.map((part) => {
  if (!part) return part;
  const { attempts, output, ...rest } = part;
  return part.status === "red" && output !== undefined ? { ...rest, output } : rest;
}) : parts);

/** One file's record, parsed again only when the file changed. The kept one itself: readers never change it */
function recordOf(file) {
  const one = fs.statSync(file, { throwIfNoEntry: false });
  if (!one) { kept.delete(file); return null; }
  const key = `${one.size}:${one.mtimeMs}:${one.ino}`;
  let entry = kept.get(file);
  if (entry?.key !== key) {
    const run = readJson(file, null, { warn: () => {} });
    if (!run) { kept.delete(file); return null; }
    entry = { key, run: { ...run, lanes: slim(run.lanes), steps: slim(run.steps) } };
    kept.set(file, entry);
  }
  return { run: entry.run, written: one.mtimeMs };
}

/** The check results newest first: [{ id, at, lanes, seconds, red }]; a file that does not parse is left out */
function readChecks(dir) {
  const folder = path.join(dir, "checks");
  let names = [];
  try { names = fs.readdirSync(folder).filter((name) => name.endsWith(".json")); } catch { return []; }
  const runs = [];
  const present = new Set(names.map((name) => path.join(folder, name)));
  for (const file of kept.keys()) if (path.dirname(file) === folder && !present.has(file)) kept.delete(file);
  for (const name of names) {
    const id = name.slice(0, -5);
    if (!RUN_ID.test(id)) continue;
    const file = path.join(folder, name);
    const got = recordOf(file);
    const run = got?.run;
    if (!run || !Array.isArray(run.lanes)) continue;
    const lanes = run.lanes.filter((lane) => lane && typeof lane.name === "string");
    runs.push({ id, written: got.written, at: run.at || null, pid: run.pid, branch: run.branch, sha: run.sha, pr: run.pr, story: run.story, stopped: run.stopped,
      kind: run.kind, affected: Array.isArray(run.affected) ? run.affected : undefined, prs: Array.isArray(run.prs) ? run.prs : undefined, steps: Array.isArray(run.steps) ? run.steps : undefined, lanes, seconds: lanes.reduce((sum, lane) => sum + (Number(lane.seconds) || 0), 0), red: lanes.some((lane) => lane.status === "red") });
  }
  return runs.sort((a, b) => (Date.parse(b.at) || 0) - (Date.parse(a.at) || 0) || b.id.localeCompare(a.id));
}

module.exports = { RUN_ID, readChecks, isRunning, ownerAlive, writtenAt, alive, pendingLane };
