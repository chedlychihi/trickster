const path = require("node:path");
const { createHash } = require("node:crypto");
const { readJson, writeJson, withLock } = require("../lib/artifacts");
const { retainLanes } = require("../lib/retention");
const { ghJson } = require("../lib/gh");
const { requireRepo, git } = require("./context");

/** true when origin has the commit (a remote-tracking branch of origin contains it): GitHub refuses others (422) */
const pushed = (ctx, sha) => git(ctx.root, "branch", "-r", "--contains", sha, "--list", "origin/*").trim() !== "";

const checkFile = (ctx) => path.join(ctx.trust, "checks.json");
// Certify the lane config that ran, not just its name. Source bytes are covered by the commit.
const fingerprint = (lane) => createHash("sha256").update(JSON.stringify({ command: lane.command, files: lane.files })).digest("hex");
function reusable(ctx, sha, lanes) {
  // An empty plan has no completed lane commands to reuse.
  if (!lanes.length) return null;
  const entry = readJson(checkFile(ctx), null);
  return entry?.sha === sha && entry.fingerprints && retainLanes({ entry }, ctx.config.state).entry
    && lanes.every((lane) => entry.lanes?.includes(lane.name) && entry.fingerprints[lane.name] === fingerprint(lane)) ? entry : null;
}
function save(ctx, sha, lanes) {
  const entry = { sha, lanes: lanes.map((lane) => lane.name),
    fingerprints: Object.fromEntries(lanes.map((lane) => [lane.name, fingerprint(lane)])), at: new Date().toISOString() };
  withLock(checkFile(ctx), () => writeJson(checkFile(ctx), entry));
  return entry;
}
function invalidate(ctx, sha) {
  withLock(checkFile(ctx), () => {
    if (readJson(checkFile(ctx), null)?.sha === sha) writeJson(checkFile(ctx), null);
  });
}
function post(ctx, sha) {
  ghJson(["api", `repos/${requireRepo(ctx)}/statuses/${sha}`, "--method", "POST", "-f", "state=success",
    "-f", `context=${ctx.config.prGate.status}`, "-f", "description=Local checks passed"], { cwd: ctx.root });
}

module.exports = { reusable, save, invalidate, post, pushed };
