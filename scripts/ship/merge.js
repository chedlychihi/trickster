const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { context, baseGate, requireRepo } = require("./context");
const { linkedStory } = require("./story");
const { needsTests, testsWrittenOf } = require("../story/cards");
const { checkBody } = require("../hooks/pr-format");
const { readFacts } = require("../story/facts");
const { refOf } = require("../story/clone");
const { gh, ghJson } = require("../lib/gh");
const { readChecks, report, refusal } = require("./pr-checks");
const { localGate } = require("./merge-gate");
const { devHead, tagMerge } = require("./dev-release");

/** The user's Look OK: a look-ok fact recorded by "you" (a step's text carries no author, so it proves nothing) */
function lookedOk(store, id) {
  const refs = [String(id), refOf(id, store.clone())];
  return readFacts(store.factsFile).facts.some((one) => one.kind === "look-ok" && one.by === "you" && refs.includes(String(one.story)));
}

async function main(args, cwd = process.cwd()) {
  if (args.length !== 1 || !/^[1-9]\d*$/.test(args[0])) throw new Error("merge <pr>: name the PR number");
  const ctx = context(cwd);
  if (require("../lib/workflow-mode").currentMode(ctx.root, ctx.config) === "Away") throw new Error("Away never merges: only you merge; any message from you ends Away");
  const repo = requireRepo(ctx);
  const pr = ghJson(["pr", "view", args[0], "--repo", repo, "--json", "number,state,title,body,headRefName,headRefOid,baseRefName,url,isCrossRepository"], { cwd: ctx.root });
  if (pr.state !== "OPEN") throw new Error(`PR #${args[0]} is ${pr.state}; merge needs an open PR`);
  if (!/^[a-f0-9]{40}$/i.test(pr.headRefOid)) throw new Error("PR has no valid head sha");
  // The base's config and template, never the checkout's: the PR's branch could weaken its own gate.
  const gate = baseGate(ctx.root, pr.baseRefName || ctx.config.branches.base);
  const statuses = ghJson(["api", `repos/${repo}/commits/${pr.headRefOid}/statuses`, "--paginate", "--slurp"], { cwd: ctx.root }).flat();
  if (statuses.find((one) => one.context === gate.config.prGate.status)?.state !== "success")
    throw new Error(`PR head ${pr.headRefOid} has no green ${gate.config.prGate.status} status; run trickster check on that commit`);
  // gh pr checks reads the PR's current head; --match-head-commit below refuses a head that moved since pr view
  const checks = readChecks(ctx, repo, pr.number);
  report(checks);
  const red = refusal(checks, gate.config.prGate.requiredChecks);
  if (red) throw new Error(red);
  const format = checkBody(pr.body, gate.template);
  if (!format.ok) throw new Error(format.errors.join("\n"));
  const { story, store } = linkedStory(ctx.root, gate.config, { number: pr.number, title: pr.title, branch: pr.headRefName });
  if (story && needsTests(story, gate.config) && !testsWrittenOf(store, story.id)) throw new Error(`#${story.id} has no tests-written fact`);
  if (story && gate.config.ui?.lookStep && !lookedOk(store, story.id))
    throw new Error(`#${story.id} needs the user's Look OK before merge (trickster story fact ${story.id} look-ok --by you)`);
  await localGate(ctx, gate, pr); // after today's gates, before the merge: lanes and audit on the PR's head, docs-only included
  // channel dev (the base's config): the version commit on the PR's branch, certified, is the head that merges
  const { head, version } = gate.config.channel === "dev" ? await devHead(ctx, gate, repo, pr, checks) : { head: pr.headRefOid };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster-merge-"));
  try {
    const body = path.join(dir, "body.md");
    fs.writeFileSync(body, pr.body || "");
    gh(["pr", "merge", args[0], "--repo", repo, "--merge", "--match-head-commit", head, "--body-file", body], { cwd: ctx.root });
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  console.log(pr.url || `PR #${args[0]} merged`);
  if (!version) return 0;
  tagMerge(ctx, repo, pr.number, version);
  // the dev pin (docs/specs/dev-pin.md): the main checkout moves to the new tag, or one line says why not
  try { require("../install/latest").afterMerge(ctx.root, { version, base: pr.baseRefName || ctx.config.branches.base }); } catch (error) {
    console.log(`Update skipped: ${error.message}; run /trickster:update`);
  }
  return 0;
}

module.exports = { main };
