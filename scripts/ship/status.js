const path = require("node:path");
const { readJson, writeJson, withLock } = require("../lib/artifacts");
const { retainLanes } = require("../lib/retention");
const { ghJson } = require("../lib/gh");

const checkFile = (ctx) => path.join(ctx.trust, "checks.json");
function reusable(ctx, sha, lanes) {
  const entry = readJson(checkFile(ctx), null);
  return entry?.sha === sha && retainLanes({ entry }, ctx.config.state).entry && lanes.every((name) => entry.lanes?.includes(name)) ? entry : null;
}
function save(ctx, sha, lanes) {
  const entry = { sha, lanes, at: new Date().toISOString() };
  withLock(checkFile(ctx), () => writeJson(checkFile(ctx), entry));
  return entry;
}
function invalidate(ctx, sha) {
  withLock(checkFile(ctx), () => {
    if (readJson(checkFile(ctx), null)?.sha === sha) writeJson(checkFile(ctx), null);
  });
}
function post(ctx, sha) {
  ghJson(["api", `repos/{owner}/{repo}/statuses/${sha}`, "--method", "POST", "-f", "state=success",
    "-f", `context=${ctx.config.prGate.status}`, "-f", "description=Local checks passed"], { cwd: ctx.root });
}

module.exports = { reusable, save, invalidate, post };
