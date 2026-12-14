// The dashboard's key (docs/specs/dashboard-key.md, story #900): one per clone in <state>/dashboard-key, 24 random bytes as hex,
// made at the first start, owner-readable only where the system can say so. The page never carries it: a browser gets it once
// through a link whose code works one time for 2 minutes (the last 5 live in the running dashboard's memory). A launcher
// sends the key only to a port that proved it holds it: the HMAC-SHA256 of its nonce under the key.
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const SHAPE = /^[0-9a-f]{48}$/;
const CODE_MS = 2 * 60 * 1000, CODES_KEPT = 5;
const fileOf = (dir) => path.join(dir, "dashboard-key");
const fresh = () => crypto.randomBytes(24).toString("hex");

/** The key in the folder's file, or null when it is gone, empty or broken */
function readKey(dir) {
  try { const text = fs.readFileSync(fileOf(dir), "utf8").trim(); return SHAPE.test(text) ? text : null; } catch { return null; }
}

/** `key` in a new file beside the real one, whole before anyone can see it (a reader never meets half a key) */
function stage(dir, key) {
  fs.mkdirSync(dir, { recursive: true });
  const temp = `${fileOf(dir)}.${process.pid}.${crypto.randomBytes(4).toString("hex")}`;
  fs.writeFileSync(temp, `${key}\n`, { mode: 0o600 });
  return temp;
}

/** The key of the clone: read, else made. Two starts at once end with one key: the file appears whole by an exclusive link, the loser reads it */
function ensureKey(dir) {
  for (let tries = 0; tries < 5; tries += 1) {
    const found = readKey(dir);
    if (found) return found;
    const key = fresh(), temp = stage(dir, key);
    try {
      if (fs.existsSync(fileOf(dir)) && !readKey(dir)) fs.rmSync(fileOf(dir), { force: true }); // a broken file; a whole one (the other start's) stays
      fs.linkSync(temp, fileOf(dir));
      return key;
    } catch (error) { if (error.code !== "EEXIST") throw error; }
    finally { fs.rmSync(temp, { force: true }); }
  }
  throw new Error(`the dashboard key could not be made in ${dir}`);
}

/** Writes `key` as the clone's key (a new key, or the running dashboard's own again after the file was lost) */
function writeKey(dir, key = fresh()) {
  const temp = stage(dir, key);
  try { fs.renameSync(temp, fileOf(dir)); } finally { fs.rmSync(temp, { force: true }); }
  return key;
}

const proofOf = (key, nonce) => crypto.createHmac("sha256", key).update(String(nonce)).digest("hex");
const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };

/** The one-time codes of a running dashboard, in memory: { mint() → code, use(code) → true once, within 2 minutes, clear() } */
function createCodes({ now = Date.now } = {}) {
  let live = []; // oldest first
  return {
    mint() {
      const code = crypto.randomBytes(16).toString("hex");
      live = [...live.filter((one) => now() - one.at < CODE_MS), { code, at: now() }].slice(-CODES_KEPT);
      return code;
    },
    clear() { live = []; }, // a new key: every link made before it is dead
    use(code) {
      const found = live.find((one) => same(one.code, code));
      live = live.filter((one) => one !== found);
      return Boolean(found) && now() - found.at < CODE_MS;
    },
  };
}

module.exports = { SHAPE, readKey, ensureKey, writeKey, proofOf, same, createCodes, fresh };
