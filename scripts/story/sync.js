// The facts applied to the stories (spec Flow 4: the story follows what happened, never a hand edit): each story's unseen
// facts (past its factsSeen count, in append order) decide its agent, PR, branch, needs line and hold flag, the last one
// wins; a merged fact writes the story's resolution (its Done). The stage is never decided here: it is derived (stageOf,
// workflow-simplify-part2.md Fix 7). A forced fact (a typed --force with its reason) sets its fields. Pure: store.js reads
// the facts and saves the list. Tests: test/story/phase3-stories.test.js, test/unit/two-clones.test.js.
const { theme } = require("./mains");
const { parseRef } = require("./clone");
const { stageOf } = require("./stages");
const { setTask } = require("./extras");
const { samePr } = require("./links");
const { iso, clip } = require("./text");
const Management = require("./management-facts");
const Waits = require("./waits");
const { isWork } = require("./facts");

const AGENT_STAGE = { builder: "doing", "test-writer": "doing", codex: "doing" }; // the roles whose start the in-flight caps hold
const INBOX_FIELDS = ["inbox", "expiresAt", "snoozeUntil", "snoozeOn", "snoozeSeen", "exit", "filedInBatch"];

/** Whether the fact starts work on its story: a builder, test-writer or Codex start, a built, a PR link or a merge (#805) */
function startsWork(fact) {
  const data = fact.data || {};
  if (["agent-started", "agent-resumed"].includes(fact.kind)) return Object.hasOwn(AGENT_STAGE, data.role);
  if (["pr", "shipped"].includes(fact.kind)) return Number.isInteger(data.pr);
  return ["codex-started", "tests-written", "built", "merged"].includes(fact.kind);
}

/** The story out of the Inbox, its stage then derived as any story's; a decided one, or one not in it, as it is */
function outOfInbox(item) {
  if (!item.inbox || item.resolution) return item;
  const next = { ...item };
  for (const key of [...INBOX_FIELDS, "stage"]) delete next[key];
  return next;
}

/** A forced branch move (#887) passes the one-branch rule only as typed-set made it: just branch + movedFrom, from the story's own PR-less branch */
const isMove = (item, fact) => {
  const fields = fact.kind === "forced" ? fact.data?.fields : null;
  return Boolean(fields) && typeof fields.branch === "string" && Object.keys(fields).every((key) => ["branch", "movedFrom"].includes(key)) && fields.movedFrom === item.link?.branch && !item.link?.pr;
};

/** What one fact asks of its story: { agent, pr, branch, needs, step, merge, hold } (each only when it decides it) */
function factTarget(item, fact) {
  const data = fact.data || {};
  const pr = Number.isInteger(data.pr) ? data.pr : undefined;
  switch (fact.kind) {
    case "codex-started": return { agent: "codex", branch: data.branch };
    case "codex-done": return { agent: null, step: "Codex done: collect and review the job's changes" };
    case "cloud-done": return { agent: null, step: `Cloud build done: fetch ${data.branch}, review it and run it on Windows` };
    case "codex-red": return { agent: null, step: `Codex red: ${data.reason || "see report"}` };
    case "agent-started": case "agent-resumed": return { agent: data.role || null, branch: data.branch };
    case "agent-stopped": return { agent: !data.role || data.role === item.agent ? null : item.agent };
    case "tests-written": return { branch: item.link?.branch && !item.link.pr ? undefined : data.branch }; // a fact moves a PR-linked story's branch (as before); a branch-only link is set by hand, a fact of another branch never moves it (#353)
    case "pr": case "shipped": return { pr, branch: data.branch };
    case "look-asked": return { pr, needs: `your look${pr ? `: PR #${pr}` : ""}, then a "Look OK" step` };
    case "look-ok": return /^your look:/.test(item.needs || "") ? { needs: null } : {};
    case "merged": return { agent: null, pr, merge: { pr: data.pr, base: data.base || null, sha: data.sha || null, at: data.at || fact.ts } };
    case "closed": return { step: `PR #${data.pr} closed without a merge` };
    case "hold": return item.resolution ? {} : { hold: Waits.holdFrom(data) };
    case "unhold": return { hold: null };
    case "forced": { const { stage, movedFrom, ...fields } = data.fields || {}; return { ...fields, ...(fields.pr !== undefined ? { pr: Number(fields.pr) || null } : {}) }; }
    default: return {};
  }
}

/** The merge's log entries (stage-move, fact) and, for the open steps left, the one question asking each a home */
function mergeEntries(item, from, fact, at) {
  const { logEntry } = require("./management");
  const pr = fact.data?.pr, what = pr ? `PR #${pr}` : "its branch";
  const open = (item.steps || []).filter((step) => !step.done);
  const lines = open.map((step) => `${step.id}. ${clip(step.text, 160)}`);
  const home = open.length ? [`Step home: ${open.length} open step${open.length === 1 ? "" : "s"} left after ${what} merged; give each a new story, another open story, or wont-do: ${lines.join("; ")}`.slice(0, 2000)] : [];
  return [["stage-move", `${from} → done: ${what} merged`, { from, to: "done", why: "merged" }], ["fact", `merged ${what}`, { kind: "merged", via: fact.via || "tool" }],
    ...home.map((text) => ["proposal", text, { exit: "step-home" }])].reduce((next, [type, text, fields]) => logEntry(next, type, text, { by: fact.by || "trickster", now: at, fields }).item, item);
}

/** One fact applied (`items`: the list's, for the sub-stories; `own`: this story's facts) → { item, changes: [{ story, field, old, new, why }], notes } */
function applyFact(item, fact, now, items = [], own = [], view = {}) {
  if (Management.ownKinds.includes(fact.kind)) {
    const next = Management.applyOwn(item, fact, now);
    return { item: { ...next, touchedAt: iso(Math.max(Date.parse(item.touchedAt) || 0, Date.parse(fact.ts) || now)) }, changes: [], notes: [] };
  }
  const target = factTarget(item, fact);
  if (!isMove(item, fact) && samePr(item, { pr: target.pr, branch: target.branch }, view, { items })) {
    const text = `PR #${target.pr ?? item.link?.pr} ignored: #${item.id} is linked to PR #${item.link?.pr}`;
    return { item: require("./management").logEntry(item, "note", text, { by: fact.by, now }).item, changes: [], notes: [] };
  }
  if (fact.kind === "reverted") { // #1192: open again over the reverted PR, which counts no more
    const { resolution, doneAt, ...rest } = item;
    const open = resolution?.merged ? { ...rest, reopenedPr: fact.data.pr, reopened: (item.reopened || 0) + 1, reopenedAt: iso(now) } : item;
    return { item: require("./management").logEntry(open, "note", `reverted by PR #${fact.data.by}`, { by: fact.by, now }).item, changes: [], notes: [] };
  }
  if (fact.kind === "merged" && theme(item)) return { item, changes: [], notes: [] };
  if (fact.kind === "merged" && require("./links").staleMerge(item, target.pr)) { // the old PR of a reopened story: it neither closes the story nor ticks its steps (story #1164)
    return { item: require("./management").logEntry(item, "note", `merged fact for PR #${target.pr} ignored: #${item.id} was reopened over it`, { by: fact.by, now }).item, changes: [], notes: [] };
  }
  if (startsWork(fact) || fact.kind === "spec-agreed") item = outOfInbox(item); // the owner's yes to a spec is its triage (#857)
  const why = `${fact.kind} ${fact.ts || ""}`.trim();
  const changes = [];
  const notes = [];
  let next = { ...item, touchedAt: iso(Math.max(Date.parse(item.touchedAt) || 0, Date.parse(fact.ts) || now)) };
  // Tick only open delivery tasks, before the Done gate sees them; keep hand ticks and their attribution intact.
  const specs = fact.kind === "merged" && !isWork(fact); // #1192: a merge of only specs ends nothing
  const taskPrefix = specs ? undefined : { shipped: /^ship/i, merged: /^merge/i }[fact.kind];
  if (specs) { next.specsPr = target.pr; notes.push(`PR #${target.pr} held only specs: the story is not done`); }
  for (const task of item.tasks || []) {
    if (taskPrefix && !task.done && taskPrefix.test(task.text)) next = setTask(next, task.id, true, fact.by, now).item;
  }
  for (const step of item.steps || []) {
    if (taskPrefix && !require("./steps").isFolded(step) && !step.done && taskPrefix.test(step.text)) next = require("./steps").changeStep(next, { step: step.id, done: true }, { by: fact.by, now }).item || next;
  }
  // #1151: before the merge's log entries, so "Step home" never names a question the hook wrote
  if (fact.kind === "merged") next = require("./round-cap").closeByMerge(next, { pr: target.pr, at: Date.parse(target.merge.at) || Date.parse(fact.ts) || now, facts: own, by: fact.by });
  // A merge writes the story's Done (its resolution) unless it already has one, is held, or is a main story
  if (isWork(fact) && !item.resolution) {
    delete next.hold; // a merge of a held story clears it
    const at = Date.parse(fact.ts) || now;
    const mergedAt = Date.parse(target.merge.at) || at; // the Done is dated by the merge, not by when it was recorded
    const from = stageOf({ ...item, resolution: undefined }, view);
    next = require("./spec-parts").tickParts(next, { by: fact.by, now: at }); // part steps are closed by the merge (story #1164 R6)
    next = require("./management").moveReports(next, fact.by, at);
    next = { ...next, doneAt: iso(mergedAt), needs: null, agent: null, resolution: { ...require("./management").resolution("done", { pr: target.pr }, fact.by, mergedAt), merged: true } };
    next = mergeEntries(next, from, fact, at);
    changes.push({ story: item.id, field: "resolution", old: null, new: "done", why });
    notes.push("merged → Done");
  }
  if (startsWork(fact)) delete next.freed; // work on the story ends the mark of a hold that ended by itself (#931)
  if (target.hold !== undefined && JSON.stringify(target.hold ?? null) !== JSON.stringify(item.hold ?? null)) {
    const { hold, ...rest } = next;
    next = target.hold ? { ...rest, hold: target.hold, ...(Array.isArray(fact.data?.after) ? { after: fact.data.after.map((entry) => ({ ...entry })) } : {}) } : rest; // the hold fact carries its ends
    notes.push(target.hold ? `${fact.kind} → On hold` : `${fact.kind} → off hold`);
  }
  if (target.needs !== undefined && (target.needs ?? null) !== (next.needs ?? null)) next = { ...next, needs: target.needs };
  const agent = next.resolution ? null : target.agent;
  if (agent !== undefined && (agent ?? null) !== (next.agent ?? null)) {
    changes.push({ story: item.id, field: "agent", old: next.agent ?? null, new: agent ?? null, why });
    next = { ...next, agent: agent ?? null };
  }
  if (target.pr !== undefined && target.pr !== null && target.pr !== next.link?.pr) {
    changes.push({ story: item.id, field: "pr", old: next.link?.pr ?? null, new: target.pr, why });
    next = { ...next, link: { ...(next.link?.storyBranch ? { storyBranch: next.link.storyBranch } : {}), pr: target.pr, branch: next.link?.branch ?? null }, linkedAt: iso(now) };
  }
  if (target.branch && target.branch !== next.link?.branch) next = { ...next, link: { ...next.link, pr: next.link?.pr ?? null, branch: target.branch }, linkedAt: next.linkedAt || iso(now) };
  if (target.step) notes.push(target.step);
  return { item: next, changes, notes };
}

/** The fact's local story id when it is this clone's (a ref with no letter counts as this clone's), else null */
function localIdOf(fact, clone) {
  const ref = parseRef(fact?.story);
  return ref && (!ref.clone || ref.clone === clone) ? ref.id : null;
}

/**
 * Pure, once per list (its `inboxRepaired`; store.js runs it under the lock): the ideas an older version left in the
 * Inbox with work among their facts already seen leave it by the same rule, a merged one Done at its merge's time.
 * Work from before a park does not count: the parked date brought that story back (#805).
 */
function repairInbox(list, facts, { now = Date.now(), clone = null, view = {} } = {}) {
  const items = list.items.map((item) => {
    if (!item.inbox || item.resolution) return item;
    const seen = facts.filter((fact) => localIdOf(fact, clone) === item.id).slice(0, item.factsSeen || 0);
    const parked = seen.findLastIndex((fact) => fact.kind === "resolved" && fact.data?.kind === "parked" && fact.data.step === undefined);
    const work = seen.slice(parked + 1).filter((fact) => startsWork(fact) && !(fact.kind === "merged" && theme(item)) && !(isMove(item, fact) || samePr(item, factTarget(item, fact), view)));
    if (!work.length) return item;
    const merge = work.findLast((fact) => fact.kind === "merged");
    if (!merge) return outOfInbox(item);
    // the story's own clocks stay: an old merge's log entries must not date it back
    return { ...applyFact(item, merge, now, list.items, facts.filter((one) => localIdOf(one, clone) === item.id), view).item, updatedAt: item.updatedAt, touchedAt: item.touchedAt };
  });
  return { ...list, items, inboxRepaired: true };
}

/** A new merge reopens surviving sources from the steps under the list's lock; removed sources keep the step-home question. */
function reopenFolded(list, item, fact, touched, now) {
  const { isFolded } = require("./steps");
  const S = require("./stories"), M = require("./management");
  for (const step of item.steps.filter((step) => isFolded(step) && !step.done)) {
    const source = list.items.find((one) => one.id === step.from);
    // only a wish that was folded away: one reopened by hand and merged by its own PR is built
    if (!source || stageOf(source) !== "done" || !["moved", "duplicate", "put into"].includes(source.resolution?.kind)) continue;
    // The merged host stays Done: a wish under a closed parent returns as its own story.
    const closedParent = source.parent && list.items.some((one) => one.id === source.parent && (one.resolution || one.stage === "done"));
    const detached = closedParent ? S.setStory(list, source.id, { parent: null }, { now }) : { list };
    const opened = detached.error ? detached : S.undoStory(detached.list, source.id, { now });
    if (opened.error) continue;
    const noted = M.logEntry(opened.item, "note", `not built in PR ${fact.data?.pr}`, { by: "trickster", now }).item;
    list = { ...opened.list, items: opened.list.items.map((one) => one.id === source.id ? noted : one) };
    touched.push(source.id);
  }
  return list;
}

/** #1151: the hook's questions of the stories a merge closed before it did this itself (orchestrate --fix) */
function closeSettled(list, facts, clone) {
  const RC = require("./round-cap");
  return { ...list, items: list.items.map((item) => (item.stage === "done" && item.resolution?.merged
    ? RC.closeByMerge(item, { pr: item.resolution.pr, at: Date.parse(item.doneAt), facts: facts.filter((one) => localIdOf(one, clone) === item.id), by: "trickster" }) : item)) };
}

/** Pure: each story's unseen facts applied, one step for them → { list, changes, touched: [ids] }; nothing new: the same list */
function applyFacts(list, facts = [], { now = Date.now(), clone = null, view = list.view || {} } = {}) {
  const changes = [];
  const touched = [];
  const counts = new Map();
  let after = list;
  for (const fact of facts) {
    const id = localIdOf(fact, clone);
    if (id === null) continue;
    const count = (counts.get(id) || 0) + 1;
    counts.set(id, count);
    const item = after.items.find((one) => one.id === id);
    if (!item || count <= (item.factsSeen || 0)) continue;
    const done = applyFact(item, fact, now, after.items, facts.filter((one) => localIdOf(one, clone) === id), view);
    let next = done.item;
    changes.push(...done.changes);
    const at = fact.ts || iso(now);
    const reports = require("./management").reports(done.notes, fact.by, at);
    next = { ...next, log: [...(next.log || []), ...reports], factsSeen: count, updatedAt: iso(Math.max(Date.parse(next.updatedAt) || 0, Date.parse(at))) };
    touched.push(id);
    after = { ...after, items: after.items.map((one) => one.id === id ? next : one) };
    after = Management.related(after, item, fact, counts, now);
    if (fact.kind === "merged" && done.changes.some((change) => change.field === "resolution")) after = reopenFolded(after, next, fact, touched, now);
  }
  // A merge an older version left pending (open steps) is applied now; no fact is lost or replayed twice.
  for (const item of after.items.filter((one) => one.pendingMerge)) {
    const { pendingMerge, ...ready } = item;
    const done = applyFact(ready, pendingMerge, now, after.items, facts.filter((one) => localIdOf(one, clone) === item.id), view);
    changes.push(...done.changes);
    touched.push(item.id);
    const next = { ...done.item, log: [...(done.item.log || []), ...require("./management").reports(done.notes, pendingMerge.by, iso(now))] };
    after = { ...after, items: after.items.map((one) => one.id === item.id ? next : one) };
    if (done.changes.some((change) => change.field === "resolution")) after = reopenFolded(after, next, pendingMerge, touched, now);
  }
  after = Management.wake(after, counts, now, touched);
  return { list: groupChanges(after, now, touched), changes, touched: [...new Set(touched)] };
}

/** A plain main story (no PR of its own) at its sub-stories' stage; `touched` collects the ones moved */
function groupChanges(list, now, touched = []) {
  return list;
}

module.exports = { startsWork, AGENT_STAGE, factTarget, applyFact, repairInbox, applyFacts, localIdOf, groupChanges, closeSettled };
