// With 0 builders no agent records the fact (#313 part 3, owner 29-11): the check (check --light, which ship runs too) writes
// the built fact an agent would have, via tool, when none exists: the check is green with code on the branch.
// Tests: test/story/story-facts-by-check.test.js.
const { profileOf } = require("../lib/workflow-mode");
const { branchCommits, isCodeFile } = require("./feature-tests");

const mainBuilds = (root, config) => { try { return profileOf(root, config).builders === 0; } catch { return false; } };
const factsOf = (store, id) => require("../story/facts").readFacts(store.factsFile).facts
  .filter((one) => [String(id), `${store.clone()}-${id}`].includes(String(one.story)));
const hasFact = (store, id, kind) => factsOf(store, id).some((one) => one.kind === kind);
const withBase = (store, base) => ({ ...store, config: { ...store.config, branches: { ...store.config.branches, base } } });

/** After a green check: built, when the branch has code and no agent wrote one */
function recordBuilt(root, store, story, { branch, base, part: given }) {
  if (!mainBuilds(root, store.config)) return;
  const item = store.read().items.find((one) => one.id === story.id), part = given?.toUpperCase();
  const lacking = item && require("../story/steps-ship").partMissing(item, part);
  if (lacking) return console.log(`builders 0: built not recorded: ${lacking.replace("the built line needs part=", "run the check with --part ")}`);
  const Ship = require("../story/steps-ship"), open = item && Ship.openPartStep(item); // a reopened part is built anew (#1427)
  if (open ? Ship.builtOf(item, factsOf(store, story.id), open) : hasFact(store, story.id, "built")) return;
  const commits = branchCommits(root, withBase(store, base), "HEAD");
  if (!commits.some((one) => !one.merge && one.files.some((file) => isCodeFile(file, store.config)))) return;
  const done = store.record({ story: String(story.id), kind: "built", by: "check", data: { branch, commit: commits.at(-1).hash, ...(part ? { part } : {}) } });
  if (done.error) throw new Error(done.error);
  console.log(`builders 0: recorded built for #${story.id}`);
}

module.exports = { mainBuilds, recordBuilt };
