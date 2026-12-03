// Ship status record: the checks and review state kept per branch.
const path = require("node:path");
const { createHash } = require("node:crypto");
const { readJson, writeJson, withLock } = require("../lib/artifacts");
const { retainLanes } = require("../lib/retention");
const { fingerprint: contentOf } = require("../lanes/cache");
const { ghJson } = require("../lib/gh");
const { requireRepo, git } = require("./context");

/** true when origin has the commit (a remote-tracking branch of origin contains it): GitHub refuses others (422) */
const pushed = (ctx, sha) => git(ctx.root, "branch", "-r", "--contains", sha, "--list", "origin/*").trim() !== "";

const checkFile = (ctx) => path.join(ctx.trust, "checks.json");
// Certify the lane config that ran, not just its name. Source bytes are covered by the commit.
const fingerprint = (lane) => createHash("sha256").update(JSON.stringify({ command: lane.command, files: lane.files, ...(lane.testGlob ? { testGlob: lane.testGlob } : {}) })).digest("hex");
/** The clone's saved green checks by sha (#375: one per commit, kept for state.retentionDays). checks.json's top-level
 *  fields are the newest save, as before; an older single-entry file reads as its one entry */
function greens(ctx) {
  const file = readJson(checkFile(ctx), null);
  const all = { ...(file?.greens || {}) };
  if (file?.sha && !all[file.sha]) all[file.sha] = file;
  return retainLanes(all, ctx.config?.state);
}
/** The lanes of `lanes` the saved green check of `sha` ran with the same command and files; with `root` (#399: the merged
 *  checkout) also the same content of the lane's files there, an entry saved without that content never counts */
function greenLanes(ctx, sha, lanes, { root } = {}) {
  const all = greens(ctx), entry = Object.hasOwn(all, sha) ? all[sha] : null;
  if (!entry?.fingerprints) return [];
  return lanes.filter((lane) => entry.lanes?.includes(lane.name) && entry.fingerprints[lane.name] === fingerprint(lane)
    && (!root || (entry.contents?.[lane.name] && entry.contents[lane.name] === contentOf(root, lane))));
}
function reusable(ctx, sha, lanes) {
  // An empty plan has no completed lane commands to reuse.
  return lanes.length && greenLanes(ctx, sha, lanes).length === lanes.length ? { sha, ...greens(ctx)[sha] } : null;
}
/** An identical committed tree can keep its green across an amend or rebase. */
function reusableTree(ctx, sha, lanes) {
  if (!lanes.length) return null;
  const tree = git(ctx.root, "rev-parse", `${sha}^{tree}`);
  return Object.values(greens(ctx)).find((entry) => entry.tree === tree && entry.sha !== sha
    && (entry.lanes || []).length === lanes.length && !Object.keys(entry.picked || {}).length
    && greenLanes(ctx, entry.sha, lanes).length === lanes.length) || null;
}
/** Copy the evidence without promoting a picked subset to a full lane. */
function reuse(ctx, sha, entry) {
  const next = { ...entry, sha, at: new Date().toISOString() };
  withLock(checkFile(ctx), () => writeJson(checkFile(ctx), { ...next, greens: { ...greens(ctx), [sha]: next } }));
  return next;
}
/** `root`: the checkout the lanes ran in; each lane with files also keeps its content fingerprint there */
function save(ctx, sha, lanes, { root } = {}) {
  const contents = root ? Object.fromEntries(lanes.filter((lane) => Array.isArray(lane.files)).map((lane) => [lane.name, contentOf(root, lane)])) : undefined;
  // Some callers certify a branch from the common trust folder, without a checkout root.
  const tree = root || ctx.root ? git(root || ctx.root, "rev-parse", `${sha}^{tree}`)
    : git(path.dirname(ctx.trust), "--git-dir", path.dirname(ctx.trust), "rev-parse", `${sha}^{tree}`);
  const entry = { sha, tree, lanes: lanes.map((lane) => lane.name), ...(contents && { contents }),
    fingerprints: Object.fromEntries(lanes.map((lane) => [lane.name, fingerprint(lane)])), at: new Date().toISOString() };
  withLock(checkFile(ctx), () => writeJson(checkFile(ctx), { ...entry, greens: { ...greens(ctx), [sha]: entry } }));
  return entry;
}
function invalidate(ctx, sha) {
  withLock(checkFile(ctx), () => {
    const file = readJson(checkFile(ctx), null), all = greens(ctx);
    if (!Object.hasOwn(all, sha) && file?.sha !== sha) return;
    delete all[sha];
    writeJson(checkFile(ctx), file?.sha === sha ? { greens: all } : { ...file, greens: all });
  });
}
/** The shas of the clone's saved green checks */
const savedShas = (ctx) => Object.keys(greens(ctx));
function post(ctx, sha) {
  ghJson(["api", `repos/${requireRepo(ctx)}/statuses/${sha}`, "--method", "POST", "-f", "state=success",
    "-f", `context=${ctx.config.prGate.status}`, "-f", "description=Local checks passed"], { cwd: ctx.root });
}

module.exports = { greenLanes, reusable, reusableTree, reuse, save, invalidate, post, pushed, savedShas };
