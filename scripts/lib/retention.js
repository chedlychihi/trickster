// Cleanup of the state folder (spec "Ends / cleanup"): check results, runs, screenshots and logs older than
// `state.retentionDays` go, by their last change; stories, facts and hand-offs never expire (they are not in these
// folders, so nothing here can reach them). Tests: test/lib/phase2-config.test.js.
const fs = require("node:fs");
const path = require("node:path");

const EXPIRING = ["checks", "runs", "screenshots", "logs"];
const DAY = 24 * 3600e3;

/** Deletes the expired entries of <state>/<kind>/ (`dryRun`: only lists them); returns { removed: ["<kind>/<name>"], failed: [{ path, error }] } */
function cleanState(stateDir, { retentionDays = 30, now = Date.now(), dryRun = false } = {}) {
  const done = { removed: [], failed: [] };
  for (const kind of EXPIRING) {
    const dir = path.join(stateDir, kind);
    if (!fs.existsSync(dir)) continue;
    for (const name of fs.readdirSync(dir)) {
      const rel = `${kind}/${name}`;
      try {
        const maxAge = kind === "checks" && name.endsWith(".stop") ? DAY / 2 : retentionDays * DAY;
        if (now - fs.lstatSync(path.join(dir, name)).mtimeMs <= maxAge) continue;
        if (!dryRun) fs.rmSync(path.join(dir, name), { recursive: true, force: true });
        done.removed.push(rel);
        // a record that goes takes its part logs along (<id>.<n>.log, #947)
        if (kind === "checks" && name.endsWith(".json")) for (const log of fs.readdirSync(dir).filter((one) => one.startsWith(`${name.slice(0, -5)}.`) && /\.\d+\.log$/.test(one))) {
          if (!dryRun) fs.rmSync(path.join(dir, log), { force: true });
          done.removed.push(`${kind}/${log}`);
        }
      } catch (error) {
        if (error.code !== "ENOENT") done.failed.push({ path: rel, error: error.message }); // a log taken with its record is gone already
      }
    }
  }
  return done;
}

/** Cache entries expire separately: a new green lane must not keep another lane's old result alive. */
function retainLanes(entries, { retentionDays = 30, now = Date.now() } = {}) {
  return Object.fromEntries(Object.entries(entries).filter(([, entry]) => {
    const at = Date.parse(entry?.at);
    return Number.isFinite(at) && now - at <= retentionDays * DAY;
  }));
}

const retainRuns = (rows, { retentionDays = 30, now = Date.now() } = {}) => rows.filter((row) =>
  Number.isFinite(Date.parse(row.at)) && now - Date.parse(row.at) <= retentionDays * DAY);

module.exports = { EXPIRING, cleanState, retainLanes, retainRuns };
