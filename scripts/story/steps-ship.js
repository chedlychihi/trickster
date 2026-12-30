// Part A of the next steps (#1256 values 1-3): which head of a story waits for its ship, and the snapshot keys openSteps
// cannot know alone. The starter is scripts/ship/auto-ship.js. Tests: test/ship/next-step-{github,local}.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { snapshotOf, firstOf, shipsOf, containsIn } = require("./open-steps");
const { isWork } = require("./facts");
const { remoteBase } = require("../lib/branches");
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
  const all = Parts.partSteps(item).map(Parts.partLetter), letter = Parts.partLetter(open), named = Parts.partNames(part), known = Parts.partNames(all.join());
  if (named.some((one) => !known.includes(one))) return `part=${part} is no part of #${item.id} (${all.join(", ")})`;
  return named.includes(letter.toUpperCase()) ? null : `part=${part} is not the open part of #${item.id}: the built line needs part=${letter}`;
}

const isBuilt = (fact) => fact.kind === "built";

/** When a part opened: the latest of its step's addedAt and openedAt and the doneAt of the parts `before` it. A time that is
 * there and unreadable opens it never (fail closed); a missing one is skipped */
function openedAt(step, before) {
  const times = [step.addedAt, step.openedAt, ...before.map((one) => one.doneAt)].filter((at) => at != null);
  return Math.max(0, ...times.map((at) => (Number.isNaN(Date.parse(at)) ? Infinity : Date.parse(at))));
}

/** The built fact that counts for the open part `step`, else undefined: it names the part (a story whose builts name none:
 * any) and was written after the part opened. The parts one line names open no later than it: none waits for another's tick */
function builtOf(item, facts, step) {
  const Parts = require("./spec-parts"), parts = Parts.partSteps(item), letter = Parts.partLetter(step);
  const named = facts.some((fact) => isBuilt(fact) && fact.data?.part);
  const before = named ? parts.slice(0, parts.findIndex((one) => one.id === step.id)).filter((one) => one.done && !noTick(one)) : [];
  return facts.findLast((fact) => {
    if (!isBuilt(fact)) return false;
    const names = Parts.partNames(fact.data?.part), others = before.filter((one) => !names.includes(Parts.partLetter(one).toUpperCase()));
    return (!named || names.includes(letter.toUpperCase())) && Date.parse(fact.ts) > openedAt(step, others);
  });
}

/** `sha` is the built commit; a caller with the clone passes `containsIn`, so a commit holding it counts too */
const sameOr = (commit, sha) => sha.startsWith(commit);

/** The facts that count for the built line `facts[at]`: those from it on, and (#1490) an earlier review of its commit or one
 * holding it, unless an earlier built line already names that commit */
function counting(facts, at, contains) {
  const commit = String(facts[at].data?.commit || "");
  const used = facts.slice(0, at).some((one) => { const old = String((isBuilt(one) && one.data?.commit) || ""); return old && (old.startsWith(commit) || commit.startsWith(old)); });
  return facts.filter((one, n) => n >= at || (commit && !used && ["verdict", "approved"].includes(one.kind) && one.data?.sha && contains(commit, String(one.data.sha))));
}

/** The facts whose yes still counts (`facts`: one story's): with a part open, those that count for the last built line (an older
 * yes saw no such build). Every reader of a verdict or approval for the story's current state asks this */
function sinceBuilt(item, facts, contains = sameOr) {
  const at = openPart(item) ? facts.findLastIndex(isBuilt) : -1;
  return at < 0 ? facts : counting(facts, at, contains);
}

/** #1427 (docs/specs/big-story-in-parts.md): where a story with part steps stands → { state: "build"|"review"|"ship"|"tick"|
 * "merge", part?, step? }; null: no part step, or nothing built or ticked yet. Done takes the part's own built (builtOf) and,
 * after it, an approval of a commit that is or holds the built one (`contains(built, sha)`); unknown is not done. A story
 * whose builts name no part is approved at `head` only */
function partState(item, facts, { local, shipped, head, contains = sameOr }) {
  const Parts = require("./spec-parts"), parts = Parts.partSteps(item);
  if (!parts.length || (!facts.some(isBuilt) && !parts.some((step) => step.done && !noTick(step)))) return null;
  const open = openPartStep(item);
  if (!open) return { state: "merge" };
  const say = (state) => ({ state, part: Parts.partLetter(open), step: open.id });
  const built = builtOf(item, facts, open);
  if (!built) return say("build");
  const commit = String(built.data?.commit || ""), named = Boolean(built.data?.part);
  const approved = counting(facts, facts.indexOf(built), contains).some((fact) => fact.kind === "approved" && commit && fact.data?.sha
    && contains(commit, String(fact.data.sha)) && (named || !head || fact.data.sha === head()));
  if (!approved && (local || shipped)) return say("review");
  return say(shipped ? "tick" : "ship");
}

/** partState over the store's run log, for an open part only, else null. Shipped: a green ship row holds the built commit */
function partOf(store, item, facts) {
  const open = openPartStep(item);
  if (!open) return null;
  const built = builtOf(item, facts, open), contains = containsIn(store.root);
  const shipped = () => shipsOf(item.id, firstOf(facts, built), built.data?.branch || item.link?.branch, String(built.data?.commit || ""),
    require("../lib/runs").read(path.join(store.dir, "runs.jsonl")), contains).done?.status === "green";
  const head = () => require("node:child_process").spawnSync("git", ["rev-parse", "--verify", "--quiet", `${built?.data?.branch || item.link?.branch}^{commit}`],
    { cwd: store.root, encoding: "utf8", windowsHide: true, timeout: 20000 }).stdout?.trim();
  return partState(item, facts, { local: store.config.prGate.ci !== "github", shipped: Boolean(built) && shipped(), head, contains });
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
  const counted = local ? sinceBuilt(item, facts, containsIn(store.root)) : facts;
  const at = counted.findLastIndex((fact) => fact.kind === (local ? "approved" : "built"));
  const fact = counted[at];
  if (!fact || (local && called(store, facts)) || !snapshotOf(item, [], [], { now: store.now() })) return null;
  if (counted.slice(at + 1).some(isWork) || store.now() - Date.parse(fact.ts) > retentionDays * 86400000) return null;
  const built = facts.findLast((one) => one.kind === "built");
  const head = String((local ? fact.data?.sha : fact.data?.commit) || "");
  const branch = fact.data?.branch || built?.data?.branch || item.link?.branch || readHandoff(store.dir, item.id)?.branch || "";
  if (containsIn(store.root)(head, remoteBase(store.config.branches.base))) return null; // already merged (#1462)
  return head ? { fact: firstOf(facts, fact), head, branch, concerns: built?.data?.concerns === true } : null;
}

/** openSteps' `more` for part A: where the parts stand, the local route's approval, and a ship that died twice (a call) */
const shipMore = (store) => (item, story, facts) => {
  if (!story.built) return {};
  const local = store.config.prGate.ci !== "github";
  const approved = local && sinceBuilt(item, facts, containsIn(store.root)).findLast((fact) => fact.kind === "approved");
  const part = partOf(store, item, facts), more = part ? { part } : {};
  if (approved && String(approved.data?.sha || "").startsWith(story.head) && !called(store, facts)) more.review = "APPROVED";
  if (!story.ship && startsAt(item, story.head) >= 2) {
    let said = "";
    try { said = fs.readFileSync(path.join(store.dir, `auto-ship-${item.id}.log`), "utf8").trim().split(/\r?\n/).at(-1); } catch { said = "no ship log"; }
    more.ship = { head: story.head, status: "red", reason: said };
  }
  return more;
};

module.exports = { triggerOf, shipMore, openPart, openPartStep, partMissing, tickRefusal, builtOf, sinceBuilt, partState, partOf, partText, logs, startsAt };
