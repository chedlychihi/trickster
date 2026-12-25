// The GitHub rows of `trickster audit` (#1212) and where the checkout stands against origin. gh only reads here: trickster
// never merges, closes, rebases or pushes a pull request. Tests: test/install/takeover.test.js.
const { repoState, git } = require("../install/repo-state");
const { ghRun } = require("../lib/gh");
const { loadConfig } = require("../lib/config");
const { analyse } = require("../install/analyse");
const { clean } = require("./survey");

/** gh's JSON answer, or null when it cannot be read */
function ask(top, args, env) {
  try {
    const run = ghRun(args, { cwd: top, env, timeout: 30000 });
    return run.status === 0 ? JSON.parse(run.stdout || "[]") : null;
  } catch { return null; }
}

const checks = (rollup = []) => {
  const states = rollup.map((one) => String(one.conclusion || one.state || "").toUpperCase());
  if (states.some((state) => ["FAILURE", "ERROR", "TIMED_OUT", "CANCELLED"].includes(state))) return "red";
  return states.length && states.every((state) => ["SUCCESS", "SKIPPED", "NEUTRAL"].includes(state)) ? "green" : "no result";
};

/** { parts, skipped }: the open pull requests and issues, or one line naming the rows that were not read */
function remote(top, env = process.env) {
  const rows = "open pull requests and GitHub issues";
  const { status } = repoState(top, { env });
  if (["no-git", "no-commit", "no-origin", "unsupported-origin"].includes(status)) return { parts: [], skipped: `skipped: ${rows} (no GitHub origin)` };
  const prs = ask(top, ["pr", "list", "--state", "open", "--limit", "200", "--json", "number,title,author,headRefName,headRefOid,isDraft,mergeable,statusCheckRollup,updatedAt,files"], env);
  if (!prs) return { parts: [], skipped: `skipped: ${rows} (gh could not read them: is it installed and signed in?)` };
  const parts = prs.sort((a, b) => a.number - b.number).map((pr) => ({ id: `pr:${Number(pr.number)}`, kind: "pr", sha: String(pr.headRefOid || ""), title: clean(pr.title),
    label: `PR #${Number(pr.number)} \`${clean(pr.title).replace(/`/g, "'")}\``,
    found: `by ${clean(pr.author?.login)}, branch \`${clean(pr.headRefName).replace(/`/g, "'")}\`, ${checks(pr.statusCheckRollup)}${pr.isDraft ? ", draft" : ""}${pr.mergeable === "CONFLICTING" ? ", conflict" : ""}, last change ${clean(String(pr.updatedAt || "").slice(0, 10))}, ${(pr.files || []).length} files` }));
  for (const issue of ask(top, ["issue", "list", "--state", "open", "--limit", "200", "--json", "number,title"], env) || []) {
    parts.push({ id: `issue:${Number(issue.number)}`, kind: "issue", sha: "", title: clean(issue.title), label: `issue #${Number(issue.number)} \`${clean(issue.title).replace(/`/g, "'")}\``, found: "open on GitHub" });
  }
  return { parts, skipped: null };
}

/** ", last on <main>: <result>" of one workflow file, or "" when there is none to read */
function lastRun(top, file, main, env = process.env) {
  if (!file.startsWith(".github/workflows/")) return "";
  const runs = ask(top, ["run", "list", "--branch", main, "--workflow", file.slice(".github/workflows/".length), "--limit", "1", "--json", "conclusion"], env);
  return runs?.[0]?.conclusion ? `, last on ${clean(main)}: ${clean(runs[0].conclusion)}` : "";
}

/** Each pull request's state by number, or null when gh cannot be read */
function prStates(top, env = process.env) {
  const prs = ask(top, ["pr", "list", "--state", "all", "--limit", "500", "--json", "number,state,title"], env);
  return prs && Object.assign(new Map(prs.map((pr) => [Number(pr.number), pr.state])), { titles: new Map(prs.map((pr) => [Number(pr.number), clean(pr.title)])) });
}

const mainBranch = (top) => loadConfig(top)?.branches.base || analyse(top, { home: require("node:os").homedir() }).base;

/** Fetches, then { main, problem }: problem is null only on the main branch at origin's commit, else it names the way out */
function mainState(top) {
  const main = mainBranch(top);
  const say = (problem) => ({ main, problem });
  if (git(top, ["remote", "get-url", "origin"]).status !== 0) return say("no GitHub origin yet: /trickster:setup offers to create it; then push the main branch and run this again");
  if (git(top, ["fetch", "--quiet", "origin"]).status !== 0) return say("could not fetch origin: check the connection and `git remote -v`, then again");
  const branch = git(top, ["symbolic-ref", "--short", "-q", "HEAD"]).stdout.trim();
  if (branch !== main) return say(`this checkout is not on ${main}: git switch ${main}`);
  const rev = (name) => git(top, ["rev-parse", "--verify", "-q", `${name}^{commit}`]).stdout.trim();
  if (rev("HEAD") === rev(`origin/${main}`)) return say(null);
  if (git(top, ["merge-base", "--is-ancestor", "HEAD", `origin/${main}`]).status === 0) return say(`${main} is behind origin: git pull`);
  return say(`${main} has commits origin lacks: push them or open a pull request first`);
}

module.exports = { remote, lastRun, prStates, mainState, mainBranch };
