// A diff that fits the hotfix rule has its tests-written fact written the same way in every mode (#1314).
// Light mode records no forced fact (#313 part 3, owner 29-11): the check (check --light, which ship runs too) writes
// the facts an agent would have, via tool, when none exists: tests-written when the branch has its "Tests first:"
// commit, built when the check goes green with code after it. Other modes keep the gate as it was, except for a hotfix.
// Tests: test/story/story-facts-by-check.test.js.
const { testsWrittenOf } = require("../story/cards");
const { currentMode } = require("../lib/workflow-mode");
const { branchCommits, testsFirst, isCodeFile } = require("./feature-tests");
const { hotfixOf } = require("./hotfix");

const light = (root, config) => { try { return currentMode(root, config) === "Light"; } catch { return false; } };
const hasFact = (store, id, kind) => require("../story/facts").readFacts(store.factsFile).facts
  .some((one) => one.kind === kind && [String(id), `${store.clone()}-${id}`].includes(String(one.story)));
const withBase = (store, base) => ({ ...store, config: { ...store.config, branches: { ...store.config.branches, base } } });

/** Before the gates: the Tests first commit becomes the story's tests-written fact when no agent wrote one */
function recordTestsWritten(root, store, story, { branch, base }) {
  if (!require("./feature-tests").mayNeedTests(story, store.config) || testsWrittenOf(store, story.id, branch)) return;
  const hotfix = hotfixOf(root, withBase(store, base), story, "HEAD").fits;
  if (!hotfix && !light(root, store.config)) return;
  const { tests } = testsFirst(branchCommits(root, withBase(store, base), "HEAD"), store.config);
  if (!tests.length) return;
  const unready = !hotfix && require("../story/spec-ready").notReady(store, story, { route: story.route?.path }); // before the record: value 11 would pass the story from then on (#857)
  if (unready) console.log(`warning: ${unready}`);
  // failing: the check runs no test here, so no count is known; counted: false says so
  const done = store.record({ story: String(story.id), kind: "tests-written", by: "check", data: { branch, commit: tests[0].hash, failing: 0, counted: false } });
  if (done.error) throw new Error(done.error);
  console.log(`${hotfix ? "Hotfix" : "Light mode"}: recorded tests-written for #${story.id} (${tests[0].hash.slice(0, 9)})`);
}

/** After a green check: built, when the branch has code and no agent wrote one */
function recordBuilt(root, store, story, { branch, base }) {
  if (!light(root, store.config) || hasFact(store, story.id, "built")) return;
  const commits = branchCommits(root, withBase(store, base), "HEAD");
  if (!commits.some((one) => !one.merge && one.files.some((file) => isCodeFile(file, store.config)))) return;
  const done = store.record({ story: String(story.id), kind: "built", by: "check", data: { branch, commit: commits.at(-1).hash } });
  if (done.error) throw new Error(done.error);
  console.log(`Light mode: recorded built for #${story.id}`);
}

module.exports = { recordTestsWritten, recordBuilt };
