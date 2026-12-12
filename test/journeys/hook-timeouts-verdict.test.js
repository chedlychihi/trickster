// #410 (docs/specs/hook-timeouts.md): a card-reviewer's APPROVED with a full sha that is the story's PR head writes the
// approved fact after the story reached Waiting merge, also when the local branch moved on since (it used to write only a
// report: "no approved fact", #409); a verdict line with a short sha prints a visible refusal line on the stop hook's
// stderr (it was a log finding only). Reviewers report through the real agents-status hook (test/helpers/guardrails.js).
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { rounding } = require("../helpers/guardrails");
const { put } = require("../helpers/ship");
const { appendFact } = require("../../scripts/story/facts");

const T = { timeout: 180000 };

test("after Waiting merge, an APPROVED on the full sha of the PR head writes the approved fact though the local branch moved on", T, (t) => {
  const p = rounding(t);
  const prHead = p.head();
  put(p.dir, "github.json", JSON.stringify([{ number: 7, state: "OPEN", title: "A change", headRefName: "feature/x", headRefOid: prHead, baseRefName: "main" }]));
  for (const kind of ["pr", "shipped"]) appendFact(path.join(p.state, "facts.jsonl"), { story: "1", kind, by: "ship", via: "tool", data: { pr: 7, branch: "feature/x" } });
  require("node:fs").writeFileSync(path.join(p.state, "view.json"), JSON.stringify({ at: new Date().toISOString(), prs: { 7: { state: "OPEN", branch: "feature/x" } }, branches: {} })); // the derived stage reads the watcher view (#438)
  require("../../scripts/story/store").openStore(p.main).reconcile();
  assert.equal(require("../../scripts/story/store").openStore(p.main).read().items.find((one) => one.id === 1).stage, "merge", "Waiting merge");
  p.fix(); // the local branch is ahead of the PR head the reviewer judged
  assert.notEqual(p.head(), prHead);
  p.verdict("card-reviewer", "APPROVED", { sha: prHead });
  assert.equal(p.factsOf("approved").length, 1, JSON.stringify(p.item().log));
  assert.deepEqual(p.verdicts().map((one) => [one.data.role, one.data.verdict, one.data.sha]), [["card-reviewer", "APPROVED", prHead]]);
});

test("a verdict command with a short sha prints a refusal naming the full sha (#884: on the command's stderr), writes no approved fact", T, (t) => {
  const p = rounding(t);
  const short = p.head().slice(0, 7);
  p.verdict("card-reviewer", "APPROVED", { sha: short });
  assert.notEqual(p.verdictRun.status, 0);
  assert.match(p.verdictRun.stderr, /verdict/i, p.verdictRun.stderr);
  assert.ok(p.verdictRun.stderr.includes(short), p.verdictRun.stderr);
  assert.match(p.verdictRun.stderr, /full (40-character )?(head )?sha/i, p.verdictRun.stderr);
  assert.equal(p.factsOf("approved").length, 0);
});
