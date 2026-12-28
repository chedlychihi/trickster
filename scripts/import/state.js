// Import state: the story store read and the list prepared for a publish.
const fs = require("node:fs");
const path = require("node:path");
const { openStore } = require("../story/store");
const { flagsOf } = require("../story/stages");
const { normalize, emptyList } = require("../story/stories");
const { appendFact } = require("../story/facts");
const { parseRef } = require("../story/clone");
const { writeHandoff } = require("../story/handoffs");
const { writeJson, writeText } = require("../lib/artifacts");
const { migrateList } = require("../story/migrate-steps");
const { migrateTypes } = require("../story/migrate-types");
const Three = require("../story/three-things-migration");
const OneList = require("../story/one-list");

function writeState(root, config, stage, data, marker) {
  fs.mkdirSync(stage, { recursive: true });
  const store = openStore(root, { importing: true, config: { ...config, state: { ...config.state, dir: path.relative(root, stage) } } });
  const clone = store.setClone(data.cloneId);
  if (clone.error) throw new Error(clone.error);
  writeText(store.factsFile, "");
  for (const fact of data.facts) appendFact(store.factsFile, fact, Date.parse(fact.ts));
  const items = data.stories.map((story) => {
    const facts = data.facts.filter((fact) => parseRef(fact.story)?.id === story.id);
    const at = facts.find((fact) => fact.kind === "added").ts;
    const steps = data.steps.filter((step) => step.story === story.id).map(({ story: id, ...step }) => step);
    const pr = data.prs.find((one) => one.story === story.id);
    const link = pr ? { ...story.link, pr: pr.number, branch: pr.branch, url: pr.url, head: pr.head, statusContext: pr.statusContext } : story.link;
    const { stage, ...kept } = story; // an adapter names a stage: its flags and resolution are what the state keeps (the rest is derived)
    return { by: "claude", addedAt: at, updatedAt: at, ...flagsOf(stage, { at, pr: link?.pr }), ...kept, steps, link, factsSeen: facts.length };
  });
  // Imported history already contains the single added fact; importing is a restore, not a new story.
  // The old state is FORMAT 1: its steps are sorted by the migration (every step that is not a to-do to its log)
  // maxId: ids the adapter left out (done stories kept in the source) still floor the next new id
  // then typed (#313: list version 3), its new stories' facts appended like the update's
  const sorted = migrateList({ ...emptyList(), version: 1, items, ...(data.maxId === undefined ? {} : { next: data.maxId + 1 }) }).list;
  const { list, facts: typedFacts } = migrateTypes(sorted, { clone: store.clone() });
  for (const fact of typedFacts) appendFact(store.factsFile, fact, Date.parse(fact.ts));
  // #1192: then ideas, stories and tracks, like the update's format 23 step
  const made = Three.convert(OneList.convert(list));
  const saved = store.change(() => ({ status: 200, list: normalize(made, { kinds: store.kinds }), restoring: true }));
  if (saved.error) throw new Error(saved.error);
  for (const handoff of data.handoffs) {
    const result = writeHandoff(stage, handoff.id, handoff, { now: Date.parse(handoff.at) });
    if (result.problems) throw new Error(result.problems.join("; "));
  }
  writeJson(path.join(stage, "worktrees.json"), data.worktrees);
  writeJson(path.join(stage, "prs.json"), data.prs);
  writeJson(path.join(stage, "agents-active.json"), data.worktrees.filter((tree) => tree.agent).map((tree) => ({
    ...tree.agent, job: `#${tree.story} ${items.find((story) => story.id === tree.story).title}`, worktree: tree.path, branch: tree.branch,
  })));
  // queued: false until publish writes the queue (#30); a rerun refills an empty queue only then
  writeJson(path.join(stage, "import.json"), { ...marker, queued: false });
}

module.exports = { writeState };
