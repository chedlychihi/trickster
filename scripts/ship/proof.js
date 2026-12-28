// What proves a PR (#870, #1483): `prGate.ci` alone. "github" reads the required runs, "local" the status of a check on this PC.
/** A red or missing proof comes back as `refusal`, for ready's one message (#1089). */
function checks(ctx, gate, repo, pr, profile, { wait = false, fallback = false } = {}) {
  const { strictAdds, requiring } = require("../lib/config-ci");
  const CI = require("./pr-checks");
  if (gate.config.prGate.ci !== "github") return localChecks(ctx, gate, repo, pr, CI);
  const added = strictAdds(gate.config.prGate, profile), list = requiring(gate, added).config.prGate.requiredChecks;
  if (!list.length) throw new Error("prGate.requiredChecks is empty, so no run would prove this PR: name the required checks in requiredChecks");
  const result = CI.readChecks(ctx, repo, pr.number);
  CI.report(result, list, { repo, list });
  const required = list.filter((name) => !wait || (result.checks || []).some((one) => one.name === name && !["pending", "skipping"].includes(one.bucket))); // skipping: merge asks for a full run (#957)
  // a red run refuses here only for a workflow or config edit (as before #870); otherwise the merge's wait and final read judge it
  const red = fallback && CI.refusal(result, required, { anyRed: true, github: repo, repo, list });
  return { checks: result, added, refusal: red || null };
}

/** A PR that edits its own gate files or has an unread diff (route.fallback, from route.reason) is also run by the base's local lanes,
 * beside the required runs (owner 10-12). */
function prepare(gate, route) {
  gate.githubFallback = route.fallback;
}

/** The local route reads no CI unless the config names requiredChecks: that safety gate stays (CLAUDE.md), read as before #870 */
const readsLocalChecks = (gate) => gate.config.prGate.ci !== "github" && gate.config.prGate.requiredChecks.length > 0;
function localChecks(ctx, gate, repo, pr, CI) {
  const statuses = require("../lib/gh").ghJson(["api", `repos/${repo}/commits/${pr.headRefOid}/statuses`, "--paginate", "--slurp"], { cwd: ctx.root }).flat();
  let missing = statuses.find((one) => one.context === gate.config.prGate.status)?.state !== "success"
    ? `PR head ${pr.headRefOid} has no green ${gate.config.prGate.status} status; run trickster check on that commit` : null;
  const lanes = missing && require("../lanes/no-lanes"); // #1193: a check there posts nothing; say what the base lacks
  if (lanes && lanes.noLanes(gate.config)) missing = `${missing}. The base has ${lanes.noLaneLine(ctx.root)}`;
  const list = gate.config.prGate.requiredChecks, kinds = { repo, list };
  if (!list.length) return { checks: { checks: [] }, added: [], refusal: missing }; // no CI unless requiredChecks is named
  const result = CI.readChecks(ctx, repo, pr.number);
  CI.report(result, list, kinds);
  const red = CI.refusal(result, require("./ci-merge").requiredFor(gate, result, false), { anyRed: true, ...kinds });
  return { checks: result, added: [], refusal: [missing, red].filter(Boolean).join("; ") };
}

/** A local verdict is bound to the same head and base, even with --no-wait; with requiredChecks a new red still refuses. */
function finalLocal(ctx, gate, repo, pr, head, judged, checks) {
  const { git } = require("./context"), { remoteBase } = require("../lib/branches");
  if (readsLocalChecks(gate)) {
    const CI = require("./pr-checks"), required = gate.config.prGate.requiredChecks, kinds = { repo, list: required };
    const parentGreen = require("./merge-gate").versionParent(ctx.root, head) === pr.headRefOid && !CI.refusal(checks, required, kinds) ? required : [];
    const again = CI.readChecks(ctx, repo, pr.number);
    CI.report(again, required, kinds);
    const red = CI.refusal(again, required, { anyRed: true, parentGreen, ...kinds });
    if (red) throw new Error(red);
  }
  const current = require("../lib/gh").ghJson(["pr", "view", String(pr.number), "--repo", repo, "--json", "headRefOid"], { cwd: ctx.root });
  if (current.headRefOid !== head) throw new Error("PR head moved during the wait; run merge again");
  const base = pr.baseRefName || gate.config.branches.base;
  git(ctx.root, "fetch", "--quiet", "origin", `+refs/heads/${base}:${remoteBase(base)}`);
  if (git(ctx.root, "rev-parse", remoteBase(base)) !== judged) throw new Error("base moved during the wait: run merge again");
}

/** Called after ship has pushed and the PR exists. Creating an existing label is idempotent. */
function serialLabel(ctx, repo, { parallel }) {
  if (parallel) return null;
  const { gh, ghJson } = require("../lib/gh"), name = "trickster-serial";
  const labels = ghJson(["label", "list", "--repo", repo, "--search", name, "--json", "name", "--limit", "100"], { cwd: ctx.root });
  if (!labels.some((one) => one.name === name)) {
    try { gh(["label", "create", name, "--repo", repo, "--description", "Run the selected lanes in one job"], { cwd: ctx.root }); }
    catch (error) { if (!/already exists/i.test(error.message)) throw error; }
  }
  return name;
}
function label(ctx, repo, pr, profile) {
  const { gh } = require("../lib/gh"), name = "trickster-serial";
  const have = (pr.labels || []).map((one) => typeof one === "string" ? one : one.name).filter((one) => one === name);
  const want = profile.parallel ? [] : [name];
  if (have.includes(name) === want.includes(name)) return false;
  if (want.length) serialLabel(ctx, repo, profile);
  gh(["pr", "edit", String(pr.number), "--repo", repo, ...(want.length ? ["--add-label", name] : ["--remove-label", name])], { cwd: ctx.root });
  console.log("PR label changed: a new run starts");
  return true;
}

module.exports = { readsLocalChecks, checks, prepare, finalLocal, label, serialLabel };
