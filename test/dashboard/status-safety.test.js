// Additional failure modes of #873: folder links, UTF-8 limits, cache invalidation and a failed status reader.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { statusProject, serve, ask, put, lib } = require("../helpers/status-band");

test("status safety: configured hand-off paths reject escape paths and linked ancestors", (t) => {
  const where = statusProject(t), config = structuredClone(where.store.config);
  const profile = lib("lib", "workflow-mode.js").profileName(where.main, config);
  const folder = lib("story", "handoff-folder.js");
  for (const value of ["../outside", path.dirname(where.main), "C:\\outside", "\\\\server\\share"]) {
    config.work.profiles[profile].handoffDir = value;
    assert.throws(() => folder.handoffDir(where.main, config), /work\.profiles\..*\.handoffDir/);
  }
  const outside = path.join(path.dirname(where.main), "outside reports");
  fs.mkdirSync(outside, { recursive: true });
  fs.symlinkSync(outside, path.join(where.main, "linked-reports"), "junction");
  config.work.profiles[profile].handoffDir = "linked-reports/new/hand-offs";
  assert.throws(() => folder.handoffDir(where.main, config), /handoffDir.*outside/);
});

test("status safety: a linked session folder cannot expose files outside the repo", (t) => {
  const where = statusProject(t);
  const outside = path.join(path.dirname(where.main), "outside-session");
  fs.mkdirSync(outside, { recursive: true });
  fs.writeFileSync(path.join(outside, "secret.md"), "private");
  fs.symlinkSync(outside, path.join(where.main, "session-reports"), "junction");
  const reports = lib("dashboard", "reports.js");
  assert.deepEqual(reports.listReports(where.main, where.store.config), []);
  assert.equal(reports.readReport(where.main, where.store.config, "session", "secret.md").status, 404);
});

test("status safety: truncation preserves complete UTF-8 characters within 200 KB", (t) => {
  const where = statusProject(t);
  put(where.main, "session-reports/unicode.md", "€".repeat(80000), 0);
  const result = lib("dashboard", "reports.js").readReport(where.main, where.store.config, "session", "unicode.md");
  assert.equal(result.status, 200);
  assert.equal(result.truncated, true);
  assert.ok(Buffer.byteLength(result.text) <= 200 * 1024);
  assert.ok(!result.text.includes("\uFFFD"));
});

test("status safety: plan changes and report additions invalidate the live state cache", (t) => {
  const where = statusProject(t);
  const { createStateCache } = lib("dashboard", "state-cache.js");
  const cache = createStateCache({ root: where.main, gapMs: 0, build: () => lib("dashboard", "data.js").readState(where.main) });
  const first = cache.get();
  const planFile = path.join(where.store.dir, "plan.json");
  fs.appendFileSync(planFile, "\n");
  const second = cache.get({ timer: true });
  assert.notEqual(second, first, "plan.json changed");
  put(where.main, "plan-new.md", "# New report", 0);
  assert.notEqual(cache.get({ timer: true }), second, "a root report appeared");
});

test("status safety: a failed status read leaves the rest of the Board usable", async (t) => {
  const where = statusProject(t), reader = lib("story", "cli-status.js");
  const original = reader.build;
  t.after(() => { reader.build = original; });
  reader.build = () => { throw new Error("status <broken>"); };
  const answer = await ask(await serve(t, where.main), "/old");
  assert.equal(answer.status, 200);
  assert.match(answer.body, /data-status-error/);
  assert.match(answer.body, /data-part="inflight"/);
  assert.doesNotMatch(answer.body, /status <broken>/);
});
