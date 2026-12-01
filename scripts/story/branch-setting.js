// Story-branch rule snapshots. Card saves and typed edits refresh them until the first merged fact.
const { storyBranchOf } = require("./extras");
const { readCard } = require("./cards");
const { readFacts } = require("./facts");
const { parseRef, branchName } = require("./clone");

function firstMerge(store, item) {
  return readFacts(store.factsFile).facts.find((fact) => {
    const ref = parseRef(fact.story);
    return ref?.id === item.id && (!ref.clone || ref.clone === store.clone()) && fact.kind === "merged";
  });
}

function ruleOf(store, item, text = readCard(store.dir, item.id)?.text) {
  if (firstMerge(store, item) && item.storyBranchRule) return item.storyBranchRule;
  return storyBranchOf(item, text ? [text] : [], store.config);
}

const nameOf = (store, item) => item.link?.storyBranch || branchName(item, store.clone(), ["story"]);
function showLine(store, item) {
  const rule = ruleOf(store, item);
  return rule.on ? `story branch: ${nameOf(store, item)} (on by rule: ${rule.why})` : rule.why === "owner" ? "story branch: off (owner)" : null;
}

module.exports = { firstMerge, ruleOf, nameOf, showLine };
