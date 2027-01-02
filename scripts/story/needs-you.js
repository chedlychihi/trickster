// The attended block's session-start lines (#22; docs/specs/attended-away.md, "Spec values"): "Needs you: 2 merges, 1 spec,
// … (about N min)" and "Then Away for up to <h> h: #a, #b (about N min)". Pure; `trickster story orchestrate` prints them.
// A morning step is a `proposal` log entry (kind `later` before #313: a proposal waiting for the user). Minutes: 2 per merge, look or morning step, 3 per triage item, 20 per spec (two rounds of 10).
// Tests: test/unit/attended-away.test.js, test/lib/attended-away-rules.test.js.
const path = require("node:path");
const { statesOf, nextStage, extensionKinds } = require("./stages");
const { storyEstimate } = require("./estimates");
const { kindOf } = require("../lib/config-ci");

const MINUTES = { merge: 2, spec: 20, triage: 3, look: 2, step: 2, doneWhen: 2, wait: 1 };
const NAMES = { merge: ["merge", "merges"], spec: ["spec", "specs"], triage: ["triage item", "triage items"], look: ["look", "looks"], step: ["morning step", "morning steps"], doneWhen: ["Done when", "Done when"], wait: ["wait", "waits"] };
const ok = (check) => ["SUCCESS", "NEUTRAL", "SKIPPED"].includes(String(check.conclusion || check.state).toUpperCase());

/** A story without a finished spec: To do or Spec stage, and its kind has a Spec stage (a fix, docs or chore has none) */
const needsSpec = (item, extra) => !item.agreed && ["todo", "spec"].includes(item.stage) && nextStage("todo", item.kind, extra) === "spec";

/** The open PRs a person can merge: approved review, every check green; opts { list, repo }: a non-required generated run
 * (kindOf, required-ci-run.md A7) is left out. A display, never the gate */
const mergeable = (prs, { list, repo, shipped = new Set() } = {}) => prs.filter((pr) => ((!pr.isDraft && !pr.draft) || shipped.has(pr.number)) && pr.state === "OPEN" && pr.reviewDecision === "APPROVED"
  && (pr.statusCheckRollup || []).every((check) => ok(check) || kindOf({ name: check.name, workflow: check.workflowName, link: check.detailsUrl }, list, repo) === "non-required"));

/** The next stories the Away plan can take: not waiting for the user's look, spec done, no open round-cap question (#84 Part 0) */
function planned(stories, extra) {
  const next = statesOf(stories).find((state) => state.id === "next").items;
  return { next, ready: next.filter((item) => item.stage !== "look" && !require("./spec-parts").heldBig(item) && !needsSpec(item, extra) && !(item.steps || []).some((step) => !step.done && require("./steps").isRoundCap(step))), specs: next.filter((item) => needsSpec(item, extra)) };
}

const isProposal = (entry) => entry.type === "proposal" || entry.kind === "later";
/** #1213: the proposals still open. A `decision` with source `answer <n>` closes the first n open ones, so a later one stays */
function openProposals(item) {
  let open = [];
  for (const entry of item.log || []) {
    const answered = entry.type === "decision" && /^answer (\d+)$/.exec(entry.source || "");
    if (answered) open = open.slice(Number(answered[1]));
    else if (isProposal(entry)) open.push(entry);
  }
  return open;
}

/** { counts, minutes, line }: line "" when nothing needs the user. unlinked: the issues no story links (issue-intake) */
function needsYou({ prs = [], unlinked = [], stories = [], config, now = Date.now(), facts = [], clone = null, repo, waits = 0 }) {
  const extra = extensionKinds(config);
  const open = stories.filter((item) => item.stage !== "done");
  const counts = {
    merge: mergeable(prs, { list: config?.prGate?.requiredChecks, repo, shipped: new Set(facts.filter((one) => one.kind === "shipped").map((one) => one.data?.pr)) }).length, spec: planned(open, extra).specs.length, triage: unlinked.length,
    look: open.filter((item) => item.stage === "look").length,
    step: open.reduce((total, item) => total + openProposals(item).length, 0),
    wait: waits, // the holds asked today (waits.js, #931)
  };
  const parts = Object.entries(counts).filter(([, count]) => count > 0);
  const missing = open.filter((item) => ["spec", "tests", "building", "checks", "look", "merge"].includes(item.stage) && !item.doneWhen?.length);
  if (missing.length) parts.push(["doneWhen", missing.length]);
  const minutes = parts.reduce((total, [kind, count]) => total + count * MINUTES[kind], 0);
  return { counts, minutes, line: parts.length ? `Needs you: ${parts.map(([kind, count]) => `${count} ${NAMES[kind][count === 1 ? 0 : 1]}`).join(", ")} (about ${minutes} min)` : "" };
}

/** { ids, minutes, hours, line, left }: the ready stories in path order while the sum of their estimates fits the longest
 * Away length (work.profiles.normal.awayHours); line "" when none fits. ctx: { facts, clone, kindOf } for the estimates */
function awayPlan({ stories = [], line: drawn, config, ctx = {} }) {
  const hours = config.work.profiles.normal.awayHours;
  const ids = [];
  const stale = require("./stale-specs").pending(ctx.store, stories);
  const above = new Set(require("./one-list").aboveLine({ items: stories, line: drawn }).map((item) => item.id));
  const path = require("./planner").rankPath({ items: stories }, { ...ctx, config }).all.filter((entry) => above.has(entry.id));
  const ready = new Set(planned(stories, extensionKinds(config)).ready.map((item) => item.id));
  const { cap } = require("./one-list").storyCap(config, ctx.store?.root);
  const flying = new Set(require("./one-list").inFlight({ items: stories }).map((one) => one.id)); // a story in flight is no new start
  const leftOut = [];
  const open = new Set(path.map((entry) => entry.id));
  let minutes = 0;
  for (const entry of path) {
    const item = stories.find((one) => one.id === entry.id);
    if (stale.some((one) => one.item.id === item.id)) continue;
    const waits = [...(item.after || []).filter((one) => !one.doneAt).map((one) => one.id), ...(ctx.specs?.get(item.id)?.depends || [])];
    const why = item.route?.path === "risky" && ctx.store && require("./spec-ready").riskyHeld(ctx.store, item, { always: true }) ? "risky route" : item.needs ? "needs you" : needsSpec(item, extensionKinds(config)) ? "no agreed spec"
      : !ready.has(item.id) ? "needs your decision" : waits.some((id) => open.has(id) && !ids.includes(id)) ? "waits on a story left out" : ids.length + (flying.has(item.id) ? 0 : [...flying].filter((id) => !ids.includes(id)).length) >= cap ? "in-flight cap" : null;
    if (why) { leftOut.push(`#${item.id}: ${why}`); continue; }
    const total = storyEstimate(item, ctx).total;
    if (minutes + total > hours * 60) { leftOut.push(`#${item.id}: ${total} min does not fit`); continue; }
    ids.push(item.id);
    minutes += total;
  }
  const line = [ids.length ? `Then Away for up to ${hours} h: ${ids.map((id) => `#${id}`).join(", ")} (about ${minutes} min)` : "", ...stale.map((one) => `Skipped: #${one.item.id} (${one.item.title}): ${one.line}`)].filter(Boolean).join("\n");
  const left = leftOut.length ? `Left out: ${[...leftOut.slice(0, 5), ...(leftOut.length > 5 ? [`+${leftOut.length - 5} more`] : [])].join("; ")}` : "";
  return { ids, minutes, hours, line: [line, left].filter(Boolean).join("\n"), left };
}

const LATEST = ["tests-written", "built", "fixes", "approved", "red", "codex-red", "verdict"];
/** Each story's newest fact of the kinds a state word reads (#698): Map(String(id) → fact); facts name their story by local number, oldest first */
const latestOf = (facts = []) => new Map(facts.filter((fact) => LATEST.includes(fact.kind)).map((fact) => [String(fact.story), fact]));

/** Whether this merge waits for the owner's yes; a display decision, never a merge gate. A waiting merge must never vanish,
 * so a line is left out only where trickster is known to merge it itself (#1412). `facts`: the ones the caller already read */
function mergeNeedsUser(store, item, facts = []) {
  const Switches = require("../lib/switches"), { root, config } = store;
  if (Switches.get(root, "autoMerge").value !== "on") return true;
  const Steps = require("./steps-merge"), state = Steps.read(store.dir);
  if (state.merged?.[item.link?.pr] !== undefined) return false;
  // trickster starts a merge only for an APPROVED verdict and a green ship (ship/auto-next.js)
  const mine = require("./open-steps").factsBy({ facts }, store.clone()).get(item.id);
  if (!mine?.some((fact) => fact.kind === "verdict" && fact.data?.verdict === "APPROVED")) return true;
  const ship = require("../lib/runs").keptRows(path.join(store.dir, "runs.jsonl")).findLast((row) => row.kind === "ship" && (row.story ? String(row.story) === String(item.id) : row.branch === item.link?.branch));
  // a ship that ended before the newest build shipped an older one
  if (ship?.status !== "green" || Date.parse(ship.at) < Date.parse(mine.findLast((fact) => fact.kind === "built")?.ts)) return true;
  const WM = require("../lib/workflow-mode");
  const away = WM.currentMode(root) === "Away";
  let risky = item.route?.path === "risky";
  const start = state.starts?.[item.id];
  if (start) {
    const head = item.link?.branch && require("../dashboard/branch-heads").headOf(root, item.link.branch);
    if (!head) return true;
    if ((start.from || start.head) === head) { // `head` follows the merge's own pushes, `from` stays
      if (start.held === "risky") risky = true; // a row an older copy held; its refusal marks owner
      // no second start at this head: a refusal of any reason leaves the merge to the owner
      if ((start.held !== "risky" || start.again) && (start.owner || Steps.keysOf(store, item, start.head, item.link?.pr).refusal)) return !Steps.running(store, item.id, start.head, { mergeState: state });
    }
  }
  return require("./one-list").blocker(item) && (away || risky);
}

/** #698 value 10, local data only: [{ text, story, source }] in order: each open story's `needs`, each one waiting for its merge
 * (the latest fact `approved`), each at your look, one proposals line a story. `title(item)` names a story and `clean(text, max)`
 * cleans a text, as the lines print them */
function needsLines(list, facts = [], { title = (item) => `#${item.id}`, clean = (text) => String(text), mergeNeedsUser = () => true } = {}) {
  const latest = latestOf(facts);
  const open = list.items.filter((item) => item.stage !== "done");
  const line = (source, item, text) => ({ text: `${title(item)}: ${text}`, story: item.id, source });
  const proposals = (item) => openProposals(item).length;
  // #1192: merged past the gate with open lines; a wish that was reopened stands alone again and is not listed
  const done = new Set(list.items.filter((item) => item.stage === "done").map((item) => item.id));
  const left = list.items.filter((item) => item.stage === "done" && item.resolution?.merged)
    .flatMap((item) => require("./steps").openLines(item).filter((step) => step.from === undefined || done.has(step.from))
      .map((step) => line("checklist", item, `merged with open line ${item.id}.${step.id}: ${clean(step.text, 100)}`)));
  // #689: the question a read left on a point; it goes with its point (ticked, dropped, moved, answered anew)
  const unclear = open.filter((item) => !item.resolution).flatMap((item) => {
    const lines = require("./steps").openLines(item);
    const asked = lines.length ? lines.map((step) => [step.id, step.unclear]) : [[0, item.unclear]];
    return asked.filter(([, question]) => question).map(([n, question]) => line("point", item, `unclear point ${item.id}.${n}: ${clean(question, 100)}`));
  });
  return [
    ...left,
    ...open.filter((item) => item.needs).map((item) => line("needs", item, clean(item.needs, 100))),
    ...open.filter((item) => item.stage === "merge" && latest.get(String(item.id))?.kind === "approved" && mergeNeedsUser(item)).map((item) => line("merge", item, `merge PR #${item.link?.pr}`)),
    ...open.filter((item) => item.stage === "look").map((item) => line("look", item, "your look")),
    ...unclear,
    ...open.filter((item) => proposals(item)).map((item) => line("proposals", item, `${proposals(item)} proposal${proposals(item) === 1 ? "" : "s"}`)),
  ];
}

/** How many are open (#1197 value 5): the owner-filtered needs lines, the plan's open notes and the due holds.
 * Throws on a part it cannot read */
function openCount(store, list) {
  const { localFacts } = require("./tracks");
  const { due, waitDaysOf } = require("./waits");
  const facts = localFacts(store);
  const lines = needsLines(list, facts, { mergeNeedsUser: (item) => mergeNeedsUser(store, item, facts) });
  return lines.length + (list.needs || []).length + due(list, { now: store.now(), waitDays: waitDaysOf(store) }).length;
}

module.exports = { openCount, needsYou, awayPlan, mergeable, needsSpec, latestOf, needsLines, mergeNeedsUser, openProposals };
