// A story's stage, kind, state group and work tag (spec Flow 4, the daily loop): the stages in workflow order, the
// kinds that skip a stage, the groups the list shows (Needs you, Agents working, Next ranked, Waiting merge, On hold;
// Done apart) and the work tag the tracker agent sets (spec Flow 3: counted per tag for the skill-gap rule).
// A stage is derived, never stored (stageOf: flags, a resolution, the PR, the branch; workflow-simplify-part2.md Fix 7): todo, doing,
// merge, done, plus the flags inbox and hold. spec, tests, building, checks and look are display words of doing and merge, read
// from the story's latest fact (history.js displayOf). Tests: test/story/phase3-stories.test.js, test/story/derived-stage.test.js.
const STAGES = [
  { id: "inbox", label: "Inbox" },
  { id: "todo", label: "To do" },
  { id: "spec", label: "Spec" },
  { id: "tests", label: "Tests" },
  { id: "building", label: "Building" },
  { id: "checks", label: "Checks" },
  { id: "look", label: "Your look" },
  { id: "merge", label: "Waiting merge" },
  { id: "done", label: "Done" },
  { id: "hold", label: "On hold" },
];
const STAGE_IDS = STAGES.map((stage) => stage.id);
// The stages a story is in flight in: doing (and its display words) and merge; the caps count them (mains.js)
const IN_FLIGHT = ["doing", "tests", "building", "checks", "look", "merge"];
const WORKFLOW = STAGE_IDS.filter((id) => id !== "hold");
const OPEN = STAGE_IDS.filter((id) => id !== "done");
const stageLabel = (id) => STAGES.find((stage) => stage.id === id)?.label || String(id).replace(/^./, (c) => c.toUpperCase());
// A table looked up by a kind, fact or role name: never an Object.prototype key ("constructor" finds nothing)
const lookup = (table, key) => (Object.hasOwn(table, key) ? table[key] : undefined);

// Stage extensions (spec "Stage extensions"): each put right after its core stage (`after`, a stage's id or label),
// never in place of one, never after Done or On hold (no workflow stage follows them): refused and named otherwise
const ALIASES = { merged: "merge" }; // the spec's example says `after: "merged"`: the story merged, so after Waiting merge
const slug = (name) => String(name).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "page";
const named = (text) => String(text ?? "").trim().toLowerCase();
const coreStage = (text) => STAGES.find((stage) => stage.id === (lookup(ALIASES, named(text)) || named(text)) || named(stage.label) === named(text));
const LAST = ["done", "hold"];

/** The stages in order: the core ones with each stage extension right after its core stage → { stages, problems } */
function stagesOf(extensions = []) {
  const problems = [];
  const after = new Map();
  for (const one of extensions.filter((item) => item.kind === "stage")) {
    const base = coreStage(one.after);
    if (coreStage(one.name)) problems.push(`stage ${one.name} refused: it names a core stage (an extension adds a stage after one, never replaces or removes it)`);
    else if (!base) problems.push(`stage ${one.name} refused: after ${one.after}, which is no core stage (${STAGE_IDS.join(", ")})`);
    else if (LAST.includes(base.id)) problems.push(`stage ${one.name} refused: after ${base.label}, which no stage follows`);
    else after.set(base.id, [...(after.get(base.id) || []), { id: `ext-${slug(one.name)}`, label: one.name, after: base.id, endsWith: one.endsWith, extension: true }]);
  }
  return { stages: STAGES.flatMap((stage) => [stage, ...(after.get(stage.id) || [])]), problems };
}

// A story's kind, guessed from its words unless given; a fix has no Spec, docs and chore no Spec and no Tests
const KINDS = ["feature", "fix", "docs", "chore", "other"];
const GUESS = [["docs", /\bdocs?\b|\bguides?\b|readme|\.md\b/i], ["fix", /\bfix(es|ed)?\b|\bbugs?\b|\bflaky\b|\bbroken\b/i],
  ["feature", /\bfeatures?\b|\bspecs?\b/i], ["chore", /^(remove|delete|clean|bump|rename)\b|\bclean ?up\b|\bworktrees?\b/i]];
const SKIPS = { fix: ["spec"], docs: ["spec", "tests"], chore: ["spec", "tests"] };
/** Whether stories of this kind (or the kind it behaves as) go through the Spec stage */
const hasSpecStage = (kind, extra = []) => !(lookup(SKIPS, likeOf(kind, extra)) || []).includes("spec");
const kindLabel = (id) => id[0].toUpperCase() + id.slice(1);
// A project's own story kinds: the config's `kind` extensions { name, like }; each behaves as its `like` (a core kind
// or a branch prefix) for the branch prefix, the skipped stages and the tests-first gate
const extensionKinds = (config) => (config?.extensions || []).filter((one) => one.kind === "kind");
const likeOf = (kind, extra = []) => extra.find((one) => one.name === kind)?.like || kind;

/** A story's kind: a valid given one (core or one of `extra`), else the first kind its title's words match, else other */
function kindOf(item, extra = []) {
  if (KINDS.includes(item?.kind) || extra.some((one) => one.name === item?.kind)) return item.kind;
  const text = String(item?.title ?? "");
  return GUESS.find(([, words]) => words.test(text))?.[0] || "other";
}

/** The stage after this one for a story of that kind (On hold: To do; after Waiting merge: Done) */
function nextStage(stage, kind, extra = []) {
  if (stage === "hold") return "todo";
  const at = WORKFLOW.indexOf(stage);
  return WORKFLOW.find((id, index) => index > at && !(lookup(SKIPS, likeOf(kind, extra)) || []).includes(id)) || "done";
}

const STATES = [
  { id: "needs", label: "Needs you" },
  { id: "working", label: "Agents working" },
  { id: "next", label: "Next" },
  { id: "waiting", label: "Waiting merge" },
  { id: "hold", label: "On hold" },
];

/** A story's group: inbox | done | needs | hold | working | waiting | next (Needs you wins, then On hold, then an agent) */
function groupOf(item) {
  if (["inbox", "done"].includes(item.stage)) return item.stage;
  if (item.needs) return "needs";
  if (item.stage === "hold") return "hold";
  if (item.agent) return "working";
  return item.stage === "merge" ? "waiting" : "next";
}

const byOrder = (a, b) => (a.order ?? 0) - (b.order ?? 0) || a.id - b.id;
// Next: a story whose wait is over first (the one ready longest on top), then by its order
const byReady = (a, b) => (a.readyAt ? 0 : 1) - (b.readyAt ? 0 : 1) || (a.readyAt && b.readyAt ? Date.parse(a.readyAt) - Date.parse(b.readyAt) : 0) || byOrder(a, b);
const sortedGroup = (items, id) => items.filter((item) => groupOf(item) === id).sort(id === "next" ? byReady : byOrder);

/** The open stories by group in the list's order, [{ id, label, items }]; Next's items carry their rank 1…n */
const statesOf = (items) => STATES.map((state) => {
  const group = sortedGroup(items, state.id);
  return { ...state, items: state.id === "next" ? group.map((item, at) => ({ ...item, rank: at + 1 })) : group };
});

// The work tag: one lowercase word (digits and - allowed), what kind of work a story is (research, writing, ui-tests)
const isTag = (value) => typeof value === "string" && /^[a-z0-9][a-z0-9-]{0,29}$/.test(value);

/** How many stories carry each tag, the other clone's stories counted too (spec: "a foreign story counts too") */
function tagCounts(list) {
  const counts = {};
  for (const item of [...(list.items || []), ...(list.foreign || [])]) if (isTag(item.tag)) counts[item.tag] = (counts[item.tag] || 0) + 1;
  return counts;
}

/**
 * A story's stage, derived: flags (inbox, hold), done (a resolution, a local merged fact, or the PR merged), merge (PR open),
 * doing (its branch ahead of the base, no PR), else todo. view: { prs: { n: { state } }, branches: { b: { ahead } } }
 */
function stageOf(item, view = {}, { merged = false } = {}) {
  if (item.inbox) return "inbox";
  if (item.hold) return "hold";
  const state = item.link?.pr ? view.prs?.[item.link.pr]?.state : undefined;
  const reopened = item.reopenedPr && item.reopenedPr === item.link?.pr; // a reopened story (story reopen, #993) is open although its old PR stays merged
  if (item.resolution || ((merged || state === "MERGED") && !reopened)) return "done";
  if (require("./draft-prs").forStory(item, view)) return "building";
  if (state === "OPEN") return "merge";
  if (item.link?.branch && view.branches?.[item.link.branch]?.ahead > 0) return "doing";
  return view.stages?.[item.id] || item.legacyStage || "todo"; // the first view's rows (no gh at the migration): a story's old stage until the first tick
}

/** An old stored stage as the fields that replace it (inbox and hold flags, a done resolution; any other stage: none) */
function flagsOf(stage, { at, by = "trickster", pr } = {}) {
  if (stage === "inbox") return { inbox: true };
  if (stage === "hold") return { hold: { reason: "on hold" } };
  if (stage === "done") return { doneAt: at, resolution: { kind: "done", ...(pr ? { pr } : {}), by, at } };
  return {};
}

/** What a story's stored stage (a list the format-8 migration has not seen) reads as: flags, a resolution, or a legacy word */
function storedStage(stored, item) {
  if (typeof stored !== "string" || item.inbox || item.hold || item.resolution) return {};
  const legacy = ["spec", "tests", "building", "checks", "look", "merge"].includes(stored) ? { legacyStage: stored } : {};
  return { ...flagsOf(stored, { at: item.doneAt || item.updatedAt, by: item.closedBy?.by, pr: item.link?.pr }), ...legacy };
}

module.exports = { storedStage, flagsOf, stageOf, IN_FLIGHT, STAGES, STAGE_IDS, WORKFLOW, OPEN, STATES, KINDS, lookup, slug, coreStage, stagesOf, stageLabel, kindLabel, extensionKinds, likeOf, hasSpecStage, kindOf, nextStage, groupOf, sortedGroup, statesOf, isTag, tagCounts };
