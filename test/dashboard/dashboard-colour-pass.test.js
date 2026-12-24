// GitHub PR read rules (#237, kept by #943) for scripts/dashboard/prs.js: one `gh pr list` per refresh, a stream opened
// over 60 s after the last read reads at once, reads repeat only while a stream is open, and a failing gh, a missing gh
// or a remote off github.com make the list unknown (null). GitHub is the fake gh (TRICKSTER_GH), never the real one.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { fixture, lib, until, ROOT } = require("../helpers/dashboard-live");

const WINDOW_MS = 400; // long enough for several 60 ms polls
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const FAKE_GH = path.join(ROOT, "test", "helpers", "fake-gh.js");
const calls = (file) => (fs.existsSync(`${file}.calls`) ? fs.readFileSync(`${file}.calls`, "utf8").split("\n").filter(Boolean).map(JSON.parse) : [])
  .filter((args) => args[0] === "pr" && args[1] === "list");
const open = (number, conclusion) => ({ number, state: "OPEN", headRefName: `branch-${number}`, baseRefName: "main", statusCheckRollup: [{ name: "lane", status: "COMPLETED", conclusion }] });

/** A project with a github.com origin and a fake gh answering PR 12 (success) and PR 31 (failure); the env is restored after the test */
function github(t, origin = "https://github.com/alice/shop.git") {
  const where = fixture(t, { bare: true });
  where.git("remote", "add", "origin", origin);
  const file = path.join(where.dir, "fake gh prs.json");
  fs.writeFileSync(file, JSON.stringify([open(12, "SUCCESS"), open(31, "FAILURE")]));
  const vars = { TRICKSTER_GH: FAKE_GH, FAKE_GH_FILE: file, FAKE_GH_DOWN: "" };
  const before = Object.fromEntries(Object.keys(vars).map((key) => [key, process.env[key]]));
  Object.assign(process.env, vars);
  t.after(() => { for (const [key, value] of Object.entries(before)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; } });
  return { ...where, file };
}
const prs = (where, options = {}) => lib("dashboard", "prs.js").createPrs({ root: where.main, ...options });

test("one gh pr list per refresh, however often the list is read", { timeout: 60000 }, async (t) => {
  const where = github(t);
  const read = prs(where);
  await read.start();
  for (let n = 0; n < 5; n++) read.list();
  const seen = calls(where.file);
  assert.equal(seen.length, 1, JSON.stringify(seen));
  assert.equal(seen[0][seen[0].indexOf("--state") + 1], "open");
  assert.deepEqual(String(seen[0][seen[0].indexOf("--json") + 1]).split(",").sort(), ["files", "headRefName", "headRefOid", "isDraft", "number", "statusCheckRollup"]);
  assert.deepEqual([...read.list()].sort((a, b) => a.number - b.number), [{ number: 12, ci: "success" }, { number: 31, ci: "failure" }]);
});

test("a stream opened over 60 s after the last read reads at once, one inside 60 s does not", { timeout: 60000 }, async (t) => {
  const where = github(t);
  const clock = { at: Date.now() };
  const read = prs(where, { now: () => clock.at });
  t.after(() => read.idle());
  await read.start();
  clock.at += 30000;
  read.open();
  read.idle();
  assert.equal(calls(where.file).length, 1, "inside 60 s: no read");
  clock.at += 31000;
  read.open();
  await until(() => calls(where.file).length === 2);
});

test("reads repeat only while a stream is open", { timeout: 60000 }, async (t) => {
  const where = github(t);
  const read = prs(where, { everyMs: 60 });
  t.after(() => read.idle());
  await read.start();
  await pause(WINDOW_MS);
  assert.equal(calls(where.file).length, 1, "no stream: no read after the one at start");
  read.open();
  await until(() => calls(where.file).length >= 3);
  read.idle();
  await pause(WINDOW_MS); // a read already running may end
  const after = calls(where.file).length;
  await pause(WINDOW_MS);
  assert.equal(calls(where.file).length, after, "no read after the last stream closed");
});

test("gh failing, gh missing or a remote off github.com make the list unknown", { timeout: 120000 }, async (t) => {
  const cases = [["gh fails", () => { process.env.FAKE_GH_DOWN = "1"; }],
    ["gh missing", () => { process.env.TRICKSTER_GH = path.join(ROOT, "test", "helpers", "no-such-gh.js"); }],
    ["origin not on github.com", (where) => where.git("remote", "set-url", "origin", "https://gitlab.com/alice/shop.git")]];
  for (const [why, breakIt] of cases) {
    await t.test(why, { timeout: 60000 }, async (sub) => {
      const where = github(sub);
      const read = prs(where);
      await read.refresh();
      assert.equal(read.list().length, 2, "a good read first");
      breakIt(where);
      await read.refresh();
      assert.equal(read.list(), null, why);
    });
  }
});
