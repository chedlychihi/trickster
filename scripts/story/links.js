// Linked stories and waits. A sub-story has `parent: <main story id>`, one level only, planned stories uncapped (the caps
// count work in flight, mains.js); a plain main story (no PR of its own) takes its stage
// from its sub-stories. A story may wait for other stories or PRs (`after`): it is ready once they are all merged
// (readyAt, the top of Next). Pure rules on a list. Tests: test/story/phase3-stories.test.js.
const { WORKFLOW } = require("./stages");
const { iso } = require("./text");

const refusal = (status, error) => ({ ok: false, status, error });

/** The one link rule, shared by typed fields, fact replay and ship. A closed, unmerged PR releases its link.
 *  A story reopened over its merged PR (`reopenedPr`, story #1164 R7) may take a new branch, or a different PR that is observed OPEN;
 *  `asked`: the PR number was typed, so the same number counts as a change there. */
function samePr(item, proposed, view = {}, { asked = false, items = [] } = {}) {
  const link = item.link;
  if (!link) return null;
  const fields = typeof proposed === "object" && proposed !== null ? proposed : { pr: proposed };
  const reopened = item.reopenedPr && item.reopenedPr === link.pr;
  const changed = ["pr", "branch"].some((key) => link[key] != null && fields[key] !== undefined && (fields[key] ?? null) !== link[key]) || (reopened && asked && fields.pr === link.pr);
  if (!changed || (item.specsPr && item.specsPr === link.pr)) return null; // #1192: a specs-only PR releases its link
  if (reopened && (fields.pr === undefined ? true : fields.pr === link.pr ? !asked : view.prs?.[fields.pr]?.state === "OPEN" && !items.some((one) => one.id !== item.id && one.link?.pr === fields.pr))) return null;
  const observed = view.prs?.[link.pr];
  if (observed?.state === "CLOSED" && !observed.mergedAt && !item.resolution?.pr) return null;
  return `#${item.id} is linked to ${link.pr ? `PR #${link.pr}: one story, one PR` : `branch ${link.branch}: one story, one branch`}. Put the rest in a step of the same story, or a split with the owner's yes (--split)`;
}

/** True when the link is a branch with no PR and origin lacks it (onRemote: true, false, or null when unknown): it may move with a reason (#887) */
const movableLink = (item, { onRemote }) => Boolean(item.link?.branch) && !item.link.pr && onRemote(item.link.branch) === false;

/** #1142: a story agreed on a branch of its own spec only (a shared docs branch): its link.branch is not named by its own pattern, it has no PR and no tests-written or built fact on that branch */
function sharedBranch(item, store) {
  const branch = item.link?.branch;
  if (!branch || item.link.pr) return false;
  const { refOf } = require("./clone"), ref = refOf(item.id, store.clone());
  if ((store.config?.branches?.prefixes || ["feature", "fix", "chore", "docs"]).some((prefix) => branch.startsWith(`${prefix}/${ref}-`))) return false;
  return !require("./facts").readFacts(store.factsFile).facts.some((one) => ["tests-written", "built"].includes(one.kind) && [String(item.id), ref].includes(String(one.story)) && one.data?.branch === branch);
}

/** A merged fact of a PR that is not the reopened story's own current one (an older merge): it closes nothing and ticks nothing (story #1164) */
const staleMerge = (item, pr) => item.reopenedPr != null && (pr === item.reopenedPr || pr !== item.link?.pr);

/** #1172: the merged PR's branch a reopened story still sits on, as the view names it, else its merged fact; else null */
function leftBehind(item, view, facts) {
  const pr = item.reopenedPr;
  if (!pr || !item.link?.branch) return null;
  const merged = view.prs?.[pr]?.branch || facts.findLast((one) => one.kind === "merged" && one.data?.pr === pr && String(one.story).replace(/^[a-z]-/, "") === String(item.id))?.data.branch;
  return merged === item.link.branch ? { pr, branch: merged } : null;
}

/** A typed Done never waits on a picked feature's lines (#1093); closing by itself does (openLines, story-pipeline R3) */
const openMainLines = (list, item) => (item.level !== "main" || item.feature ? [] : openLines(list, item));

/** The lines no done part meets: a part meets a line it moves, or one it carries word for word */
function openLines(list, item) {
  return (item.doneWhen || []).filter((line, at) => !list.items.some((child) => child.parent === item.id && (child.moves === at + 1 || child.doneWhen?.includes(line)) && (child.stage === "done" || child.resolution?.kind === "done")));
}

/** The stories whose parent is `id`, by order then number */
const childrenOf = (items, id) => items.filter((item) => item.parent === id).sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.id - b.id);

/** A plain group's stage: null without sub-stories, Done when all are, On hold when all open ones are, else the earliest */
function groupStage(children) {
  if (!children?.length) return null;
  if (children.every((child) => child.stage === "done")) return "done";
  const open = children.filter((child) => child.stage !== "done" && child.stage !== "hold");
  if (!open.length) return "hold";
  return open.map((child) => child.stage).sort((a, b) => WORKFLOW.indexOf(a) - WORKFLOW.indexOf(b))[0];
}

/** The ids of the loop story `id` under `parent` makes (id, parent, …, id), or null */
function loopFrom(items, id, parent) {
  const path = [id];
  for (let at = parent; at !== undefined && !path.slice(1).includes(at); at = items.find((item) => item.id === at)?.parent) {
    path.push(at);
    if (at === id) return path;
  }
  return null;
}

/** { ok: true } or a refusal for story `id` getting `parent` */
function checkParent(items, id, parent) {
  const loop = loopFrom(items, id, parent);
  if (loop) return refusal(400, id === parent ? `#${id} can't be its own main story (a parent loop: #${id} -> #${id})` : `#${id} under #${parent} makes a parent loop: ${loop.map((one) => `#${one}`).join(" -> ")} (one level only)`);
  const target = items.find((item) => item.id === parent);
  if (!target) return refusal(404, `No story #${parent}`);
  if (items.some((item) => item.parent === id)) return refusal(400, `#${id} has sub-stories: a sub-story can't have its own (one level only)`);
  if (target.parent) return refusal(400, `#${parent} is a sub-story of #${target.parent}: a main story can't be a sub-story (one level only)`);
  return { ok: true };
}

/** A parent as given ("none", null, "" clear it): { parent } or a refusal */
function parentFrom(items, id, value) {
  if (value === null || value === undefined || value === "" || value === "none") return { parent: null };
  if (!/^#?\d+$/.test(String(value).trim())) return { status: 400, error: `A main story is its number, not "${value}"` };
  const named = Number(String(value).trim().replace("#", ""));
  const up = items.find((item) => item.id === named)?.parent; // one level: a part's parent (story-pipeline R2), unless that is this story: a loop
  const parent = up && up !== id ? up : named;
  const checked = checkParent(items, id, parent);
  return checked.ok ? { parent } : checked;
}

/** The stories after `id` left: its sub-stories moved to `into`, or unlinked */
function repoint(items, id, into = null) {
  const target = items.find((item) => item.id === into);
  return items.map((item) => {
    if (item.parent !== id) return item;
    const { parent, ...rest } = item;
    return target && !target.parent && target.id !== item.id ? { ...rest, parent: target.id } : rest;
  });
}

// ---------- waits

/** What `after` names ([{ id, name } | { pr }]; "none" clears), or a refusal */
function parseAfter(list, selfId, value, current = []) {
  const refs = (Array.isArray(value) ? value : [value]).map((ref) => String(ref ?? "").trim()).filter(Boolean);
  if (!refs.length) return { status: 400, error: "After what? A story's number, PR #n, or none" };
  if (refs.some((ref) => ref.toLowerCase() === "none")) return { after: [] };
  const after = [];
  for (const ref of refs) {
    const pr = /^pr\s*#?(\d+)$/i.exec(ref);
    const id = /^#?(\d+)$/.exec(ref);
    if (!pr && !id) return { status: 400, error: `Wait for a story's number or PR #n, not "${ref}"` };
    const entry = pr ? { pr: Number(pr[1]) } : { id: Number(id[1]) };
    if (entry.id !== undefined) {
      const dependency = list.items.find((item) => item.id === entry.id);
      if (!dependency) return { status: 404, error: `No story #${entry.id}` };
      if (entry.id === selfId) return { status: 400, error: "A story can't wait for itself" };
      entry.name = dependency.title;
    }
    const kept = current.find((old) => old.id === entry.id && old.pr === entry.pr);
    if (!after.some((old) => old.id === entry.id && old.pr === entry.pr)) after.push(kept ? { ...kept, ...entry } : entry);
  }
  return { after };
}

const storyOf = (list, entry) => (entry.id !== undefined ? list.items.find((item) => item.id === entry.id) : list.items.find((item) => item.link?.pr === entry.pr));
// A wait is over once its story is Done (a story deleted meanwhile counts as over), or its PR merged
const finished = (list, entry) => {
  const story = storyOf(list, entry);
  if (entry.id !== undefined) return !story || story.stage === "done";
  return Boolean(entry.mergedAt) || story?.stage === "done";
};

/** The open waits of a story as shown: "<title> (#n)" or "PR #n" */
const waitsFor = (list, item) => (item.after || []).filter((entry) => !finished(list, entry)).map((entry) => (entry.id !== undefined ? `${storyOf(list, entry)?.title || entry.name} (#${entry.id})` : `PR #${entry.pr}`));

/** The list with each story's waits settled: a finished one keeps its time (readyAt is derived from them, history.js), taken back when one opens again */
function settle(list, now) {
  const items = list.items.map((item) => {
    if (!item.after?.length) return item;
    const after = item.after.map((entry) => {
      const { doneAt, ...rest } = entry;
      return finished(list, entry) ? { ...rest, doneAt: doneAt || iso(now) } : rest;
    });
    return { ...item, after };
  });
  return { ...list, items };
}

/** The merged PRs a story waits for, noted on it ({ list, changed }) */
function markMerged(list, prs, now) {
  let changed = false;
  const items = list.items.map((item) => {
    let mine = false;
    const after = (item.after || []).map((entry) => {
      const pr = entry.pr !== undefined && !entry.mergedAt ? prs.find((one) => one.number === entry.pr) : null;
      if (!pr) return entry;
      mine = true;
      return { ...entry, mergedAt: pr.mergedAt || iso(now) };
    });
    changed ||= mine;
    return mine ? { ...item, after } : item;
  });
  return { list: changed ? { ...list, items } : list, changed };
}

module.exports = { leftBehind, sharedBranch, staleMerge, samePr, movableLink, openMainLines, openLines, loopFrom, childrenOf, groupStage, checkParent, parentFrom, repoint, parseAfter, waitsFor, settle, markMerged };
