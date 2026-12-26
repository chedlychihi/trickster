// The lane result cache in `<dir>/lane-cache.json`, dir = the clone's trust folder (main-checkout.js trustDir), so a
// branch cannot commit a precomputed green.
const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");
const { sourceVersion, sourceReader } = require("../lib/source");
const { readJson, writeJson, withLock } = require("../lib/artifacts");
const { retainLanes } = require("../lib/retention");
const { CONFIG_FILE } = require("../lib/config");
const { matches } = require("./plan");
const { testParts } = require("./approval");
const { rerunFor } = require("./rerun-record");
const { MANIFESTS, scan, resolve } = require("./import-map");

function fingerprint(root, lane, again) {
  const source = sourceVersion(root, { again, blankVersion: true, relevant: (file) => shared(file) || matches(file, lane.files || []) });
  const hash = createHash("sha256").update(lane.command).update("\0");
  if (lane.testGlob) hash.update(`testGlob=${JSON.stringify(lane.testGlob)}\0`);
  return hash.update(source.fingerprint).digest("hex");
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
    // #375: a testParts lane's green files { file: hash } under its base key; another base empties them
    files: (name, base) => {
      const entry = retainLanes(read(), { retentionDays })[name];
      return entry?.hash === base && entry.files ? entry.files : {};
    },
    saveFiles: (name, base, { green = {}, drop = [] }) => withLock(file, () => {
      const entries = retainLanes(readJson(file, {}), { retentionDays });
      const kept = entries[name]?.hash === base && entries[name].files ? entries[name].files : {};
      for (const one of drop) delete kept[one];
      entries[name] = { hash: base, files: { ...kept, ...green }, at: new Date().toISOString() };
      writeJson(file, entries);
    }),
  };
}

const hashOf = (...parts) => parts.reduce((hash, part) => hash.update(String(part)).update("\0"), createHash("sha256")).digest("hex");

// every lane key: lane tests read the config and the workflows; .gitattributes decides which bytes a fresh checkout gets from the same blobs
const shared = (file) => MANIFESTS.has(file) || file === CONFIG_FILE || file.startsWith(".github/") || /(^|\/)\.gitattributes$/.test(file);
/** The key of a testParts lane's file entries: its command, node major, package.json and its lock files, test/helpers/** and the lane's non-test files */
function fileBase(root, lane, parts, pass = [], again) {
  const tests = new Set(parts.paths);
  const relevant = (file) => shared(file) || file.startsWith("test/helpers/") || (matches(file, lane.files) && !tests.has(file));
  const { command, files, args, ...entry } = lane; // literal test paths have their own hashes below
  return hashOf(parts.head, JSON.stringify(entry), JSON.stringify(args?.slice(0, -parts.paths.length)),
    JSON.stringify([...new Set(pass)].sort()), process.platform, process.versions.node.split(".")[0], sourceVersion(root, { relevant, again, blankVersion: true }).fingerprint);
}

/** A test file's hash: its text and every repository file it requires or imports by a relative literal, transitively */
function fileHash(root, file, read) {
  const seen = new Set(), hash = createHash("sha256");
  const visit = (rel) => {
    if (seen.has(rel)) return;
    seen.add(rel);
    let text;
    try { text = read(rel).toString("utf8"); } catch { hash.update(`${rel}\0<missing>\0`); return; }
    hash.update(`${rel}\0`).update(text).update("\0");
    for (const spec of scan(text).requires) {
      const next = resolve(root, rel, spec);
      if (next) visit(next); // null: outside the repository
    }
  };
  visit(file);
  return hash.digest("hex");
}

/** The lane's command (and a glob lane's args) for these test files only; approval of its head covers it */
const subset = (lane, parts, files) => ({ command: [parts.head, ...files].join(" "),
  ...(lane.args ? { args: [...lane.args.slice(0, -parts.paths.length), ...files] } : {}) });

/** #375: a `node --test <files>` lane runs only its files changed since a green run; one exit code: only a green run saves */
function runFileCachedLane(root, lane, parts, { cache, noCache, rerun, only, ...options }) {
  let base, hashes, ran;
  return require("./runner").runLane(root, lane, { ...options,
    reuse: () => {
      base = fileBase(root, lane, parts, options.pass);
      const read = sourceReader(root);
      hashes = Object.fromEntries(parts.paths.map((file) => [file, fileHash(root, file, read)]));
      const saved = noCache ? {} : cache.files(lane.name, base);
      const wanted = only || parts.paths;
      ran = wanted.filter((file) => saved[file] !== hashes[file]);
      if (!ran.length) return { status: "skipped", reason: `cached: ${wanted.length} files` };
      return rerun?.plan(ran) || (ran.length < parts.paths.length ? subset(lane, parts, ran) : null);
    },
    save: (result, one, cut) => {
      rerun?.save(one, cut);
      const green = result.status === "green" && base === fileBase(root, lane, parts, options.pass, true);
      const read = green && sourceReader(root);
      const fresh = green ? ran.filter((file) => fileHash(root, file, read) === hashes[file]) : [];
      return cache.saveFiles(lane.name, base, { green: Object.fromEntries(fresh.map((file) => [file, hashes[file]])), drop: green ? [] : ran });
    },
  });
}

/** Lookup and publication share the runner's lock. options carries the check's AbortSignal through the cache. */
async function runCachedLane(root, lane, { cache, noCache, rerun: mode, only, fresh, ...options }) {
  // Reader inputs lie outside the cache key; neither lane nor file evidence covers them.
  if (fresh?.length) return require("./runner").runLane(root, lane, { ...options,
    reuse: only && (() => subset(lane, testParts(lane.command), only)) });
  // #700: check and ship only; a narrowed run (#677) neither uses nor rewrites the whole lane's failed-files record
  const rerun = only ? null : rerunFor(root, lane, { trust: options.trust, pass: options.pass, mode });
  const parts = lane.cache && testParts(lane.command);
  if (parts) return runFileCachedLane(root, lane, parts, { cache, noCache, rerun, only, ...options });
  let hash;
  const key = (again) => hashOf(fingerprint(root, lane, again), JSON.stringify(lane), JSON.stringify([...new Set(options.pass || [])].sort()), process.platform, process.versions.node.split(".")[0]);
  return require("./runner").runLane(root, lane, { ...options,
    reuse: () => {
      if (only) return subset(lane, testParts(lane.command), only);
      hash = lane.cache ? key() : null;
      if (!noCache && lane.cache && cache.has(lane.name, hash)) return { status: "skipped", reason: "cached" };
      return rerun?.plan(testParts(lane.command).paths);
    },
    save: (result, one, cut) => {
      rerun?.save(one, cut);
      return cache.save(lane.name, hash, lane.cache && result.status === "green" && hash === key(true));
    },
  });
}

module.exports = { fingerprint, cacheFor, runCachedLane, subset };
