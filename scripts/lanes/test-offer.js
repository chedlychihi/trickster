// The offer of a test audit beside "Line reached" (docs/specs/test-audit.md, value 4). The baseline is
// `<trustDir>/test-audit-seen.json`: { at, files: { <file>: ms }, github: seconds | null }. Never throws, no network.
const fs = require("node:fs");
const path = require("node:path");
const { readJson, writeJson, withLock } = require("../lib/artifacts");
const { trustDir, mainCheckout } = require("../lib/main-checkout");
const { loadConfig } = require("../lib/config");
const { load } = require("./history");

const RATIO = 1.25, MORE_MS = 30000, FILES = 10, TIMED = 5, CHECKS = 10, FLAKY = 3;

const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b), half = sorted.length >> 1;
  return sorted.length % 2 ? sorted[half] : (sorted[half - 1] + sorted[half]) / 2;
};

/** The median ms of each file's last timed runs */
const fileTimes = (files) => Object.fromEntries(Object.entries(files)
  .map(([file, { runs }]) => [file, runs.filter((run) => typeof run.ms === "number").slice(-TIMED).map((run) => run.ms)])
  .filter(([, times]) => times.length).map(([file, times]) => [file, median(times)]));

/** The median seconds of the last green GitHub checks; null with fewer than CHECKS */
function githubTime(state) {
  const times = require("../lib/runs").read(path.join(state, "runs.jsonl"))
    .filter((row) => row.kind === "check" && row.on === "github" && row.status === "green" && typeof row.seconds === "number")
    .slice(-CHECKS).map((row) => row.seconds);
  return times.length < CHECKS ? null : median(times);
}

const flakyFiles = (files, since) => Object.values(files).filter(({ runs }) => runs.some((red) => !red.ok && red.at > since
  && runs.some((green) => green.ok && green.fingerprint === red.fingerprint && green.system === red.system))).length;

/** → { store: the new baseline, line?: the offer }. reset: an open "Test audit" story, so only the baseline moves */
function decide({ history, seen, github, ci, reset }) {
  const times = fileTimes(history);
  const now = { at: new Date().toISOString(), files: times, github };
  if (!seen || reset) return { store: now };
  const common = Object.keys(times).filter((file) => typeof seen.files?.[file] === "number");
  const sum = (map) => common.reduce((total, file) => total + map[file], 0);
  const onGithub = ci === "github";
  const before = onGithub ? seen.github : sum(seen.files || {}) / 1000;
  const after = onGithub ? github : sum(times) / 1000;
  const slower = onGithub ? before != null && after != null && after >= before * RATIO
    : common.length >= FILES && after >= before * RATIO && (after - before) * 1000 >= MORE_MS;
  const flaky = flakyFiles(history, seen.at);
  if (slower || flaky >= FLAKY) {
    const measured = onGithub ? before != null && after != null : common.length > 0;
    const spent = measured ? `${Math.round(before)} s to ${Math.round(after)} s, ` : "";
    return { store: now, line: `Checks got slower or flaky (${spent}${flaky} flaky): offer a test audit (skill test-audit); nothing changes without a yes` };
  }
  // no trigger: only what the baseline does not know yet is added
  return { store: { ...seen, files: { ...times, ...seen.files }, github: seen.github ?? github } };
}

/** store: the story store; items: its stories → the line, or null */
function offer(store, items) {
  try {
    const trust = trustDir(store.root);
    const seenFile = path.join(trust, "test-audit-seen.json");
    fs.mkdirSync(trust, { recursive: true });
    return withLock(seenFile, () => {
      if (fs.lstatSync(seenFile, { throwIfNoEntry: false })?.isSymbolicLink()) return null;
      const history = load(path.join(trust, "test-history.json")).files;
      const seen = readJson(seenFile, null);
      const reset = items.some((item) => item.stage !== "done" && !item.resolution && /^test audit\b/i.test(item.title));
      // the main checkout's config, where the history and the run records live too
      const ci = loadConfig(mainCheckout(store.root))?.prGate?.ci;
      const result = decide({ history, seen, github: githubTime(store.dir), ci, reset });
      if (JSON.stringify(result.store) !== JSON.stringify(seen)) writeJson(seenFile, result.store);
      return result.line || null;
    });
  } catch { return null; /* an offer never breaks `story orchestrate` */ }
}

module.exports = { offer };
