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

function cacheFor(state, retentionDays) {
  const file = path.join(state, "lanes", "cache.json");
  const update = (fn) => withLock(file, () => {
    const entries = retainLanes(readJson(file, {}), { retentionDays });
    const result = fn(entries);
    writeJson(file, entries);
    return result;
  });
  return {
    has: (name, hash) => update((entries) => Object.hasOwn(entries, name) && entries[name].hash === hash),
    save: (name, hash, green) => update((entries) => {
      if (green) Object.defineProperty(entries, name, { value: { hash, at: new Date().toISOString() }, enumerable: true, configurable: true, writable: true });
      else delete entries[name];
    }),
  };
}

module.exports = { fingerprint, cacheFor };
