// Linked stories and waits. A story may wait for other stories or PRs (`after`): it is ready once they are all merged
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
  return `#${item.id} is linked to ${link.pr ? `PR #${link.pr}: one story, one PR` : `branch ${link.branch}: one story, one branch`}. Put the rest in a step of the same story`;
}

/** #1512: the story of a pull request: the one that records it; else the story on its branch that records no PR (`branch` null: a fork's PR, by record only). Unfinished stories on the branch come first: `taken`, they all record another PR. With none, a finished one that records no PR still holds its gates (#1180) */
function storyOfPr(items, { number, branch }) {
  const own = items.find((one) => one.link?.pr === number);
  if (own) return { story: own, taken: null };
  const on = branch ? items.filter((one) => one.link?.branch === branch) : [];
  const open = on.filter((one) => !one.resolution && one.stage !== "done");
  const story = (open.length ? open : on).find((one) => !one.link.pr || one.link.pr === one.specsPr) || null;
  return { story, taken: story ? null : open[0] || null };
}

const plain = (name) => String(name).replace(/^(?:refs\/)?heads\//i, "").toLowerCase();

/** Why `item` may not take `branch`, else null: it is protected (#1109; without a config: main) or another open story has it (#1225). Parts of one main story share it, and so do
 *  stories on a docs branch named for none of them (#1142, shared specs) */
function takenBranch(items, item, branch, config = {}) {
  if (!branch || branch === item.link?.branch) return null;
  const guarded = config.branches ? require("../lib/branches").branches(config).protected : ["main"];
  if (guarded.some((one) => one && plain(one) === plain(branch))) return `${branch} is a protected branch, never a story's own: leave it out, or name the story's own branch with --branch <feature|fix|chore|docs>/<name>`;
  if (branch.startsWith("docs/") && !/^docs\/([a-z]-)?\d+-/.test(branch)) return null;
  const main = (one) => one.parent || one.id;
  const owner = items.find((one) => one.id !== item.id && one.link?.branch === branch && !one.resolution && one.stage !== "done" && main(one) !== main(item));
  if (!owner) return null;
  const share = items.some((one) => one.id === item.id) ? `run: trickster story put ${item.id} into ${owner.id}`
    : `add it without --branch and then put it into #${owner.id}, or put the step on that story: trickster story step add ${owner.id} task "<text>"`;
  return `#${owner.id} "${owner.title}" already has branch ${branch}: check the story number; to share its work ${share}`;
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

/** A plain group's stage (the update reads old main stories with it): null without sub-stories, Done when all are, On hold when all open ones are, else the earliest */
function groupStage(children) {
  if (!children?.length) return null;
  if (children.every((child) => child.stage === "done")) return "done";
  const open = children.filter((child) => child.stage !== "done" && child.stage !== "hold");
  if (!open.length) return "hold";
  return open.map((child) => child.stage).sort((a, b) => WORKFLOW.indexOf(a) - WORKFLOW.indexOf(b))[0];
}

/** The stories after `id` left: its old sub-stories moved to `into`, or unlinked */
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

module.exports = { storyOfPr, takenBranch, leftBehind, sharedBranch, staleMerge, samePr, movableLink, groupStage, repoint, parseAfter, waitsFor, settle, markMerged };
