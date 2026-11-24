// The facts applied to the stories (spec Flow 4: the stages follow what happened, never a hand edit): each story's
// unseen facts (past its factsSeen count, in append order) decide its stage, agent and PR, the last one wins. Manual
// stages (Inbox, Spec, Your look, On hold, Done) stay unless a merged or closed fact beats Your look or Spec; a forced
// fact (a typed --force with its reason) always wins. A merge that is not a story's last part notes the PR and keeps
// the stage; a plain main story follows its sub-stories. Pure: store.js reads the facts and saves the list.
// Tests: test/phase3-stories.test.js, test/journeys/two-clones.test.js.
const { parseRef } = require("./clone");
const { stageLabel, lookup } = require("./stages");
const { moveTo } = require("./stories");
const { stillOpen, notePartial, setTask } = require("./extras");
const { childrenOf, groupStage } = require("./links");
const { iso } = require("./text");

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
    case "codex-red": return { agent: null, stage: "checks", step: `Codex red: ${data.reason || "see report"}` };
    case "agent-started": case "agent-resumed": {
      // A test-writer never moves a story back from Tests or later; a builder does (its fix round)
      const role = lookup(AGENT_STAGE, data.role);
      const stage = role === "tests" && ORDER.indexOf(item.stage) >= ORDER.indexOf("tests") ? undefined : role;
      return { agent: data.role || null, stage, branch: data.branch };
    }
    case "agent-stopped": return { agent: !data.role || data.role === item.agent ? null : item.agent };
    case "tests-written": return { stage: ["todo", "spec"].includes(item.stage) ? "tests" : undefined, branch: data.branch };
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

/** One fact applied → { item, changes: [{ story, field, old, new, why }], notes } */
function applyFact(item, fact, now) {
  const target = factTarget(item, fact);
  const why = `${fact.kind} ${fact.ts || ""}`.trim();
  const changes = [];
  const notes = [];
  let next = item;
  // Tick only open delivery tasks, before the Done gate sees them; keep hand ticks and their attribution intact.
  const taskPrefix = { shipped: /^ship/i, merged: /^merge/i }[fact.kind];
  for (const task of item.tasks || []) {
    if (taskPrefix && !task.done && taskPrefix.test(task.text)) next = setTask(next, task.id, true, fact.by, now).item;
  }
  const rule = stageRule(item, fact);
  const decided = { ...(item.factsDecided || {}) };
  if (fact.kind === "merged" && target.stage && rule.moves) {
    const open = stillOpen(next, { number: target.pr });
    if (open) {
      notes.push(`PR #${target.pr} merged, ${open}`);
      return { item: notePartial(next, { number: target.pr, title: fact.data?.title, branch: fact.data?.branch }, now), changes, notes };
    }
  }
  if (target.stage && target.stage !== item.stage && rule.moves) {
    changes.push({ story: item.id, field: "stage", old: item.stage, new: target.stage, why });
    next = moveTo(next, target.stage, { now, by: fact.by, why: fact.kind });
    if (target.stage === "done" && fact.kind === "merged") next.closedBy = { by: "merge", pr: target.pr };
    notes.push(rule.note || `${fact.kind} → ${stageLabel(target.stage)}`);
    decided.stage = { value: next.stage, fact: why };
  }
  if (target.merge && next.stage === "done") next = { ...next, merge: target.merge };
  if (target.needs !== undefined && next.stage === target.stage && (target.needs ?? null) !== (next.needs ?? null)) next = { ...next, needs: target.needs };
  const agent = next.stage === "done" ? null : target.agent;
  if (agent !== undefined && (agent ?? null) !== (next.agent ?? null)) {
    changes.push({ story: item.id, field: "agent", old: next.agent ?? null, new: agent ?? null, why });
    next = { ...next, agent: agent ?? null, agentAt: agent ? iso(now) : null };
  }
  if (agent !== undefined) decided.agent = { value: next.agent ?? null, fact: why };
  if (target.pr !== undefined && target.pr !== null && target.pr !== next.link?.pr) {
    changes.push({ story: item.id, field: "pr", old: next.link?.pr ?? null, new: target.pr, why });
    next = { ...next, link: { pr: target.pr, branch: next.link?.branch ?? null, ...(target.part ? { part: true } : {}) }, linkedAt: iso(now) };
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
  const byStory = new Map();
  for (const fact of facts) {
    const id = localIdOf(fact, clone);
    if (id !== null) byStory.set(id, [...(byStory.get(id) || []), fact]);
  }
  const changes = [];
  const touched = [];
  const items = list.items.map((item) => {
    const mine = byStory.get(item.id) || [];
    const seen = Number.isInteger(item.factsSeen) ? item.factsSeen : 0;
    if (mine.length <= seen) return item;
    let next = item;
    const notes = [];
    for (const fact of mine.slice(seen)) {
      const done = applyFact(next, fact, now);
      next = done.item;
      changes.push(...done.changes);
      notes.push(...done.notes);
    }
    touched.push(item.id);
    const step = notes.filter((note) => !/^(added|agent-stopped) →/.test(note));
    const stepped = step.length ? { ...next, steps: [...next.steps, { id: next.nextStep, text: `auto: ${step.join("; ")}`, done: true, at: iso(now), stage: next.stage }], nextStep: next.nextStep + 1 } : next;
    return { ...stepped, factsSeen: mine.length, updatedAt: iso(now) };
  });
  const after = touched.length ? { ...list, items } : list;
  return { list: groupChanges(after, now, touched), changes, touched };
}

/** A plain main story (no PR of its own) at its sub-stories' stage; `touched` collects the ones moved */
function groupChanges(list, now, touched = []) {
  let changed = false;
  const items = list.items.map((item) => {
    if (item.link?.pr || ["inbox", "done", "hold"].includes(item.stage)) return item;
    const stage = groupStage(childrenOf(list.items, item.id));
    if (!stage || stage === item.stage || stage === "hold") return item;
    changed = true;
    touched.push(item.id);
    return moveTo(item, stage, { now, by: "trickster", why: "its sub-stories" });
  });
  return changed ? { ...list, items } : list;
}

module.exports = { factTarget, stageRule, applyFact, applyFacts, localIdOf, groupChanges };
