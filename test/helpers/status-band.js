// Helpers of the Status band tests (docs/specs/dashboard-status-band.md, #873): the apiSample fixture project with a goal
// (batch) and two tracks, and the report files of the three sources with set times. Each test makes its own project
// (a temp folder with spaces and non-ASCII letters, removed by the project helper); servers are stopped by `serve`.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const apiSample = require("./new-api-sample");

const { lib } = apiSample;

/** apiSample plus the goal "09-12 speed" (stories 5-7) and the tracks Speed (5, 6) and Safety (7, 8) */
function statusProject(t) {
  const where = apiSample.apiSample(t);
  const set = where.store.change((list) => ({ status: 200, list: { ...list, batch: { name: "09-12 speed", goal: "Make merges fast", ids: [5, 6, 7] } } }));
  assert.equal(set.status, 200, "fixture: the goal is set");
  const tracks = lib("story", "tracks.js");
  for (const words of [["Speed", 5, 6], ["Safety", 7, 8]]) {
    const done = tracks.write(where.store, (plan, list) => tracks.VERBS.add({ words, direction: "go", now: Date.now() }, plan, list));
    assert.ok(!done.error && !done.stateError, `fixture: track ${words[0]}: ${done.error}`);
  }
  return where;
}

/** One file under the project's main folder, `minutes` old; returns its path */
function put(main, rel, text, minutes) {
  const file = path.join(main, ...rel.split("/"));
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
  const at = new Date(Date.now() - minutes * 60000);
  fs.utimesSync(file, at, at);
  return file;
}

/** The three sources, plus files that must never be listed */
function writeReports(main) {
  put(main, "session-reports/night-run.md", "# Night run\n\nAll green.\n", 600);
  put(main, "session-reports/older-run.md", "# Older\n", 2000);
  put(main, "session-reports/notes.txt", "not markdown\n", 1);
  put(main, "session-reports/deep/inner.md", "# Nested folder: not listed\n", 2);
  put(main, ".trickster/handoffs/870-security-reviewer.md", "# Review\n\nDONE\n", 30);
  put(main, ".trickster/handoffs/839-card-reviewer.md", "# Review 2\n", 90);
  put(main, ".trickster/handoffs/session.json", "{}", 3);
  put(main, "plan-status-06-12.md", "# Plan status\n\n| Step | State |\n|---|---|\n| one | done |\n", 300);
  put(main, "plan-05-12.md", "# Plan\n", 3000);
  put(main, "test-audit-05-12.md", "# Not a plan file\n", 4);
  put(main, "notes.md", "# Root note: not listed\n", 5);
}

module.exports = { ...apiSample, statusProject, put, writeReports };
