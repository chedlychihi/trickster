// Light mode records no forced fact (#313 part 3, owner 29-11): the check (check --light, which ship runs too) writes
// the facts an agent would have, via tool, when none exists: tests-written when the branch has its "Tests first:"
// commit, built when the check goes green with code after it. Other modes keep the gate as it was.
// Tests: test/story/story-facts-by-check.test.js.
const { testsWrittenOf } = require("../story/cards");
const { currentMode } = require("../lib/workflow-mode");
const { branchCommits, testsFirst, isCodeFile } = require("./feature-tests");

const light = (root, config) => { try { return currentMode(root, config) === "Light"; } catch { return false; } };
const factsOf = (store, id) => require("../story/facts").readFacts(store.factsFile).facts
  .filter((one) => [String(id), `${store.clone()}-${id}`].includes(String(one.story)));
const hasFact = (store, id, kind) => factsOf(store, id).some((one) => one.kind === kind);
const withBase = (store, base) => ({ ...store, config: { ...store.config, branches: { ...store.config.branches, base } } });

/** Before the gates: the Tests first commit becomes the story's tests-written fact when no agent wrote one */
function recordTestsWritten(root, store, story, { branch, base }) {
  if (!light(root, store.config) || !require("./feature-tests").mayNeedTests(story, store.config) || testsWrittenOf(store, story.id, branch)) return;
  const { tests } = testsFirst(branchCommits(root, withBase(store, base), "HEAD"), store.config);
  if (!tests.length) return;
  const unready = require("../story/spec-ready").notReady(store, story, { route: story.route?.path }); // before the record: value 11 would pass the story from then on (#857)
  if (unready) console.log(`warning: ${unready}`);
  // failing: the check runs no test here, so no count is known; counted: false says so
  const done = store.record({ story: String(story.id), kind: "tests-written", by: "check", data: { branch, commit: tests[0].hash, failing: 0, counted: false } });
  if (done.error) throw new Error(done.error);
  console.log(`Light mode: recorded tests-written for #${story.id} (${tests[0].hash.slice(0, 9)})`);
}

/** After a green check: built, when the branch has code and no agent wrote one */
function recordBuilt(root, store, story, { branch, base, part: given }) {
  if (!light(root, store.config)) return;
  const item = store.read().items.find((one) => one.id === story.id), part = given?.toUpperCase();
  const lacking = item && require("../story/steps-ship").partMissing(item, part);
  if (lacking) return console.log(`Light mode: built not recorded: ${lacking.replace("the built line needs part=", "run the check with --part ")}`);
  const Ship = require("../story/steps-ship"), open = item && Ship.openPartStep(item); // a reopened part is built anew (#1427)
  if (open ? Ship.builtOf(item, factsOf(store, story.id), open) : hasFact(store, story.id, "built")) return;
  const commits = branchCommits(root, withBase(store, base), "HEAD");
  if (!commits.some((one) => !one.merge && one.files.some((file) => isCodeFile(file, store.config)))) return;
  const done = store.record({ story: String(story.id), kind: "built", by: "check", data: { branch, commit: commits.at(-1).hash, ...(part ? { part } : {}) } });
  if (done.error) throw new Error(done.error);
  console.log(`Light mode: recorded built for #${story.id}`);
}

module.exports = { recordTestsWritten, recordBuilt };
