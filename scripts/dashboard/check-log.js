// GET /api/checks/<id>/log/<n>?from=<byte> (docs/specs/new-dashboard-data.md, Spec value 4; #947): up to 64 KB of the part's log from a place, the
// new place and whether the part still runs. A read for every program on this PC; nothing of the address is a path: the run's number has the
// known form, n is a place of that run's record, and the file is <state>/checks/<id>.<n>.log built here. Tests: test/dashboard/check-log-address.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { RUN_ID, pendingLane, alive } = require("../lib/check-runs");

const PIECE = 64 * 1024;
const refuse = (status, error) => ({ status, body: { error } });

/** { status, body }: the answer for the run id, the place and the `from` text of the address */
function logPiece(dir, id, place, from) {
  if (!dir || !RUN_ID.test(id) || !/^(?:0|[1-9]\d{0,3})$/.test(place)) return refuse(400, "Not a log address");
  if (from !== null && !/^\d{1,15}$/.test(from)) return refuse(400, "A byte place");
  const n = Number(place), checks = path.join(dir, "checks");
  let run;
  try { run = JSON.parse(fs.readFileSync(path.join(checks, `${id}.json`), "utf8")); } catch { return refuse(404, "Not found"); }
  const lane = Array.isArray(run?.lanes) ? run.lanes[n] : undefined;
  if (!lane) return refuse(404, "Not found");
  const running = pendingLane(lane) && alive(run.pid), start = from === null ? 0 : Number(from);
  let fd;
  try { fd = fs.openSync(path.join(checks, `${id}.${n}.log`), "r"); } catch {
    // a part that has printed nothing yet, or a green one whose log went: an empty answer to a reader who is already on it
    return running || start > 0 ? { status: 200, body: { text: "", next: start, running } } : refuse(404, "No log");
  }
  try {
    const size = fs.fstatSync(fd).size, at = Math.min(start, size), buffer = Buffer.alloc(Math.min(PIECE, size - at));
    const got = fs.readSync(fd, buffer, 0, buffer.length, at);
    let end = got;
    if (at + got < size) while (end > 0 && (buffer[end - 1] & 0xc0) === 0x80) end -= 1; // not half of a character; a lead byte left alone is cut too
    if (at + got < size && end > 0 && buffer[end - 1] >= 0xc0) end -= 1;
    return { status: 200, body: { text: buffer.toString("utf8", 0, end), next: at + end, running } };
  } finally { fs.closeSync(fd); }
}

module.exports = { logPiece, PIECE };
