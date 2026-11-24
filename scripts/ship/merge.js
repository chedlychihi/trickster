const { context, template } = require("./context");
const { linkedStory } = require("./story");
const { needsTests, testsWrittenOf } = require("../story/cards");
const { checkBody } = require("../hooks/pr-format");
const { gh, ghJson } = require("../lib/gh");

function main(args, cwd = process.cwd()) {
  if (args.length !== 1 || !/^[1-9]\d*$/.test(args[0])) throw new Error("merge <pr>: name the PR number");
  const ctx = context(cwd);
  const pr = ghJson(["pr", "view", args[0], "--json", "number,state,title,body,headRefName,headRefOid,url"], { cwd: ctx.root });
  if (pr.state !== "OPEN") throw new Error(`PR #${args[0]} is ${pr.state}; merge needs an open PR`);
  if (!/^[a-f0-9]{40}$/i.test(pr.headRefOid)) throw new Error("PR has no valid head sha");
  const statuses = ghJson(["api", `repos/{owner}/{repo}/commits/${pr.headRefOid}/statuses`, "--paginate", "--slurp"], { cwd: ctx.root }).flat();
  if (statuses.find((one) => one.context === ctx.config.prGate.status)?.state !== "success")
    throw new Error(`PR head ${pr.headRefOid} has no green ${ctx.config.prGate.status} status; run trickster check on that commit`);
  const format = checkBody(pr.body, template(ctx.root, ctx.config));
  if (!format.ok) throw new Error(format.errors.join("\n"));
  const { story, store } = linkedStory(ctx.root, ctx.config, { number: pr.number, title: pr.title, branch: pr.headRefName });
  if (story && needsTests(story, ctx.config) && !testsWrittenOf(store, story.id)) throw new Error(`#${story.id} has no tests-written fact`);
  if (story && ctx.config.ui?.lookStep && !story.steps.some((step) => /^\s*look ok\b/i.test(step.text)))
    throw new Error(`#${story.id} needs the user's Look OK step before merge`);
  gh(["pr", "merge", args[0], "--merge", "--match-head-commit", pr.headRefOid, "--body", pr.body || ""], { cwd: ctx.root });
  console.log(pr.url || `PR #${args[0]} merged`);
  return 0;
}

module.exports = { main };
