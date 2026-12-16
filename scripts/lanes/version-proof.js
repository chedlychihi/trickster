// A Version commit may reuse only this workflow's successful PR run of its parent on the same base. Any unread is a miss.
const fs = require("node:fs");
const { git } = require("../ship/context");
const { ghJson } = require("../lib/gh");
const { versionParent } = require("../ship/merge-gate");

function versionProof(ctx, config, systems) {
  try {
    if (process.env.GITHUB_EVENT_NAME !== "pull_request" || process.env.TRICKSTER_PR_DRAFT === "true") return false;
    const pr = JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH, "utf8")).pull_request;
    if (!pr || pr.draft !== false || !pr.number || !pr.base?.sha || !pr.base?.ref || !pr.head?.sha) return false;
    const trusted = require("../lib/config").parseConfig(git(ctx.root, "show", `${pr.base.sha}:trickster.config.json`));
    if (trusted.prGate.ci !== "github" || pr.base.ref !== trusted.branches.base) return false;
    const parent = versionParent(ctx.root, pr.head.sha);
    if (!parent || git(ctx.root, "status", "--porcelain", "--untracked-files=all")) return false;
    const repo = process.env.GITHUB_REPOSITORY;
    if (!/^[\w.-]+\/[\w.-]+$/.test(repo || "")) return false;
    const workflow = process.env.GITHUB_WORKFLOW_REF?.split(`${repo}/`)[1]?.split("@")[0] || ".github/workflows/trickster-ci.yml";
    const read = (...args) => ghJson(args[0] === "api" ? args : [...args, "--repo", repo], { cwd: ctx.root, timeout: 15000 });
    const runs = read("run", "list", "--workflow", workflow.split("/").at(-1), "--commit", parent, "--event", "pull_request", "--status", "completed", "--limit", "20",
      "--json", "databaseId,headSha,event,workflowName,status,conclusion");
    const names = { linux: "check (ubuntu-latest)", windows: "check (windows-latest)" };
    const required = [...new Set([...config.prGate.requiredChecks, ...trusted.prGate.requiredChecks, ...systems.map((one) => names[one])])];
    if (!required.length) return false;
    for (const run of runs) {
      if (run.headSha !== parent || run.event !== "pull_request" || run.status !== "completed" || run.conclusion !== "success") continue;
      // The REST answer carries the PR's base SHA at the run, which `gh run list` and `run view` do not expose.
      const meta = read("api", `repos/${repo}/actions/runs/${run.databaseId}`);
      if (meta?.path?.split("@")[0] !== workflow || meta.head_sha !== parent || meta.event !== "pull_request") continue;
      if (!meta.pull_requests?.some((one) => one.number === pr.number && one.head?.sha === parent && one.base?.sha === pr.base.sha && one.base?.ref === pr.base.ref)) continue;
      const { jobs } = read("run", "view", String(run.databaseId), "--json", "jobs");
      if (required.every((name) => {
        const checks = jobs.filter((job) => job.name === name);
        return checks.length && checks.every((job) => job.status === "completed" && job.conclusion === "success");
      })) return true;
    }
  } catch { return false; } // Missing permissions, metadata or an unreadable answer must run the lanes.
  return false;
}

module.exports = { versionProof };
