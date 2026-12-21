// The merge-train fixture of the approval-carry journeys (#611 Part 1; moved out of test/journeys/approval-carry-merge.test.js for #1142's
// gaps-run-21-12-carry.test.js): open PRs with the reviewers' APPROVED verdicts at their heads, `advance` (a commit on origin's main) and
// `mergeIn` (PR n merges origin/main, pushed, its GitHub ref, PR and green status updated).
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gitIn } = require("./project");
const { put, read } = require("./ship");
const { train, say } = require("./merge-train");
const { appendFact } = require("../../scripts/story/facts");

const lines = (text) => Array.from({ length: 20 }, (_, at) => `${text} ${at + 1}`).join("\n") + "\n";
const SECTIONS = ["Problem", "Tests", "Spec values", "Don't touch", "Done", "You'd accept when"];
/** story `id` saved on the risky route; its card declares its own file (two stories may not declare one) */
function riskyRoute(p, id) {
  const card = path.join(p.dir, `card-${id}.md`);
  fs.writeFileSync(card, [`## Files\n- \`A/pr${id}.txt\`\n`, "## Build\n- The change\n", ...SECTIONS.map((name) => `## ${name}\n- text for ${name} é\n`),
    "## First real run\n- a stale-branch test: a branch behind its base\n"].join("\n"));
  const saved = p.run("story", ["card", "save", String(id), card, "--route", "risky"], { cwd: p.main });
  assert.equal(saved.status, 0, say(saved));
}
const CARRIED = /approval carried from [0-9a-f]{9} to [0-9a-f]{9}: clean merge of main [0-9a-f]{7}, \d+ PR files unchanged/;

/**
 * `n` open PRs (feature/pr<i>, story #i) with NO approved fact; `risky` ids are on the risky route; every PR has the
 * reviewers' APPROVED verdicts at its head (card, and security for a risky one) → p.heads[i - 1] is that head H
 */
function carrying(t, { prs = 1, risky = [], files = {}, base = {}, security = true } = {}) {
  const p = train(t, Array.from({ length: prs }, (_, at) => ({ files: files[at + 1], story: { approved: false } })), { base });
  p.verdict = (story, role, value, sha = p.heads[story - 1]) => appendFact(path.join(p.state, "facts.jsonl"), { story: String(story), kind: "verdict", by: "hook", via: "hook", data: { role, verdict: value, sha } });
  for (let id = 1; id <= prs; id += 1) {
    if (risky.includes(id)) { riskyRoute(p, id); if (security) p.verdict(id, "security-reviewer", "APPROVED"); }
    p.verdict(id, "card-reviewer", "APPROVED");
  }
  /** a commit on origin's main (pushed from the main checkout) */
  p.advance = (file, text) => { put(p.main, file, text); p.git("add", "-A"); p.git("commit", "-qm", `base: ${file}`); p.git("push", "-q", "origin", "main"); };
  /** PR `n`'s branch merges origin/main and is pushed; GitHub's PR ref, the PR and its green status follow → the new head */
  p.mergeIn = (n = 1) => p.onBranch(n, () => { gitIn(p.wt, "fetch", "-q", "origin"); gitIn(p.wt, "merge", "-q", "--no-edit", "origin/main"); });
  /** PR `n`'s branch gets `change()` (commits in p.wt on feature/pr<n>) and is pushed as the PR head → the new head (#1142) */
  p.onBranch = (n, change) => {
    gitIn(p.wt, "fetch", "-q", "origin"); gitIn(p.wt, "checkout", "-q", `feature/pr${n}`); change();
    const sha = gitIn(p.wt, "rev-parse", "HEAD").trim();
    gitIn(p.wt, "push", "-q", "origin", `HEAD:refs/heads/feature/pr${n}`); gitIn(p.wt, "checkout", "-q", "feature/x");
    p.remoteGit("update-ref", `refs/pull/${n}/head`, sha);
    put(p.dir, "github.json", JSON.stringify(read(p.file).map((pr) => (pr.number === n ? { ...pr, headRefOid: sha } : pr))));
    put(p.dir, "github.json.statuses", JSON.stringify({ ...read(`${p.file}.statuses`), [sha]: [{ context: "local checks", state: "success" }] }));
    return sha;
  };
  p.carried = (n = 1) => p.facts("approved").filter((one) => String(one.story) === String(n) && one.data?.carried);
  return p;
}

module.exports = { carrying, riskyRoute, CARRIED, lines };
