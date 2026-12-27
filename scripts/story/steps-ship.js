// Part A of the next steps (#1256 values 1-3): which head of a story waits for its ship, and the snapshot keys openSteps
// cannot know alone. The starter is scripts/ship/auto-ship.js. Tests: test/ship/next-step-{github,local}.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { snapshotOf, firstOf, shipsOf, containsIn } = require("./open-steps");
const { isWork } = require("./facts");
const { readHandoff } = require("./handoffs");

/** #1265: an unanswered call for a security look ends the story's `approved` fact too, as the merge gate reads it */
const called = (store, facts) => require("../ship/accept").lookCalled(facts, facts.map((one) => String(one.story)), store.root);

// a dropped, moved or parked step is no open part and no ticked one (steps.js noTick)
const noTick = (step) => require("./steps").noTick(step);
const openPart = (item) => (item.steps || []).some((step) => !step.done && !noTick(step) && /^Part [^\s:]+:/.test(step.text));

/** The first open part step: the X of partState */
const openPartStep = (item) => require("./spec-parts").partSteps(item).find((step) => !step.done && !noTick(step));

/** Why a built of `part` cannot be recorded for a story with open parts, else null */
function partMissing(item, part) {
  const Parts = require("./spec-parts"), open = openPartStep(item);
  if (!open) return null;
  if (!part) return `#${item.id} has open part steps: the built line needs part=<letter> (the first open part is ${Parts.partLetter(open)})`;
  const all = Parts.partSteps(item).map(Parts.partLetter);
  return all.includes(part) ? null : `part=${part} is no part of #${item.id} (${all.join(", ")})`;
}

/** #1427 (docs/specs/big-story-in-parts.md): where a story with part steps stands → { state: "build"|"review"|"ship"|"tick"|
 * "merge", part?, step? }; null: no part step, or nothing built or ticked yet. A built fact names its part. A story whose builts
 * name none (from before that) covers all its parts with one approval at `head` after the last of them */
function partState(item, facts, { local, shipped, head }) {
  const Parts = require("./spec-parts"), parts = Parts.partSteps(item);
  const at = facts.findLastIndex((fact) => fact.kind === "built");
  if (!parts.length || (at < 0 && !parts.some((step) => step.done && !noTick(step)))) return null;
  const open = openPartStep(item);
  if (!open) return { state: "merge" };
  const say = (state) => ({ state, part: Parts.partLetter(open), step: open.id });
  const named = facts.filter((fact) => fact.kind === "built" && fact.data?.part);
  if (at < 0 || (named.length && !named.some((fact) => fact.data.part === Parts.partLetter(open)))) return say("build");
  const approved = facts.slice(at + 1).some((fact) => fact.kind === "approved" && (named.length || !head || fact.data?.sha === head()));
  if (!approved && (local || shipped)) return say("review");
  return say(shipped ? "tick" : "ship");
}

/** partState over the store's run log, for an open part only, else null. Shipped: a green ship row holds the built commit */
function partOf(store, item, facts) {
  if (!openPartStep(item)) return null;
  const built = facts.findLast((fact) => fact.kind === "built");
  const shipped = () => shipsOf(item.id, firstOf(facts, built), built.data?.branch || item.link?.branch, String(built.data?.commit || ""),
    require("../lib/runs").read(path.join(store.dir, "runs.jsonl")), containsIn(store.root)).done?.status === "green";
  const head = () => require("node:child_process").spawnSync("git", ["rev-parse", "--verify", "--quiet", `${built?.data?.branch || item.link?.branch}^{commit}`],
    { cwd: store.root, encoding: "utf8", windowsHide: true, timeout: 20000 }).stdout?.trim();
  return partState(item, facts, { local: store.config.prGate.ci !== "github", shipped: Boolean(built) && shipped(), head });
}

/** Why `story tick` cannot tick step `n`: an open part step is ticked only once its part is approved and shipped; else null */
function tickRefusal(store, item, n) {
  const Parts = require("./spec-parts"), step = Parts.partSteps(item).find((one) => one.id === n);
  if (!step || step.done || noTick(step) || item.stage === "done") return null;
  const now = partOf(store, item, require("./tracks").localFacts(store).filter((fact) => String(fact.story) === String(item.id)));
  return now?.state === "tick" && now.step === n ? null
    : `#${item.id}: Part ${Parts.partLetter(step)} is not approved yet: a part is ticked after its build, review and ship (trickster next ${item.id})`;
}

/** The line of the two part states that ask for no ship and no review, else null. `head`: the story's */
function partText(part, id, head) {
  if (part?.state === "tick") return `part approved: tick it (trickster story tick ${id}.${part.step} ${head.slice(0, 9)})`;
  return part?.state === "build" ? `part done: build Part ${part.part} (save its card, then start the builder)` : null;
}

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

/** openSteps' `more` for part A: where the parts stand, the local route's approval, and a ship that died twice (a call) */
const shipMore = (store) => (item, story, facts) => {
  if (!story.built) return {};
  const local = store.config.prGate.ci !== "github";
  const approved = local && facts.findLast((fact) => fact.kind === "approved");
  const part = partOf(store, item, facts), more = part ? { part } : {};
  if (approved && String(approved.data?.sha || "").startsWith(story.head) && !called(store, facts)) more.review = "APPROVED";
  if (!story.ship && startsAt(item, story.head) >= 2) {
    let said = "";
    try { said = fs.readFileSync(path.join(store.dir, `auto-ship-${item.id}.log`), "utf8").trim().split(/\r?\n/).at(-1); } catch { said = "no ship log"; }
    more.ship = { head: story.head, status: "red", reason: said };
  }
  return more;
};

module.exports = { triggerOf, shipMore, openPart, openPartStep, partMissing, tickRefusal, partState, partOf, partText, logs, startsAt };
