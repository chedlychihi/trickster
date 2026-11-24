// A story's stage, kind, state group and work tag (spec Flow 4, the daily loop): the stages in workflow order, the
// kinds that skip a stage, the groups the list shows (Needs you, Agents working, Next ranked, Waiting merge, On hold;
// Done apart) and the work tag the tracker agent sets (spec Flow 3: counted per tag for the skill-gap rule).
// Tests: test/phase3-stories.test.js.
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
const WORKFLOW = STAGE_IDS.filter((id) => id !== "hold");
const OPEN = STAGE_IDS.filter((id) => id !== "done");
const stageLabel = (id) => STAGES.find((stage) => stage.id === id)?.label || id;

// A story's kind, guessed from its words unless given; a fix has no Spec, docs and chore no Spec and no Tests
const KINDS = ["feature", "fix", "docs", "chore", "other"];
const GUESS = [["docs", /\bdocs?\b|\bguides?\b|readme|\.md\b/i], ["fix", /\bfix(es|ed)?\b|\bbugs?\b|\bflaky\b|\bbroken\b/i],
  ["feature", /\bfeatures?\b|\bspecs?\b/i], ["chore", /^(remove|delete|clean|bump|rename)\b|\bclean ?up\b|\bworktrees?\b/i]];
const SKIPS = { fix: ["spec"], docs: ["spec", "tests"], chore: ["spec", "tests"] };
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
  return WORKFLOW.find((id, index) => index > at && !(SKIPS[likeOf(kind, extra)] || []).includes(id)) || "done";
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
  if (item.stage === "inbox" || item.stage === "done") return item.stage;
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

module.exports = { STAGES, STAGE_IDS, WORKFLOW, OPEN, STATES, KINDS, stageLabel, kindLabel, extensionKinds, likeOf, kindOf, nextStage, groupOf, sortedGroup, statesOf, isTag, tagCounts };
