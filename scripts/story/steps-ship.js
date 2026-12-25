// Part A of the next steps (#1256 values 1-3): which head of a story waits for its ship, and the snapshot keys openSteps
// cannot know alone. The starter is scripts/ship/auto-ship.js. Tests: test/ship/next-step-{github,local}.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { snapshotOf, firstOf } = require("./open-steps");
const { isWork } = require("./facts");
const { readHandoff } = require("./handoffs");

/** #1265: an unanswered call for a security look ends the story's `approved` fact too, as the merge gate reads it */
const called = (store, facts) => require("../ship/accept").lookCalled(facts, facts.map((one) => String(one.story)), store.root);

const openPart = (item) => (item.steps || []).some((step) => !step.done && /^Part [^\s:]+:/.test(step.text));
const logs = (item) => (item.log || []).filter((one) => String(one.text).startsWith("auto-ship:"));
/** The ships auto-ship started at `head`, by the story's log */
const startsAt = (item, head) => logs(item).filter((one) => one.text.includes(" started ") && one.text.includes(`head ${head.slice(0, 9)}`)).length;

/** The head that asks for a ship: a built one (GitHub route) or an approved one (local route) of an open story →
 * { fact, head, branch, concerns }, else null. `facts`: this story's */
function triggerOf(store, item, facts) {
  const local = store.config.prGate.ci !== "github";
  const retentionDays = store.config.state.retentionDays ?? 30;
  const at = facts.findLastIndex((fact) => fact.kind === (local ? "approved" : "built"));
  const fact = facts[at];
  if (!fact || (local && called(store, facts)) || !snapshotOf(item, [], [], { now: store.now() })) return null;
  if (facts.slice(at + 1).some(isWork) || store.now() - Date.parse(fact.ts) > retentionDays * 86400000) return null;
  const built = facts.findLast((one) => one.kind === "built");
  const head = String((local ? fact.data?.sha : fact.data?.commit) || "");
  const branch = fact.data?.branch || built?.data?.branch || item.link?.branch || readHandoff(store.dir, item.id)?.branch || "";
  return head ? { fact: firstOf(facts, fact), head, branch, concerns: built?.data?.concerns === true } : null;
}

/** openSteps' `more` for part A: the open part, the local route's approval, and a ship that died twice (a call) */
const shipMore = (store) => (item, story, facts) => {
  if (!story.built) return {};
  const local = store.config.prGate.ci !== "github";
  const approved = local && facts.findLast((fact) => fact.kind === "approved");
  const more = { built: { ...story.built, openPart: openPart(item) } };
  if (approved && String(approved.data?.sha || "").startsWith(story.head) && !called(store, facts)) more.review = "APPROVED";
  if (!story.ship && startsAt(item, story.head) >= 2) {
    let said = "";
    try { said = fs.readFileSync(path.join(store.dir, `auto-ship-${item.id}.log`), "utf8").trim().split(/\r?\n/).at(-1); } catch { said = "no ship log"; }
    more.ship = { head: story.head, status: "red", reason: said };
  }
  return more;
};

module.exports = { triggerOf, shipMore, openPart, logs, startsAt };
