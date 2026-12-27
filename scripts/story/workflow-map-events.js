// The event rows of the workflow map (#1256, docs/specs/next-step-starts-data.md): one event, its next step and who does
// it. Pure: `story` is one story's snapshot (open-steps.js builds it); a key left out is absent. Test:
// test/unit/workflow-map-events.test.js.
const critic = (s) => s.spec && s.route !== "tiny" && !s.spec.side && !s.spec.working;
const unanswered = (spec) => spec.answered < spec.findings;
const needsRead = (s) => (s.route === "risky" || s.spec.buildItems > 3) && !s.spec.readAsBuilder;
const started = (s, role, head = s.head) => Boolean(s.agents?.some((one) => one.role === role && one.head === head));
const local = (s) => s.ci !== "github";
/** The route's reviewers with no start at this head; "card-reviewer/<lens>" is its own role */
const owed = (s) => (s.reviewers || ["card-reviewer"]).filter((role) => !started(s, role));
/** Those a call still names: after the approval the lens reviews that never started; they hold up no approval */
const due = (s) => (s.review === "CHANGES" ? [] : owed(s).filter((role) => s.review !== "APPROVED" || role.includes("/")));
const reviewerDue = (s) => due(s)[0]?.split("/")[0];
const shipDone = (s) => Boolean(s.ship && s.ship.head === (s.built ? s.built.head : s.head));
const held = (s) => s.built && s.built.concerns;
/** #1427: `part` is partState's answer (steps-ship.js), left out when no part step is open */
const partIs = (s, state) => s.part?.state === state;
const ran = (s) => s.run && ["red", "green", "none"].includes(s.run.state);
const red = (s) => !local(s) && s.run?.state === "red";
const approved = (s) => s.review === "APPROVED" && !s.merged && (local(s) ? Boolean(s.built || s.pr) : Boolean(s.pr) && s.run?.state === "green");
const baseRed = (s, required) => !local(s) && s.baseRun?.state === "red" && s.baseRun.required === required && !s.baseRun.superseded && !s.baseRun.answered;

/** [row, story → who does it next, or a false value when the row is not open]; "trickster" runs the step itself */
const ROWS = [
  ["spec-committed", (s) => critic(s) && !s.spec.critiqued && s.spec.aboveLine && "spec-reviewer"],
  ["spec-critiqued", (s) => s.spec?.critiqued && unanswered(s.spec) && "main"],
  ["spec-unread", (s) => s.spec?.critiqued && !unanswered(s.spec) && !s.spec.agreed && needsRead(s) && "spec-reviewer"],
  ["spec-answered", (s) => s.spec?.critiqued && !unanswered(s.spec) && !s.spec.agreed && !needsRead(s) && (s.unattended ? "main" : "owner")],
  ["spec-ready", (s) => s.spec?.agreed && !s.card && !s.testsWritten && (s.route === "risky" ? "test-writer" : "main")],
  ["tests-written", (s) => s.testsWritten && !s.card && s.route !== "tiny" && "main"],
  ["card-saved", (s) => s.card && !s.built && !started(s, "builder") && "builder"],
  ["built", (s) => s.built && !held(s) && !shipDone(s) && (local(s) ? reviewerDue(s) : "trickster")],
  ["built-open", (s) => held(s) && !shipDone(s) && "main"],
  ["ship-stopped", (s) => shipDone(s) && s.ship.status === "red" && !started(s, "pr-shipper") && "pr-shipper"],
  ["shipped", (s) => !local(s) && s.pr && shipDone(s) && s.ship.status === "green" && ["open", "green"].includes(s.run?.state) && s.mergeTurn && reviewerDue(s)],
  ["round-due", (s) => s.review === "CHANGES" && !s.roundCap && (local(s) || ran(s)) && !started(s, "builder") && "builder"],
  ["run-red", (s) => red(s) && s.review !== "CHANGES" && s.review !== "running" && !started(s, "ci-fixer") && "ci-fixer"],
  ["round-cap", (s) => s.review === "CHANGES" && s.roundCap && "owner"],
  ["run-missing", (s) => !local(s) && s.pr && s.run?.state === "none" && "main"],
  ["part-build", (s) => partIs(s, "build") && "main"],
  ["part-tick", (s) => partIs(s, "tick") && "main"],
  // on the local route trickster ships at the approval; autoMerge is about the merge only. With a part open it only ships
  ["approved", (s) => approved(s) && !s.refusal && (!s.part || (local(s) && !shipDone(s))) && ((local(s) && !shipDone(s)) || s.autoMerge ? "trickster" : "main")],
  ["merge-refused", (s) => s.refusal && !s.merged && (s.refusal === "conflict" ? "pr-shipper" : "main")],
  ["merged", (s) => s.merged && !s.merged.recap && !s.merged.retro && "main"],
  ["base-red", (s) => baseRed(s, true) && "main"], // #1288: the main conversation calls the repair
  ["base-red-optional", (s) => baseRed(s, false) && "ci-fixer"],
];
const LIGHT = ["test-writer", "builder", "pr-shipper", "ci-fixer"]; // builders 0: these, and the ship, are the main conversation's

/** The open rows of one story → [{ row, who, waits? }]; after the approval a lens row comes last: approved wins */
function rowsOf(story) {
  const lens = (one) => Number(Boolean(one.missing) && story.review === "APPROVED");
  // a part to build: nothing of the built part is asked for any more
  const rows = partIs(story, "build") ? ROWS.filter(([row]) => row === "part-build" || row.startsWith("base-red")) : ROWS;
  return rows.flatMap(([row, next]) => {
    let who = next(story);
    if (!who) return [];
    if (story.builders === 0 && (LIGHT.includes(who) || (who === "trickster" && !shipDone(story)))) who = "main";
    return [{ row, who, ...(story.reviewers && (row === "built" || row === "shipped") && who.endsWith("-reviewer") ? { missing: due(story) } : {}), ...(row === "approved" && (story.waitingOnUser || story.mainRed) ? { waits: story.waitingOnUser || story.mainRed } : {}) }];
  }).sort((a, b) => lens(a) - lens(b));
}

module.exports = { rowsOf };
