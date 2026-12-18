// A handled red PR keeps the train's exit code; its Needs you line points at the saved evidence.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { gh } = require("../lib/gh");
const { saveCause, causeTrust } = require("../lib/causes");
const { scrub } = require("../checks/secrets");

const firstLine = (text) => String(text).split("\n").find(Boolean) || "";

function fact(pr, kind, data) {
  if (pr.story) pr.store.record({ story: String(pr.story.id), kind, by: "merge-train", data });
}

/** A gate passes its already attempted save (including null); a red without a lane saves a plain record here. */
function redPr(t, pr, red, saved) {
  const clean = (text) => scrub(text).replace(/\s+/g, " ").trim(), lane = clean(red.lane), tests = (red.tests || []).map(clean);
  const reason = red.reason && clean(red.reason);
  fact(pr, "red", reason ? { pr: pr.number, reason } : { pr: pr.number, lane, tests });
  const what = reason || `lane ${lane} failed${tests.length ? ` (${tests.join(", ")})` : ""}${red.note ? ` ${red.note}` : ""}`;
  if (saved === undefined) saved = saveCause(causeTrust(t.ctx.root), { command: "merge --train", story: pr.story?.id,
    pr: pr.number, head: pr.headRefOid, reason: what, output: what });
  console.log(`Needs you: PR #${pr.number} is red in the merge train: ${what}; fix it on its branch and ship again${saved ? ` (cause: ${saved.file})` : ""}`);
  require("../story/retro-log").recordProblems(pr.store, [{ story: pr.story?.id, signal: "merge-gate", subject: `PR #${pr.number}`, cause: `merge train red: ${what}`, evidence: `${what}; log ${path.join(t.ctx.state, "runs.jsonl")}`, by: "merge" }]);
  if (reason) return;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster-train-"));
  try {
    const body = path.join(dir, "comment.md");
    fs.writeFileSync(body, `Merge train: lane ${lane} failed on this PR merged onto ${t.base}.\n${tests.map((one) => `- ${one}`).join("\n")}\nFix it on the branch and ship again.\n`);
    gh(["pr", "comment", String(pr.number), "--repo", t.repo, "--body-file", body], { cwd: t.ctx.root });
  } catch (error) { console.log(`Train: the comment on PR #${pr.number} was not posted (${firstLine(error.message)})`); } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

module.exports = { fact, redPr, firstLine };
