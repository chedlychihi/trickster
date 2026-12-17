// Clone-local lane evidence. A failed check can keep green lanes without certifying its whole commit.
const path = require("node:path");
const { createHash } = require("node:crypto");
const { readJson, writeJson, withLock } = require("../lib/artifacts");
const { retainLanes } = require("../lib/retention");
const { sourceVersion } = require("../lib/source");
const { fingerprint: contentOf } = require("../lanes/cache");
const { ghJson } = require("../lib/gh");
const { requireRepo, git } = require("./context");

const pushed = (ctx, sha) => git(ctx.root, "branch", "-r", "--contains", sha, "--list", "origin/*").trim() !== "";
const checkFile = (ctx) => path.join(ctx.trust, "checks.json");
const hash = (value) => createHash("sha256").update(value).digest("hex");
const ordered = (value) => Array.isArray(value) ? value.map(ordered) : value && typeof value === "object"
  ? Object.fromEntries(Object.keys(value).sort().map((key) => [key, ordered(value[key])])) : value;
const entryKey = (lane, pass = []) => hash(JSON.stringify(ordered({ lane: { lock: true, lockWaitSeconds: 1800, ...lane },
  pass: [...new Set(pass)].sort(), node: process.versions.node.split(".")[0], platform: process.platform })));
/** Hash every expanded entry key, its declared content and the package manifests. */
function laneKey(lane, root, { pass = [] } = {}) {
  return hash(`${entryKey(lane, pass)}\0${contentOf(root, lane)}`);
}
const keysOf = (ctx, lanes, root) => Object.fromEntries(lanes.map((lane) => [lane.name, laneKey(lane, root, { pass: ctx.config?.env?.pass || [] })]));
const laneVersion = (entry, name) => entry?.versionTree && (entry.versionTrees ? entry.versionTrees[name] : entry.versionTree);
function greens(ctx) {
  const file = readJson(checkFile(ctx), null), all = { ...(file?.greens || {}), ...(file?.laneGreens || {}) };
  if (file?.sha && !all[file.sha]) { const { greens: ignored, ...entry } = file; all[file.sha] = entry; }
  return retainLanes(all, ctx.config?.state);
}
// Existing readers treat membership in `greens` (or the top-level sha) as a full certificate. Keep partial evidence
// separate so saving one green lane of a red check cannot open those gates.
function publish(ctx, all, latest) {
  const entries = Object.entries(all), certificates = Object.fromEntries(entries.filter(([, entry]) => entry.complete !== false));
  const top = latest?.complete !== false && latest || Object.values(certificates).sort((a, b) => Date.parse(b.at) - Date.parse(a.at))[0];
  writeJson(checkFile(ctx), { ...top, greens: certificates, laneGreens: Object.fromEntries(entries.filter(([, entry]) => entry.complete === false)) });
}
/** Exact-sha lookup remains for behindPlan: its diff is the content check when no checkout is supplied. */
function greenLanes(ctx, sha, lanes, { root, keys } = {}) {
  const all = greens(ctx), entry = Object.hasOwn(all, sha) ? all[sha] : null;
  if (!entry?.laneKeys) return [];
  const current = root ? keys || keysOf(ctx, lanes, root) : null;
  return lanes.filter((lane) => entry.lanes?.includes(lane.name) && entry.laneKeys[lane.name]
    && (current ? entry.laneKeys[lane.name] === current[lane.name]
      : entry.fingerprints?.[lane.name] === entryKey(lane, ctx.config?.env?.pass || [])));
}
/** Newest matching evidence per lane, across every retained sha. File-less steps require the same tree. */
function findGreens(ctx, sha, lanes, { root = ctx.root, forced = [] } = {}) {
  const keys = keysOf(ctx, lanes, root), tree = git(root, "rev-parse", "HEAD^{tree}"), found = new Map();
  const versionTree = forced.length ? sourceVersion(root, { blankVersion: true }).fingerprint : null;
  for (const entry of Object.values(greens(ctx)).sort((a, b) => Date.parse(b.at) - Date.parse(a.at))) {
    for (const lane of greenLanes(ctx, entry.sha, lanes, { root, keys })) {
      if (found.has(lane.name)) continue;
      if (forced.includes(lane.name) && laneVersion(entry, lane.name) !== versionTree) continue;
      if ((!lane.files?.length || ["local-check", "screenshot"].includes(lane.name)) && entry.tree !== tree) continue;
      found.set(lane.name, entry);
    }
  }
  return found;
}
function reusable(ctx, sha, lanes, options = {}) {
  const entry = greens(ctx)[sha];
  return lanes.length && entry?.complete !== false && greenLanes(ctx, sha, lanes, { root: ctx.root, ...options }).length === lanes.length ? entry : null;
}
function reusableTree(ctx, sha, lanes, { root = ctx.root } = {}) {
  if (!lanes.length) return null;
  const tree = git(root, "rev-parse", `${sha}^{tree}`);
  return Object.values(greens(ctx)).find((entry) => entry.tree === tree && entry.sha !== sha && entry.complete !== false
    && !Object.keys(entry.picked || {}).length && greenLanes(ctx, entry.sha, lanes, { root }).length === lanes.length) || null;
}
/** Atomic read/merge/write keeps a concurrent save's unrelated lanes. Partial evidence never certifies a sha. */
function save(ctx, sha, lanes, { root = ctx.root, complete = true, keys, reusedFrom = {}, affected } = {}) {
  const laneKeys = root ? keysOf(ctx, lanes, root) : {};
  const versionTree = root ? sourceVersion(root, { blankVersion: true }).fingerprint : undefined;
  const stable = lanes.filter((lane) => !keys || keys[lane.name] === laneKeys[lane.name]);
  const tree = root ? git(root, "rev-parse", `${sha}^{tree}`)
    : git(path.dirname(ctx.trust), "--git-dir", path.dirname(ctx.trust), "rev-parse", `${sha}^{tree}`);
  let entry;
  withLock(checkFile(ctx), () => {
    const all = greens(ctx), old = !complete && all[sha]?.versionTree === versionTree && all[sha];
    // #677: a narrowed run never takes away this head's full certificate
    if (affected && all[sha] && all[sha].complete !== false) { entry = all[sha]; return; }
    const part = affected || old?.affected;
    const evidence = { ...old?.laneKeys };
    const versionTrees = Object.fromEntries((old?.lanes || []).map((name) => [name, laneVersion(old, name) ?? null]));
    for (const lane of stable) {
      delete evidence[lane.name];
      // behindPlan certifies by diff. It cannot turn a changed manifest into evidence the lane ran on it.
      const from = reusedFrom[lane.name];
      // Carried greens keep their original full source, including an unknown legacy source.
      versionTrees[lane.name] = (from ? laneVersion(all[from], lane.name) : versionTree) ?? null;
      if (laneKeys[lane.name] && (!from || all[from]?.laneKeys?.[lane.name] === laneKeys[lane.name])) evidence[lane.name] = laneKeys[lane.name];
    }
    entry = { sha, tree, versionTree, ...(part ? { narrowed: true, affected: part } : {}), complete: complete && !part && stable.length === lanes.length, at: new Date().toISOString(),
      lanes: [...new Set([...(old?.lanes || []), ...stable.map((lane) => lane.name)])],
      laneKeys: evidence, versionTrees,
      fingerprints: { ...old?.fingerprints, ...Object.fromEntries(stable.map((lane) => [lane.name, entryKey(lane, ctx.config?.env?.pass || [])])) } };
    publish(ctx, { ...all, [sha]: entry }, entry);
  });
  return entry;
}
function reuse(ctx, sha, entry) {
  const next = { ...entry, sha, at: new Date().toISOString() };
  withLock(checkFile(ctx), () => publish(ctx, { ...greens(ctx), [sha]: next }, next));
  return next;
}
function uncertify(ctx, sha) {
  withLock(checkFile(ctx), () => {
    const file = readJson(checkFile(ctx), null), all = greens(ctx);
    if (!all[sha]) return;
    all[sha].complete = false;
    delete all[sha].narrowed; delete all[sha].affected;
    publish(ctx, all, all[file?.sha]);
  });
}
/** A red lane voids every older green of its key; an infrastructure refusal can still invalidate a whole sha. */
function invalidate(ctx, sha, lanes, { root = ctx.root, keys } = {}) {
  const red = lanes && (keys || keysOf(ctx, lanes, root));
  withLock(checkFile(ctx), () => {
    const file = readJson(checkFile(ctx), null), all = greens(ctx);
    if (!lanes) {
      if (!Object.hasOwn(all, sha)) return;
      delete all[sha];
    }
    // a narrowed lane has no saved key to match, so a red at this head ends its narrowed green by sha
    else if (all[sha]) { delete all[sha].narrowed; delete all[sha].affected; }
    if (lanes) for (const entry of Object.values(all)) {
      const drop = lanes.filter((lane) => red[lane.name] && entry.laneKeys?.[lane.name] === red[lane.name]).map((lane) => lane.name);
      if (!drop.length) continue;
      entry.lanes = entry.lanes.filter((name) => !drop.includes(name)); entry.complete = false;
      for (const name of drop) { delete entry.laneKeys[name]; delete entry.fingerprints?.[name]; }
    }
    publish(ctx, all, all[file?.sha]);
  });
}
function post(ctx, sha, note = require("../lanes/replay-red").postNote(ctx) || "Local checks passed") {
  ghJson(["api", `repos/${requireRepo(ctx)}/statuses/${sha}`, "--method", "POST", "-f", "state=success",
    "-f", `context=${ctx.config.prGate.status}`, "-f", `description=${note.slice(0, 140)}`], { cwd: ctx.root });
}
module.exports = { laneKey, keysOf, findGreens, greenLanes, reusable, reusableTree, reuse, save, invalidate, uncertify, post, pushed };
