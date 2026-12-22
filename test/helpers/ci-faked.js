// The GitHub checks in this process (test/merge/ci-route.test.js, test/merge/required-ci-run.test.js): fake gh with PR #1 at HEAD and
// its checks, and a fake clock whose sleep may change them (`on(sleeps)`). Moved out of test/merge/ci-route.test.js unchanged.
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const NAMES = ["check (ubuntu-latest)", "check (windows-latest)"];
const REPO = "o/r", HEAD = "a".repeat(40);
const LINK = `https://github.com/${REPO}/actions/runs/1/job/2`;
const run = (name, bucket = "pass", extra = {}) => ({ name, bucket, workflow: "trickster-ci", event: "pull_request", link: LINK, ...extra });
const both = (bucket = "pass") => NAMES.map((name) => run(name, bucket));
const literal = (text) => new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
const checksLib = () => require("../../scripts/ship/pr-checks");

/** `list`: the base's full requiredChecks, handed to waitChecks as its option (the choice of test/merge/required-ci-run.test.js) */
function faked(t, first, { env = {} } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trk ci é "));
  const file = path.join(dir, "github.json");
  const set = { ...env, TRICKSTER_GH: path.join(__dirname, "fake-gh.js"), FAKE_GH_FILE: file };
  const saved = Object.keys(set).map((key) => [key, process.env[key]]);
  Object.assign(process.env, set);
  t.after(() => {
    for (const [key, value] of saved) { if (value === undefined) delete process.env[key]; else process.env[key] = value; }
    try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); } catch { /* left in temp */ }
  });
  const head = (sha) => fs.writeFileSync(file, JSON.stringify([{ number: 1, state: "OPEN", headRefName: "feature/x", headRefOid: sha, baseRefName: "main" }]));
  const checks = (list) => fs.writeFileSync(`${file}.checks`, JSON.stringify({ 1: list }));
  head(HEAD); checks(first);
  const f = { ctx: { root: dir }, head, checks, sleeps: [], at: 0, on: () => {} };
  f.calls = () => (fs.existsSync(`${file}.calls`) ? fs.readFileSync(`${file}.calls`, "utf8").trim().split("\n").map((line) => JSON.parse(line)) : []);
  const clock = { now: () => f.at, sleep: async (ms) => { f.at += ms; f.sleeps.push(ms); if (f.at > 4 * 3600e3) throw new Error("the wait never ended"); f.on(f.sleeps.length); } };
  f.wait = (required = NAMES, minutes = 30, extra = {}) => checksLib().waitChecks(f.ctx, REPO, { number: 1, headRefOid: HEAD }, required, { minutes, ...clock, ...extra });
  return f;
}

module.exports = { faked, NAMES, REPO, HEAD, LINK, run, both, literal, checksLib };
