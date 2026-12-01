// Import shaping: turns an exported story into the story list format, with its problems.
const fs = require("node:fs");
const path = require("node:path");
const { problemOf, lineOf, STORYLESS, extensionFacts } = require("../story/facts");
const { parseRef, isClone } = require("../story/clone");
const { STAGE_IDS, KINDS, WORKFLOW, extensionKinds, stagesOf } = require("../story/stages");
const { problemsOf } = require("../story/handoffs");

const COLLECTIONS = ["stories", "facts", "steps", "handoffs", "shipQueue", "worktrees", "prs"];
const STORY_KEYS = ["id", "title", "kind", "stage", "details", "by", "addedAt", "updatedAt", "link", "parent", "after", "spec", "tasks", "parts", "ext"];
// A story's ext (the project's own JSON) in bytes: refused past it, never clipped. Its added fact carries it too (for
// doctor --restore), and a fact line stays under 4000 bytes, so ext is half of that
const MAX_EXT = 2048;
const object = (value) => value && typeof value === "object" && !Array.isArray(value);
const positive = (value) => Number.isSafeInteger(value) && value > 0;
const text = (value) => typeof value === "string" && value.trim().length > 0;
const time = (value) => text(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;
const demand = (valid, why) => { if (!valid) throw new Error(why); };
function unique(values, label) {
  demand(new Set(values).size === values.length, `${label}: duplicate id`);
}

function bounded(value, label = "read", max = 4000) {
  if (typeof value === "string") demand(value.length <= max, `${label}: at most ${max} characters`);
  else if (Array.isArray(value)) value.forEach((one, index) => bounded(one, `${label}.${index}`, max));
  else if (object(value)) for (const [key, one] of Object.entries(value)) {
    const limit = /^stories\.\d+$/.test(label) && key === "title" ? 300
      : /^steps\.\d+$/.test(label) && key === "text" ? 2000 : 4000;
    bounded(one, label === "read" ? key : `${label}.${key}`, limit);
  }
}

/** Each story's ext: an object, JSON (no BigInt, no cycle), MAX_EXT bytes at most; checked before anything walks it */
function checkExt(stories) {
  for (const story of Array.isArray(stories) ? stories : []) {
    if (!object(story) || story.ext === undefined) continue;
    demand(object(story.ext), `story ${story.id}: ext must be an object`);
    let json;
    try { json = JSON.stringify(story.ext); } catch { json = null; }
    demand(typeof json === "string", `story ${story.id}: ext must be JSON`);
    demand(Buffer.byteLength(json) <= MAX_EXT, `story ${story.id}: ext is ${MAX_EXT} bytes of JSON at most`);
  }
}

/** The facts with each story's ext put in its added fact's data */
const withExt = (facts, stories) => facts.map((fact) => {
  const story = object(fact) && fact.kind === "added" && object(fact.data) && stories.find((one) => object(one) && one.ext !== undefined && one.id === parseRef(fact.story)?.id);
  return story ? { ...fact, data: { ...fact.data, ext: story.ext } } : fact;
});

const directory = (file) => {
  try { return fs.statSync(file).isDirectory(); } catch { return false; }
};

function validate(data, config) {
  demand(object(data), "read(projectRoot) must return an object");
  checkExt(data.stories);
  bounded(data);
  demand(isClone(data.cloneId), "cloneId: one lowercase letter is required");
  for (const key of COLLECTIONS) demand(Array.isArray(data[key]), `${key}: an array is required`);
  demand(data.maxId === undefined || (Number.isSafeInteger(data.maxId) && data.maxId >= 0), "maxId: a non-negative integer is required");
  const ids = new Set(data.stories.map((story) => story?.id));
  unique(data.stories.map((story) => story?.id), "stories");
  const storyOf = (value, label) => {
    demand(positive(value) && ids.has(value), `${label}: story ${value} is not in stories`);
  };
  // A project's own kinds and stages count as core ones; an extension stage is stored as the core stage it waits in
  const kinds = [...KINDS, ...extensionKinds(config).map((one) => one.name)];
  const waits = new Map(stagesOf(config.extensions).stages.filter((one) => one.extension).map((one) => [one.label, WORKFLOW[WORKFLOW.indexOf(one.after) + 1]]).filter(([, stage]) => stage));
  for (const story of data.stories) {
    demand(object(story) && positive(story.id) && text(story.title), "stories: positive numeric id and title are required");
    demand(kinds.includes(story.kind) && (STAGE_IDS.includes(story.stage) || waits.has(story.stage)), `story ${story.id}: unknown kind or stage`);
    demand(story.steps === undefined, `story ${story.id}: steps belong in the steps array`);
  }
  const factKinds = extensionFacts(config);
  const facts = withExt(data.facts, data.stories);
  const added = new Map();
  const life = new Map();
  for (const fact of facts) {
    demand(object(fact) && time(fact.ts) && text(fact.by) && object(fact.data), "facts: ts, by and data are required");
    const problem = problemOf(fact, factKinds);
    demand(!problem, `facts: ${problem}`);
    if (!STORYLESS.includes(fact.kind)) {
      const ref = parseRef(fact.story);
      demand(typeof fact.story === "string" && ref && (!ref.clone || ref.clone === data.cloneId), "facts: story must name this clone's story");
      demand(positive(ref.id), "facts: story id must be a positive safe integer");
      if (fact.kind === "added") added.set(ref.id, (added.get(ref.id) || 0) + 1);
      if (["added", "removed", "merged-into"].includes(fact.kind)) life.set(ref.id, fact.kind);
    } else demand(fact.story === null, "storyless facts: story must be null");
    demand(Buffer.byteLength(JSON.stringify(fact)) < 4000 && JSON.stringify(JSON.parse(lineOf(fact))) === JSON.stringify(fact), fact.data.ext ? `story ${fact.story}: its added fact with ext must fit a fact line (under 4000 bytes)` : "facts: line must fit without clipping");
  }
  for (const id of ids) demand(added.get(id) === 1, `story ${id}: exactly one added fact is required`);
  for (const fact of data.facts.filter((one) => !STORYLESS.includes(one.kind))) {
    const id = parseRef(fact.story).id;
    demand(added.get(id) === 1 && (ids.has(id) || ["removed", "merged-into"].includes(life.get(id))), `facts: story ${id} needs its added fact and a snapshot or removal`);
  }
  for (const step of data.steps) {
    demand(object(step), "steps: an object is required");
    storyOf(step.story, "steps");
    demand(positive(step.id) && text(step.text) && typeof step.done === "boolean" && time(step.at) && STAGE_IDS.includes(step.stage), "steps: id, text, done, at and stage are required");
  }
  unique(data.steps.map((step) => `${step.story}:${step.id}`), "steps");
  for (const handoff of data.handoffs) {
    demand(object(handoff), "handoffs: an object is required");
    storyOf(handoff.id, "handoffs");
    const problems = problemsOf(handoff.id, handoff);
    demand(!problems.length && time(handoff.at), `handoff ${handoff.id}: ${problems.join("; ") || "at is required"}`);
  }
  unique(data.handoffs.map((handoff) => handoff.id), "handoffs");
  for (const entry of data.shipQueue) {
    demand(object(entry), "shipQueue: an object is required");
    demand((text(entry.id) || positive(entry.id)) && positive(entry.pid) && text(entry.branch) && time(entry.at), "shipQueue: id, pid, branch and at are required");
  }
  unique(data.shipQueue.map((entry) => entry.id), "shipQueue");
  for (const tree of data.worktrees) {
    demand(object(tree), "worktrees: an object is required");
    storyOf(tree.story, "worktrees");
    demand(text(tree.path) && path.isAbsolute(tree.path) && directory(tree.path) && text(tree.branch), "worktrees: existing absolute path and branch are required");
    if (tree.agent) demand(object(tree.agent) && positive(tree.agent.pid) && text(tree.agent.role) && time(tree.agent.since), "worktree agent: pid, role and since are required");
  }
  unique(data.worktrees.map((tree) => tree.story), "worktrees");
  for (const pr of data.prs) {
    demand(object(pr), "prs: an object is required");
    storyOf(pr.story, "prs");
    demand(positive(pr.number) && text(pr.branch) && text(pr.url) && /^[a-f0-9]{40}$/i.test(pr.head), "prs: number, branch, url and head SHA are required");
    demand(pr.statusContext === config.prGate.status, `PR ${pr.number}: statusContext must match prGate.status (${config.prGate.status}); keep the earlier context in the config`);
  }
  unique(data.prs.map((pr) => pr.story), "prs stories");
  unique(data.prs.map((pr) => pr.number), "prs");
  const kept = (story) => Object.fromEntries(Object.entries(story).filter(([key]) => STORY_KEYS.includes(key)));
  return { ...data, facts, stories: data.stories.map((story) => ({ ...kept(story), stage: waits.get(story.stage) || story.stage, ...moveLog(story.stageLog) })) };
}

/** An adapter's old moves kept as the story's move log (#376): every entry a known stage and time, else none kept */
function moveLog(log) {
  const valid = (one) => object(one) && STAGE_IDS.includes(one.stage) && (one.from === undefined || STAGE_IDS.includes(one.from)) && Number.isFinite(Date.parse(one.at));
  if (!Array.isArray(log) || !log.length || !log.every(valid)) return {};
  return { stageLog: log.map((one) => Object.fromEntries(["stage", "from", "at", "by", "why"].filter((key) => one[key] !== undefined).map((key) => [key, key === "by" || key === "why" ? String(one[key]).slice(0, 200) : one[key]]))) };
}

const countsOf = (data) => ({ stories: data.stories.length, facts: data.facts.length, steps: data.steps.length, handoffs: data.handoffs.length, shipQueue: data.shipQueue.length });
const countLine = (counts) => `${counts.stories} stories, ${counts.facts} facts, ${counts.steps} steps, ${counts.handoffs} hand-offs, ${counts.shipQueue} ship-queue entries`;

module.exports = { validate, countsOf, countLine };
