// The facts applied to the stories (spec Flow 4: the stages follow what happened, never a hand edit): each story's
// unseen facts (past its factsSeen count, in append order) decide its stage, agent and PR, the last one wins. Manual
// stages (Inbox, Spec, Your look, On hold, Done) stay unless a merged or closed fact beats Your look or Spec; a forced
// fact (a typed --force with its reason) always wins. A merge that leaves an open part or sub-story notes the PR and
// sends the story back to Next ("Migration fixes (#217)"); a plain main story follows its sub-stories. Pure: store.js reads the facts and saves the list.
// Tests: test/phase3-stories.test.js, test/journeys/two-clones.test.js.
const { parseRef } = require("./clone");
const { stageLabel, lookup } = require("./stages");
const { moveTo } = require("./stories");
const { stillOpen, notePartial, setTask } = require("./extras");
const { childrenOf, groupStage } = require("./links");
const { iso, clip } = require("./text");
const Management = require("./management-facts");

const FACT_STAGE = { built: "checks", fixes: "building", approved: "checks", queued: "merge", red: "checks", shipped: "merge", closed: "checks", hold: "hold", "look-asked": "look" };
const AGENT_STAGE = { builder: "building", "test-writer": "tests", codex: "building" };
const ORDER = ["todo", "spec", "tests", "building", "checks", "look", "merge", "done"];
// The stages a working fact moves a story from; merged and closed also beat Your look and Spec
const WORKING = ["todo", "tests", "building", "checks", "merge"];
const OVERRIDABLE = ["look", "spec"];

/** What one fact asks of its story: { stage, agent, pr, branch, needs, step, merge } (each only when it decides it) */
function factTarget(item, fact) {
  const data = fact.data || {};
  const pr = Number.isInteger(data.pr) ? data.pr : undefined;
  switch (fact.kind) {
    case "codex-started": return { agent: "codex", stage: "building", branch: data.branch };
    case "codex-done": return { agent: null, step: "Codex done: collect and review the job's changes" };
    case "cloud-done": return { agent: null, step: `Cloud build done: fetch ${data.branch}, review it and run it on Windows` };
    case "codex-red": return { agent: null, stage: "checks", step: `Codex red: ${data.reason || "see report"}` };
    case "agent-started": case "agent-resumed": {
      // A test-writer never moves a story back from Tests or later; a builder does (its fix round)
      const role = lookup(AGENT_STAGE, data.role);
      const stage = role === "tests" && ORDER.indexOf(item.stage) >= ORDER.indexOf("tests") ? undefined : role;
      return { agent: data.role || null, stage, branch: data.branch };
    }
    case "agent-stopped": return { agent: !data.role || data.role === item.agent ? null : item.agent };
    case "tests-written": return { stage: ["todo", "spec"].includes(item.stage) ? "tests" : undefined, branch: item.link?.branch && !item.link.pr ? undefined : data.branch }; // a fact moves a PR-linked story's branch (as before); a branch-only link is set by hand, a fact of another branch never moves it (#353)
    case "pr": case "shipped": return { stage: item.stage === "look" && pr === item.link?.pr ? undefined : "merge", pr, branch: data.branch, part: data.part === true };
    case "look-asked": return { stage: "look", pr, needs: `your look: PR #${data.pr}, then a "Look OK" step` };
    case "look-ok": return item.stage === "look" ? { stage: "merge", needs: null } : {};
    case "merged": return data.part === true ? { pr } : { stage: "done", agent: null, pr, merge: { pr: data.pr, base: data.base || null, sha: data.sha || null, at: data.at || fact.ts } };
    case "closed": return { stage: "checks", step: `PR #${data.pr} closed without a merge` };
    case "unhold": return item.stage === "hold" ? { stage: data.stage || "todo" } : {};
    case "forced": return { ...(data.fields || {}), ...(data.fields?.pr !== undefined ? { pr: Number(data.fields.pr) || null } : {}) };
    default: return lookup(FACT_STAGE, fact.kind) ? { stage: FACT_STAGE[fact.kind] } : {};
  }
}

/** Whether a fact may move a story out of its stage, and the note when it beats a manual one */
function stageRule(item, fact) {
  if (fact.kind === "forced" || (fact.kind === "unhold" && item.stage === "hold") || (fact.kind === "look-ok" && item.stage === "look")) return { moves: true };
  if (item.stage === "hold") return { moves: false };
  if (fact.kind === "hold") return { moves: item.stage !== "done" };
  if (item.stage === "spec" && fact.kind === "tests-written") return { moves: true };
  if (["merged", "closed"].includes(fact.kind) && OVERRIDABLE.includes(item.stage)) return { moves: true, note: `${fact.kind}: overrode ${stageLabel(item.stage)}` };
  if (fact.kind === "agent-started" && item.stage === "spec") return { moves: true }; // the spec agreed: its agent starts the next stage
  return { moves: WORKING.includes(item.stage) };
}

/** The PR a part story's merge leaves open: its latest `pr` fact for another PR with no merged fact → { pr, branch, part } or null */
function nextPart(own, merged) {
  const done = new Set(own.filter((one) => one.kind === "merged").map((one) => Number(one.data?.pr)));
  const next = own.filter((one) => one.kind === "pr" && Number(one.data?.pr) !== merged && !done.has(Number(one.data?.pr))).pop();
  return next ? { pr: Number(next.data.pr), branch: next.data.branch, part: next.data.part === true } : null;
}

/** The merge's log entries (stage-move, fact) and, for the open steps left, the one question asking each a home */
function mergeEntries(item, from, fact, at) {
  const { logEntry } = require("./management");
  const pr = fact.data?.pr;
  const open = (item.steps || []).filter((step) => !step.done);
  const lines = open.map((step) => `${step.id}. ${clip(step.text, 160)}`);
  const home = open.length ? [`Step home: ${open.length} open step${open.length === 1 ? "" : "s"} left after PR #${pr} merged; give each a new story, another open story, or wont-do: ${lines.join("; ")}`.slice(0, 2000)] : [];
  return [["stage-move", `${from} → done: PR #${pr} merged`, { from, to: "done", why: "merged" }], ["fact", `merged PR #${pr}`, { kind: "merged", via: fact.via || "tool" }],
    ...home.map((text) => ["proposal", text, { exit: "step-home" }])].reduce((next, [type, text, fields]) => logEntry(next, type, text, { by: fact.by || "trickster", now: at, fields }).item, item);
}

/** One fact applied (`items`: the list's, for the sub-stories; `own`: this story's facts) → { item, changes: [{ story, field, old, new, why }], notes } */
function applyFact(item, fact, now, items = [], own = []) {
  if (Management.ownKinds.includes(fact.kind)) {
    const next = Management.applyOwn(item, fact, now);
    return { item: { ...next, touchedAt: iso(Math.max(Date.parse(item.touchedAt) || 0, Date.parse(fact.ts) || now)) }, changes: [], notes: [] };
  }
  const target = factTarget(item, fact);
  if (fact.kind === "merged" && fact.data?.part === true) Object.assign(target, nextPart(own, Number(fact.data.pr)) || {}); // the link moves to the next open PR
  const why = `${fact.kind} ${fact.ts || ""}`.trim();
  const changes = [];
  const notes = [];
  let next = { ...item, touchedAt: iso(Math.max(Date.parse(item.touchedAt) || 0, Date.parse(fact.ts) || now)) };
  // Tick only open delivery tasks, before the Done gate sees them; keep hand ticks and their attribution intact.
  const taskPrefix = { shipped: /^ship/i, merged: /^merge/i }[fact.kind];
  for (const task of item.tasks || []) {
    if (taskPrefix && !task.done && taskPrefix.test(task.text)) next = setTask(next, task.id, true, fact.by, now).item;
  }
  for (const step of item.steps || []) {
    if (taskPrefix && !step.done && taskPrefix.test(step.text)) next = require("./steps").changeStep(next, { step: step.id, done: true }, { by: fact.by, now }).item || next;
  }
  const rule = stageRule(item, fact);
  const decided = { ...(item.factsDecided || {}) };
  if (fact.kind === "merged" && target.stage && rule.moves) {
    const sub = childrenOf(items, item.id).find((child) => child.stage !== "done");
    const open = stillOpen({ ...next, steps: [] }, { number: target.pr }) || (sub && `#${sub.id} ${sub.title}`); // open steps never hold a merge: they get a question
    if (open) {
      if (item.stage !== "todo") changes.push({ story: item.id, field: "stage", old: item.stage, new: "todo", why });
      const noted = notePartial(next, { number: target.pr }, now, open);
      return { item: item.stage === "todo" ? noted : moveTo(noted, "todo", { now, by: fact.by, why: "part merged" }), changes, notes };
    }
    next = require("./management").moveReports(next, fact.by, Date.parse(fact.ts) || now);
  }
  if (target.stage && target.stage !== item.stage && rule.moves) {
    changes.push({ story: item.id, field: "stage", old: item.stage, new: target.stage, why });
    next = moveTo(next, target.stage, { now, by: fact.by, why: fact.kind === "forced" && fact.data?.why === "undo" ? "undo" : fact.kind });
    if (target.stage === "done" && fact.kind === "merged") {
      next.closedBy = { by: "merge", pr: target.pr };
      next = mergeEntries(next, item.stage, fact, Date.parse(fact.ts) || now);
    }
    notes.push(rule.note || `${fact.kind} → ${stageLabel(target.stage)}`);
    // an undo puts the stage back and leaves it open to typed moves, as before the undone move (#376)
    if (fact.kind === "forced" && fact.data?.why === "undo") delete decided.stage;
    else decided.stage = { value: next.stage, fact: why };
  }
  if (target.merge && next.stage === "done") next = { ...next, merge: target.merge, resolution: require("./management").resolution("done", { pr: target.pr }, fact.by, Date.parse(fact.ts) || now) };
  if (target.needs !== undefined && next.stage === target.stage && (target.needs ?? null) !== (next.needs ?? null)) next = { ...next, needs: target.needs };
  const agent = next.stage === "done" ? null : target.agent;
  if (agent !== undefined && (agent ?? null) !== (next.agent ?? null)) {
    changes.push({ story: item.id, field: "agent", old: next.agent ?? null, new: agent ?? null, why });
    next = { ...next, agent: agent ?? null, agentAt: agent ? iso(now) : null };
  }
  if (agent !== undefined) decided.agent = { value: next.agent ?? null, fact: why };
  if (target.pr !== undefined && target.pr !== null && target.pr !== next.link?.pr) {
    changes.push({ story: item.id, field: "pr", old: next.link?.pr ?? null, new: target.pr, why });
    next = { ...next, link: { ...(next.link?.storyBranch ? { storyBranch: next.link.storyBranch } : {}), pr: target.pr, branch: next.link?.branch ?? null, ...(target.part ? { part: true } : {}) }, linkedAt: iso(now) };
    decided.pr = { value: target.pr, fact: why };
  }
  if (target.branch && target.branch !== next.link?.branch) next = { ...next, link: { ...next.link, pr: next.link?.pr ?? null, branch: target.branch }, linkedAt: next.linkedAt || iso(now) };
  if (target.step) notes.push(target.step);
  if (Object.keys(decided).length) next = { ...next, factsDecided: decided };
  return { item: next, changes, notes };
}

/** The fact's local story id when it is this clone's (a ref with no letter counts as this clone's), else null */
function localIdOf(fact, clone) {
  const ref = parseRef(fact?.story);
  return ref && (!ref.clone || ref.clone === clone) ? ref.id : null;
}

/** Pure: each story's unseen facts applied, one step for them → { list, changes, touched: [ids] }; nothing new: the same list */
function applyFacts(list, facts = [], { now = Date.now(), clone = null } = {}) {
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
    const done = applyFact(item, fact, now, after.items, facts.filter((one) => localIdOf(one, clone) === id));
    let next = done.item;
    changes.push(...done.changes);
    const at = fact.ts || iso(now);
    const reports = require("./management").reports(done.notes, fact.by, at);
    next = { ...next, log: [...(next.log || []), ...reports], factsSeen: count, updatedAt: iso(Math.max(Date.parse(next.updatedAt) || 0, Date.parse(at))) };
    touched.push(id);
    after = { ...after, items: after.items.map((one) => one.id === id ? next : one) };
    after = Management.related(after, item, fact, counts, now);
  }
  // A merge an older version left pending (open steps) is applied now; no fact is lost or replayed twice.
  for (const item of after.items.filter((one) => one.pendingMerge)) {
    const { pendingMerge, ...ready } = item;
    const done = applyFact(ready, pendingMerge, now, after.items);
    changes.push(...done.changes);
    touched.push(item.id);
    const next = { ...done.item, log: [...(done.item.log || []), ...require("./management").reports(done.notes, pendingMerge.by, iso(now))] };
    after = { ...after, items: after.items.map((one) => one.id === item.id ? next : one) };
  }
  after = Management.wake(after, counts, now, touched);
  return { list: groupChanges(after, now, touched), changes, touched: [...new Set(touched)] };
}

/** A plain main story (no PR of its own) at its sub-stories' stage; `touched` collects the ones moved */
function groupChanges(list, now, touched = []) {
  let changed = false;
  const items = list.items.map((item) => {
    if (item.level === "main" || item.link?.pr || ["inbox", "done", "hold"].includes(item.stage)) return item;
    const stage = groupStage(childrenOf(list.items, item.id));
    if (!stage || stage === item.stage || stage === "hold") return item;
    changed = true;
    touched.push(item.id);
    return moveTo(item, stage, { now, by: "trickster", why: "its sub-stories" });
  });
  return changed ? { ...list, items } : list;
}

module.exports = { AGENT_STAGE, factTarget, stageRule, applyFact, applyFacts, localIdOf, groupChanges };
