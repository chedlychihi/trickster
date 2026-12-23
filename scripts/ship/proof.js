// The one proof switch (#870, values 2 to 4): a PR is proven by exactly one reader.
// `ci` reads the required runs, `local` one full local run of every lane, `train` the train's run on the group's tip.
// A fourth mode adds one reader and one enum value. `settle` (pure) works out the effective proof and shape; the merge
// path (`mergePr`, never `ready()`: the train shares that) calls `refuseByHand` and `reader`.
const MODES = ["local", "train", "ci"]; // the forced order: local < train < ci
const RUN_OF = { linux: "check (ubuntu-latest)", windows: "check (windows-latest)" };
const stricter = (a, b) => (MODES.indexOf(a) >= MODES.indexOf(b) ? a : b);

/**
 * The profile's proof and shape with where each came from. `chosen` is the user's profile, `done` the one gates apply
 * (strict when forced); `overrides` the clone's or story's `{ proof?, parallel? }`; `gate` the base's prGate (null: unread).
 * Forced strict raises `proof` only (D3, O6), never `parallel`. → { proof, proofWhy, parallel, parallelWhy }
 */
function settle({ gate, table, chosen, done, overrides = {}, forced = false, workflow = false }) {
  let proof = overrides.proof ?? table[chosen].proof, proofWhy = overrides.proof ? "override" : "profile";
  if ((forced || done !== chosen) && stricter(table[done].proof, proof) !== proof) { proof = table[done].proof; proofWhy = "forced"; }
  if (gate?.ci === "local") { proof = "local"; proofWhy = "route local"; }
  else if (gate && proof !== "ci") {
    const named = (gate.requiredChecks || []).includes(RUN_OF.linux) ? RUN_OF.linux : (gate.requiredChecks || [])[0]; // any named check keeps ci (O1)
    if (named) { proof = "ci"; proofWhy = `requiredChecks names ${named}`; }
  }
  if (workflow && gate?.ci !== "local") { proof = "ci"; proofWhy = "forced"; }
  const parallel = overrides.parallel ?? table[chosen].ci.parallel;
  return { proof, proofWhy, parallel, parallelWhy: overrides.parallel === undefined ? "profile" : "override" };
}

/** `merge <pr>` by hand never proves a `train` PR: only `merge --train` runs the group's gate */
function refuseByHand(profile) {
  if (profile.proof === "train") throw new Error("this PR's proof is train: merge it with trickster merge --train");
}

/** Which reader the merge uses for this proof: "ci" (required runs), "local" (one full local run, no CI read) */
/** A local or train proof read from the profile on the GitHub route: the full run, no CI read. The no-GitHub route (`prGate.ci: "local"`) keeps its local gate as before: green status, lanes by diff, reuse. */
const byProfile = (gate, proof) => (proof === "local" || proof === "train") && gate.config.prGate.ci === "github";
const reader = (profile) => (profile.proof === "ci" ? "ci" : "local");

/** Ready is shared with the train: it reads only CI proofs and never refuses a train proof by hand. A red or missing proof
 * comes back as `refusal`, for ready's one message (#1089). */
function checks(ctx, gate, repo, pr, profile, { wait = false, fallback = false } = {}) {
  const { strictAdds, requiring } = require("../lib/config-ci");
  const CI = require("./pr-checks");
  if (gate.config.prGate.ci !== "github") return localChecks(ctx, gate, repo, pr, CI);
  if (reader(profile) !== "ci") return { checks: { checks: [] }, added: [] };
  const added = strictAdds(gate.config.prGate, profile), list = requiring(gate, added).config.prGate.requiredChecks;
  if (!list.length) throw new Error("this PR's proof is ci but prGate.requiredChecks is empty, so no run would prove it: name the required checks in requiredChecks or choose another proof");
  const result = CI.readChecks(ctx, repo, pr.number);
  CI.report(result, list, { repo, list });
  const required = list.filter((name) => !wait || (result.checks || []).some((one) => one.name === name && !["pending", "skipping"].includes(one.bucket))); // skipping: merge asks for a full run (#957)
  // a red run refuses here only for a workflow or config edit (as before #870); otherwise the merge's wait and final read, or the GitHub train's tip, judge it
  const red = fallback && CI.refusal(result, required, { anyRed: true, github: repo, repo, list });
  return { checks: result, added, refusal: red || null };
}

/** Single-PR reader selection. One rule (owner 10-12): a PR that edits its own gate files or has an unread diff (route.fallback, from route.reason) is also run by
 * the base's local lanes, beside its proof; a `local` proof is that run. Strict's CI list is still read for a `ci` proof. */
function prepare(gate, route, { profile }) {
  refuseByHand(profile);
  gate.proof = profile.proof;
  gate.githubFallback = route.fallback = route.fallback || (gate.config.prGate.ci === "github" && reader(profile) === "local");
}

/** A local proof reads no CI unless the config names requiredChecks: that safety gate stays (CLAUDE.md), read as before #870 */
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

const path = require("node:path"), fs = require("node:fs");
const marksFile = (state) => path.join(state, "proof-prs.json");
function recorded(state, number) {
  try { return JSON.parse(fs.readFileSync(marksFile(state), "utf8"))[number] || {}; } catch { return {}; }
}
function mark(ctx, number, proof, sha) {
  const { readJson, writeJson, withLock } = require("../lib/artifacts"), file = marksFile(ctx.state);
  withLock(file, () => writeJson(file, { ...readJson(file, {}), [number]: { proof, ...(proof === "local" ? { sha } : {}) } }));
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

module.exports = { MODES, RUN_OF, stricter, settle, refuseByHand, reader, byProfile, readsLocalChecks, checks, prepare, finalLocal, mark, recorded, label, serialLabel };
