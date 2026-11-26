// The lane result cache in `<dir>/lane-cache.json`, dir = the clone's trust folder (main-checkout.js trustDir), so a
// branch cannot commit a precomputed green.
const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");
const { sourceVersion } = require("../lib/source");
const { readJson, writeJson, withLock } = require("../lib/artifacts");
const { retainLanes } = require("../lib/retention");
const { matches } = require("./plan");

function fingerprint(root, lane) {
  const source = sourceVersion(root, { relevant: (file) => matches(file, lane.files) });
  return createHash("sha256").update(lane.command).update("\0").update(source.fingerprint).digest("hex");
}

function cacheFor(dir, retentionDays) {
  const file = path.join(dir, "lane-cache.json");
  // A lookup only reads: no lock, no rewrite, a corrupt file is a miss (save moves it aside).
  const read = () => {
    try { return JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "")); } catch (error) {
      if (error.code === "ENOENT" || error instanceof SyntaxError) return {};
      throw error;
    }
  };
  return {
    has: (name, hash) => {
      const entries = retainLanes(read(), { retentionDays });
      return Object.hasOwn(entries, name) && entries[name].hash === hash;
    },
    // Lane names are words (config schema), never __proto__.
    save: (name, hash, green) => withLock(file, () => {
      const entries = retainLanes(readJson(file, {}), { retentionDays });
      if (green) entries[name] = { hash, at: new Date().toISOString() };
      else delete entries[name];
      writeJson(file, entries);
    }),
  };
}

/** Lookup and publication share the runner's lock. options carries the check's AbortSignal through the cache. */
async function runCachedLane(root, lane, { cache, noCache, ...options }) {
  let hash;
  return require("./runner").runLane(root, lane, { ...options,
    reuse: () => {
      hash = lane.cache ? fingerprint(root, lane) : null;
      return !noCache && lane.cache && cache.has(lane.name, hash) ? { status: "skipped", reason: "cached" } : null;
    },
    save: (result) => cache.save(lane.name, hash, lane.cache && result.status === "green" && hash === fingerprint(root, lane)),
  });
}

module.exports = { fingerprint, cacheFor, runCachedLane };
