// #830 (docs/specs/reviewers-share-one-verdict-line-format-.md): one report grammar. The status words of rule
// agent-reports are read by the run log, `story log` and the dashboard's run rows; no new word counts as a build's DONE.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { ROOT } = require("../helpers/project");
const { storyProject } = require("../helpers/story-mgmt");
const { outcomeOf } = require("../../scripts/lib/agent-runs");
const { VERDICTS, reportFields } = require("../../scripts/story/log-types");
const { runsOf } = require("../../scripts/dashboard/story-data");
const { saysDone } = require("../../scripts/hooks/built-gate");

const T = { timeout: 120000 };
const read = (...parts) => fs.readFileSync(path.join(ROOT, ...parts), "utf8").replace(/\r\n?/g, "\n");
/** the text of a `## <name>` section of rule agent-reports */
function section(name) {
  const found = read("rules", "agent-reports.md").split(/^## /m).find((part) => part.split("\n")[0].trim() === name);
  assert.ok(found, `rule agent-reports has a "## ${name}" section`);
  return found;
}
/** what the dashboard shows for a run that ended with each of these outcomes: { word: shown } */
function shown(t, words) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "report grammar é "));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); } catch { /* left in temp */ } });
  const now = Date.now();
  fs.writeFileSync(path.join(dir, "runs.jsonl"), words.map((word, i) => `${JSON.stringify({ kind: "agent", role: word, story: 1, agentId: `a${i}`,
    at: new Date(now - 1000).toISOString(), outcome: word })}\n`).join(""));
  const rows = runsOf({ store: { dir }, agents: [], config: {}, now }, { id: 1 });
  return Object.fromEntries(rows.map((row) => [row.role, row.outcome]));
}
const SHOWN = { DONE: "done", DONE_WITH_CONCERNS: "done", APPROVED: "done", GREEN: "done", PARTIAL: "changes", RED: "changes",
  CHANGES: "changes", NEEDS_CONTEXT: "blocked", BLOCKED: "blocked" };

test("the run log reads PARTIAL, NEEDS_CONTEXT, GREEN and RED <n> from a report's first line", T, () => {
  assert.deepEqual(["PARTIAL: 2 files skipped", "NEEDS_CONTEXT: which colour?", "GREEN", "RED 3", "PARTIALLY done"].map(outcomeOf),
    ["PARTIAL", "NEEDS_CONTEXT", "GREEN", "RED", "ended"]);
});

test("an older or a project's own first word stays ended, the old words still read", T, () => {
  assert.deepEqual(["FIXES", "Fine", "DONE: x", "DONE_WITH_CONCERNS: x", "BLOCKED: x", "APPROVED", "CHANGES"].map(outcomeOf),
    ["ended", "ended", "DONE", "DONE_WITH_CONCERNS", "BLOCKED", "APPROVED", "CHANGES"]);
});

test("no new status word counts as a build's DONE", T, () => {
  assert.deepEqual(["PARTIAL: x", "NEEDS_CONTEXT: x", "GREEN", "RED 3"].filter(saysDone), []);
});

test("story log accepts a report saved with NEEDS_CONTEXT or PARTIAL", T, (t) => {
  const p = storyProject(t);
  p.ok("add", "Cart é");
  for (const word of ["NEEDS_CONTEXT", "PARTIAL"]) p.ok("log", "1", "--kind", "report", "--role", "builder", "--verdict", word, `${word}: é`);
  assert.deepEqual(p.item(1).log.filter((one) => one.type === "report").map((one) => one.verdict), ["NEEDS_CONTEXT", "PARTIAL"]);
});

test("the dashboard's run rows show RED, PARTIAL and CHANGES as changes, NEEDS_CONTEXT and BLOCKED as blocked", T, (t) => {
  assert.deepEqual(shown(t, Object.keys(SHOWN)), SHOWN);
});

test("the rule's status words, the run log, the report verdicts and the dashboard do not drift apart", T, (t) => {
  const words = [...new Set([...section("Status words").matchAll(/`([A-Z][A-Z_]+)(?: <n>)?`/g)].map((found) => found[1]))];
  assert.deepEqual([...words].sort(), Object.keys(SHOWN).sort(), "the rule names exactly these words");
  assert.deepEqual(words.map(outcomeOf), words, "every word is an outcome of the run log");
  assert.deepEqual(shown(t, words), SHOWN, "every word has a dashboard mapping");
  const saved = words.filter((word) => !["DONE_WITH_CONCERNS", "GREEN", "RED"].includes(word));
  assert.deepEqual(saved.filter((word) => !VERDICTS.includes(word) || reportFields(`builder: ${word}: x`)?.verdict !== word), [],
    "every reviewer and report word can be saved");
});

test("the verdict way is in rule agent-reports; a reviewer file says no FIXES and keeps a short Report paragraph", T, () => {
  const verdicts = section("Verdicts");
  for (const said of ["trickster verdict <APPROVED|CHANGES> --as <role> --sha","--classes", "--design-fix", "--low"]) assert.ok(verdicts.includes(said), `Verdicts says ${said}`);
  for (const name of ["card-reviewer", "security-reviewer"]) {
    const text = read("agents", `${name}.md`);
    assert.doesNotMatch(text, /FIXES/, name);
    const report = text.split(/\n\s*\n/).map((part) => part.trim()).find((part) => part.startsWith("Report"));
    assert.ok(report.length <= 400, `${name}: Report paragraph of ${report.length} characters`);
    assert.match(report, /agent-reports/, name);
  }
});

// the stop hook reads a CHANGES report's findings from its `<file>:<line>` lines (scripts/story/fact-lines.js findingsOf)
test("a CHANGES report lists each blocking finding on its own file:line line, and both reviewer files say so", T, () => {
  assert.match(section("Verdicts").replace(/\s+/g, " "), /`CHANGES` report lists each blocking finding on its own line, starting `<file>:<line>`, then the problem and the fix/);
  for (const name of ["card-reviewer", "security-reviewer"]) {
    const report = read("agents", `${name}.md`).split(/\n\s*\n/).map((part) => part.trim()).find((part) => part.startsWith("Report"));
    assert.match(report, /CHANGES[^.]*`<file>:<line>`/, name);
  }
});
