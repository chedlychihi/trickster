// #1283 part B (docs/specs/codex-collect-fixes.md, value 1): which red test files a collect lets through, because a
// later part of the story will build them. Fails closed: anything unreadable excuses nothing.
// Tests: test/codex/codex-collect-parts.test.js.
const Cards = require("../story/cards");
const { testFiles, testLane } = require("../lanes/test-files");
const { runLane } = require("../lanes/runner");
const { completeRed } = require("../lanes/replay-red");
const { failures, key } = require("../checks/early-tests");
const { git, snapshot } = require("./tree");

/** The card's test files as `run` saves them: `test` the Test column's, `named` every path of the Test and File columns */
function cardTests(text) {
  const steps = Cards.parseCard(text).steps || [];
  const cells = (read) => [...new Set(steps.flatMap((step) => read(step.test)))];
  return { test: cells(Cards.testPaths), named: [...new Set([...Cards.filesOf(text), ...cells(Cards.pathsIn)])] };
}

// full names: the end of a long one says whether the file could not load
const failed = (result) => failures(result, String);
const slashed = (text) => String(text).replace(/\\/g, "/");
const loadFailure = (one) => slashed(one.test) === one.file || slashed(one.test).endsWith(`/${one.file}`);

function count(list) {
  const found = new Map();
  for (const one of list) found.set(key(one), (found.get(key(one)) || 0) + 1);
  return found;
}

/**
 * The one decision: true when a red lane's result is excused. `baseline` holds the failures of the branch's own files
 * before the job, `candidates` the files it ran (branch-changed, not named by the card, not changed by the job),
 * `redStage` the files failing in the tests-first stage.
 */
function excused({ ci, tests, candidates, baseline, redStage }, lane, result) {
  if (ci !== "github" || !tests?.test?.length || !tests.named?.length) return false;
  if (!redStage.some((file) => tests.named.some((one) => Cards.covers(one, file)))) return false;
  const files = result.status === "red" && completeRed(lane, result);
  if (!files) return false;
  const now = failed(result), before = count(baseline), loads = new Set(baseline.filter(loadFailure).map((one) => one.file));
  const times = count(now);
  return files.every((file) => candidates.includes(file))
    && now.every((one) => loads.has(one.file) || times.get(key(one)) <= (before.get(key(one)) || 0));
}

/** What collect's lanes ask: `saw` each tests-first result, `excuses` each red final one; `list` is what was let through */
function judge(facts) {
  const found = new Map();
  return {
    saw: (lane, result) => facts.redStage.push(...(completeRed(lane, result) || [])),
    excuses: (lane, result) => excused(facts, lane, result) && Boolean(note(found, result)),
    list: () => [...found].map(([file, tests]) => ({ file, tests })),
  };
}

/** Prints what a collected job left red; returns the job */
function said(job) {
  for (const { file, tests } of job.excused || []) console.log(`left red for later parts: ${file} (${tests} ${tests === 1 ? "test" : "tests"})`);
  return job;
}

/**
 * Before any job file is in the stage: the branch's changed test files the card does not name run once there.
 * Returns the judge; the stage is left as it was.
 */
async function baselineOf(stage, { tests, ci, branchFiles, tree, trust }) {
  const facts = { ci, tests, candidates: [], baseline: [], redStage: [] };
  if (ci !== "github" || !tests?.test?.length) return judge(facts);
  const before = snapshot(stage);
  const candidates = testFiles(stage, branchFiles)
    .filter((file) => !tests.named.some((one) => Cards.covers(one, file)) && tree.get(file)?.equals(before.get(file)));
  if (!candidates.length) return judge(facts);
  try {
    const config = require("../lib/config").loadConfig(stage);
    const lane = testLane(stage, require("../lanes/plan").allLanes(config), candidates, { trust, pass: config.env.pass });
    const result = await runLane(stage, lane, { trust, pass: config.env.pass });
    if (completeRed(lane, result)) Object.assign(facts, { candidates, baseline: failed(result) });
  } catch (error) { console.log(`no test file is excused: ${error.message}`); }
  git(stage, ["reset", "-q", "--hard"]);
  git(stage, ["clean", "-qfd"]);
  return judge(facts);
}

/** Adds an excused result's files to `found` (file to number of failing tests) */
function note(found, result) {
  const here = new Map();
  for (const one of failed(result)) here.set(one.file, (here.get(one.file) || 0) + 1);
  for (const [file, tests] of here) found.set(file, Math.max(tests, found.get(file) || 0));
  return here.size;
}

module.exports = { cardTests, excused, baselineOf, said };
