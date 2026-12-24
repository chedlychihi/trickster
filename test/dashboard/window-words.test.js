// Journey window-words (docs/specs/story-window-checks-words.md, "Tests" 3 and 4; value 17, #1186). Part G. Hooks:
// test/helpers/story-window-checks.js. The line an agent writes for the user is in test/story/story-fact-lines.test.js.
const H = require("../helpers/story-window-checks");
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const { world, words, windowOf, part, parts, text, shown, tab, clock } = H;
/** The words a person sees: a closed <details> shows only its summary */
function seen(el) {
  if (!el) return "";
  if (el.nodeType !== 1) return el.nodeType === 3 ? el.textContent : "";
  const closed = el.localName === "details" && !el.hasAttribute("open");
  return [...el.childNodes].filter((one) => !closed || one.localName === "summary").map(seen).join(" ").replace(/\s+/g, " ").trim();
}

test("part G: old entries become one plain line each, without 'hook' or 'claude'; a click opens the technical text", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const id = w.add("Old entries");
  const entry = (minute, by, type, kind, words_, extra = {}) => ({ at: clock(1, 10, minute), by, type, kind, text: words_, ...extra });
  const report = (minute, words_, extra) => entry(minute, "hook", "report", "report", words_, extra);
  const review = { role: "card-reviewer", verdict: "CHANGES", sha: "a".repeat(40) };
  w.patch(id, { log: [
    entry(1, "hook", "note", "report", "builder: DONE_WITH_CONCERNS (end check red, only on the second job's tests): head bb83fb5f, branch feature/a-1274-moving-project, draft PR 651"),
    entry(2, "hook", "note", "report", "builder: Waiting on the GitHub check (`bkmonkh02`)."),
    report(3, `card-reviewer: CHANGES sha=${review.sha} (card-reviewer: CHANGES: 3 must-fix findings)`, review),
    report(4, "card-reviewer: CHANGES: PR 649 at 98d33814d, verdict recorded; one wording fix in the spec.", review),
    entry(5, "watcher", "fact", "merged", "merged PR #653", { via: "tool" }),
    entry(5, "watcher", "stage-move", "stage-move", "merge → done: PR #653 merged", { from: "merge", to: "done", why: "merged" }),
    entry(5, "watcher", "note", "report", "merged → Done"),
    entry(6, "you", "decision", "decision", "Owner 23-12, round 1: Show plain lines in the history. The rest waits.", { source: "Yes, plain lines" })] });
  const page = await windowOf(t, await w.server(), id);
  await tab(page, "history");
  await shown(page, '[data-history-switch="main"]', "the switch");
  const history = () => text(page, "[data-win-history]");
  const rows = () => parts(page, "[data-win-history] [data-entry]");
  assert.doesNotMatch(history(), /Waiting on the GitHub check/, "a paused agent is no main point");
  const listed = /main points of (\d+)/.exec(history())?.[1]; // #1305: the tab counts what its list shows
  assert.equal(/\d+/.exec(words(part(page, '[data-tab="history"]')))?.[0], listed, "the History tab and the list's total");
  part(page, '[data-history-switch="all"]').click();
  await page.until(() => /Waiting on the GitHub check/.test(history()), 6000, "everything");
  const count = (pattern) => rows().filter((el) => pattern.test(words(el))).length;
  assert.match(history(), /Built, with a remark/);
  assert.equal(count(/Code review: (\d+ )?points? to fix/), 1, "the review once");
  assert.equal(count(/\bMerged\b/i), 1, "the merge once");
  assert.match(history(), /You decided/);
  assert.match(history(), /Show plain lines in the history\./);
  assert.doesNotMatch(history(), /Owner 23-12|round 1|stopped/i);
  assert.doesNotMatch(history(), /\b(hook|claude|watcher)\b/);
  assert.doesNotMatch(seen(part(page, "[data-win-history]")), /bb83fb5f/, "the technical text is closed");
  const built = rows().find((el) => /Built, with a remark/.test(words(el)));
  (built.querySelector("button") ?? built.querySelector("summary") ?? built).click();
  await page.until(() => /bb83fb5f/.test(seen(part(page, "[data-win-history]"))), 6000, "the whole text after a click");
});

test("part G: the description of a story with an agreed spec is its Feature, whole; a Goal that is only a quote is left out", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const id = w.add("Story window", { details: "Why: Group 2 of the dashboard leftovers, takes in the Checks page look" });
  w.move(id, "building", { branch: "feature/words" });
  fs.mkdirSync(path.join(w.main, "docs", "specs"), { recursive: true });
  fs.writeFileSync(path.join(w.main, "docs", "specs", "words.md"), "<!-- template: spec -->\n# Story window\n\nFeature: the story window says once what it waits for,\nin formatted text.\nGoal: \"the data and what gets written matters\"\n\n## Spec values\n\nNone.\n");
  w.fact(id, "spec-agreed", { spec: "docs/specs/words.md" });
  const page = await windowOf(t, await w.server(), id);
  const box = () => part(page, "[data-win-details]");
  await page.until(() => /says once what it waits for, in formatted text/i.test(seen(box())), 6000, "the Feature as the description");
  assert.doesNotMatch(seen(box()), /gets written matters|Group 2|Why:/);
});

test("part G: a filed story's description drops its title, 'Why:' and merged blocks, with the whole text behind 'Notes for the builders'", { timeout: 120000 }, async (t) => {
  const w = world(t);
  const filed = w.add("Checks page look", { details: "Checks page look: Why: red checks hide behind grey rows.\n\nMerged from #90: Old wish\nThe old wish text" });
  const plain = w.add("Plain one", { details: "Keep the tax apart from the total." });
  const dashboard = await w.server();
  const page = await windowOf(t, dashboard, filed);
  const notes = () => parts(page, "summary, button").find((el) => words(el) === "Notes for the builders");
  await page.until(notes, 6000, "the line 'Notes for the builders'");
  const box = () => part(page, "[data-win-details]");
  assert.match(seen(box()), /red checks hide behind grey rows/i);
  assert.doesNotMatch(seen(box()), /Checks page look:|Why:|Old wish/);
  notes().click();
  await page.until(() => /Why:/.test(seen(part(page, '[role="tabpanel"]') ?? box())), 6000, "the whole text");
  page.close();
  const other = await windowOf(t, dashboard, plain);
  await shown(other, "[data-win-details]", "the details");
  assert.match(text(other, "[data-win-details]"), /Keep the tax apart from the total\./);
  assert.ok(!parts(other, "summary, button").some((el) => words(el) === "Notes for the builders"), "nothing to add: no line");
});

test("part G: an answered question, the round limit and a move into the plan each have their fixed sentence", { timeout: 10000 }, () => {
  const { historyRows } = require("../../scripts/dashboard/plain-words");
  const entry = (minute, type, words_) => ({ at: clock(1, 10, minute), by: "you", type, kind: type === "note" ? "note" : type, source: "dashboard answer 1", text: words_ });
  const log = [
    entry(1, "decision", "Which colour should the line be? · You: Keep it blue"),
    entry(2, "decision", "Round cap: #7 still CHANGES after 2 fix rounds. Open findings: a; b · You: accept"),
    entry(3, "note", "Moved above the line: needed for the release"),
    entry(4, "note", "Moved below the line"),
  ];
  assert.deepEqual(historyRows({ log }, [], () => "").map((row) => row.say).reverse(),
    ["You answered: Keep it blue", "Two rounds of fixes were not enough: accept", "Moved into the plan", "Moved out of the plan"]);
});

test("part G: no name line when the sentence already starts with the name", () => {
  const { historyRows } = require("../../scripts/dashboard/plain-words");
  const report = (text, extra) => ({ at: clock(1, 10, 1), type: "report", kind: "report", text, ...extra });
  const rows = historyRows({ log: [report("card-reviewer: CHANGES: 3 findings", { verdict: "CHANGES", sha: "a".repeat(40) }), report("builder: BLOCKED: no"), report("builder: DONE: x")] }, [], () => "");
  assert.deepEqual(rows.map((row) => row.who || ""), ["", "", "Builder"]);
});
