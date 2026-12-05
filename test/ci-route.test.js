// The GitHub checks route (docs/specs/ci-route.md, values 1, 4 "Green means" and 6; Build parts 9c-a 1-2): the
// prGate.ci / prGate.ciWaitMinutes keys, readChecks' fields, the green rule and the one wait. GitHub is faked.
// Choices of these tests (the spec leaves the names): `waitChecks(ctx, repo, { number, headRefOid }, required,
// { minutes, now, sleep })` is exported by scripts/ship/pr-checks.js, resolves the last read ({ checks }) and rejects
// with the refusal; `refusal(result, required, { anyRed, github: "<owner>/<repo>" })` applies the green rule.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { validateConfig, withDefaults } = require("../scripts/lib/config");
const checksLib = () => require("../scripts/ship/pr-checks");

const NAMES = ["check (ubuntu-latest)", "check (windows-latest)"];
const [LINUX, WINDOWS] = NAMES;
const config = (prGate) => ({ trickster: "1.0.0", ...(prGate && { prGate }) });
const errorsOf = (prGate) => validateConfig(config(prGate)).join("\n");

// --- value 1: the keys -------------------------------------------------------------------------------------------
test("config: absent prGate.ci and ciWaitMinutes read as local and 30", () => {
  for (const raw of [config(), config({ status: "local checks" })]) {
    const { prGate } = withDefaults(raw);
    assert.equal(prGate.ci, "local");
    assert.equal(prGate.ciWaitMinutes, 30);
  }
});

test("config: prGate.ci accepts local and github (with both generated names, others beside them)", () => {
  assert.equal(errorsOf({ ci: "local" }), "");
  assert.equal(errorsOf({ ci: "github", requiredChecks: NAMES }), "");
  assert.equal(errorsOf({ ci: "github", requiredChecks: ["lint", ...NAMES], ciWaitMinutes: 5 }), "");
  assert.equal(withDefaults(config({ ci: "github", requiredChecks: NAMES, ciWaitMinutes: 5 })).prGate.ciWaitMinutes, 5);
});

test("config: prGate.ci refuses another value, naming the key and the values", () => {
  assert.match(errorsOf({ ci: "remote" }), /prGate\.ci: must be one of "local", "github"/);
});

test("config: prGate.ciWaitMinutes is an integer from 1 to 120", () => {
  for (const ciWaitMinutes of [1, 120]) assert.equal(errorsOf({ ciWaitMinutes }), "", String(ciWaitMinutes));
  for (const ciWaitMinutes of [0, 121, 1.5]) assert.match(errorsOf({ ciWaitMinutes }), /prGate\.ciWaitMinutes: must be an integer from 1 to 120/, String(ciWaitMinutes));
});

test("config: ci github refuses requiredChecks lacking the ubuntu check, naming it; the windows check is optional (owner 05-12)", () => {
  assert.equal(errorsOf({ ci: "github", requiredChecks: [LINUX] }), "");
  assert.equal(errorsOf({ ci: "github", requiredChecks: [LINUX, "lint"] }), "");
  const cases = [[undefined, LINUX], [[], LINUX], [["always-green"], LINUX], [[WINDOWS], LINUX], [["check (Ubuntu-latest)", WINDOWS], LINUX]];
  for (const [requiredChecks, lacking] of cases) {
    const says = errorsOf({ ci: "github", ...(requiredChecks && { requiredChecks }) });
    assert.match(says, /prGate\.requiredChecks/, JSON.stringify(requiredChecks));
    assert.ok(says.includes(lacking), `${JSON.stringify(requiredChecks)}: ${says}`);
  }
});

// --- values 4 and 6: reading, the green rule, the wait -----------------------------------------------------------
const REPO = "o/r", HEAD = "a".repeat(40);
const LINK = `https://github.com/${REPO}/actions/runs/1/job/2`;
const run = (name, bucket = "pass", extra = {}) => ({ name, bucket, workflow: "trickster-ci", event: "pull_request", link: LINK, ...extra });
const both = (bucket = "pass") => NAMES.map((name) => run(name, bucket));
const literal = (text) => new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
const HIDDEN = /[\x00-\x09\x0b-\x1f\x7f-\x9f\u200b-\u200f\u2028-\u202e\u2066-\u2069\ufeff]/;

/** fake gh in this process: PR #1 at HEAD and its checks; a fake clock whose sleep may change them (`on(sleeps)`) */
function faked(t, first, { env = {} } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trk ci é "));
  const file = path.join(dir, "github.json");
  const set = { ...env, TRICKSTER_GH: path.join(__dirname, "helpers", "fake-gh.js"), FAKE_GH_FILE: file };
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
  f.wait = (required = NAMES, minutes = 30) => checksLib().waitChecks(f.ctx, REPO, { number: 1, headRefOid: HEAD }, required, { minutes, ...clock });
  return f;
}
const slow = { timeout: 60000 };

test("readChecks asks for and returns each check's link, workflow and event", slow, (t) => {
  const f = faked(t, [run(LINUX)]);
  assert.deepEqual(checksLib().readChecks(f.ctx, REPO, 1), { checks: [run(LINUX)] });
  const call = f.calls().find((args) => args[1] === "checks");
  const asked = call[call.indexOf("--json") + 1].split(",");
  for (const field of ["name", "bucket", "link", "workflow", "event"]) assert.ok(asked.includes(field), `${field} in ${asked}`);
});

const green = (checks) => checksLib().refusal({ checks }, NAMES, { anyRed: true, github: REPO });

test("green rule: only passing trickster-ci pull_request runs of the repository count under a required name", () => {
  assert.equal(green([...both(), { name: "lint", bucket: "pass", workflow: "", event: "", link: "" }, run("docs", "pending", { workflow: "other" })]), null);
  const spoofs = {
    "a commit status": { workflow: "", event: "", link: "https://ci.example.test/1" },
    "another workflow": { workflow: "trickster-ci-2" },
    "another event": { event: "pull_request_target" },
    "no link": { link: "" },
    "another repository's run": { link: "https://github.com/o/r-evil/actions/runs/1" },
    "another host": { link: `https://github.com.evil.test/${REPO}/actions/runs/1` },
    "not a run": { link: `https://github.com/${REPO}/pull/1` },
  };
  for (const [what, extra] of Object.entries(spoofs)) {
    assert.match(green([run(LINUX, "pass", extra), run(WINDOWS)]) || "", literal(LINUX), what);
    assert.match(green([...both(), run(LINUX, "pass", extra)]) || "", literal(LINUX), `${what}, beside the real one`);
  }
});

test("green rule: a cancelled required check reads 'cancelled: run it again', a skipped one is refused too", () => {
  const says = green([run(LINUX, "cancel"), run(WINDOWS)]) || "";
  assert.match(says, literal(LINUX)); assert.match(says, /cancelled: run it again/);
  assert.match(green([run(LINUX), run(WINDOWS, "skipping")]) || "", /windows-latest[^]*skipping/);
});

test("green rule: a required entry with an empty bucket reads unknown, with its link", () => {
  assert.match(green([run(LINUX, ""), run(WINDOWS)]) || "", literal(`${LINUX} unknown ${LINK}`));
});

test("green rule: a second, red entry of a required name is refused naming it and its link", () => {
  const says = green([...both(), run(WINDOWS, "fail")]) || "";
  assert.match(says, literal(WINDOWS)); assert.match(says, literal(LINK));
});

test("green rule: a hostile name is stripped and a link outside https://github.com/ is not shown", () => {
  const says = green([...both(), run("li\u001b[2Jnt\u202e\nx", "fail", { workflow: "other", link: "https://evil.test/\u001b]8;;x" })]) || "";
  assert.ok(says.includes("li[2Jntx"), JSON.stringify(says));
  assert.ok(!HIDDEN.test(says) && !says.includes("\n"), JSON.stringify(says));
  assert.ok(!says.includes("evil.test"), says);
});

test("report: hidden characters in a check name are stripped from the line", () => {
  const lines = [], log = console.log;
  console.log = (line) => lines.push(line);
  try { checksLib().report({ checks: [run("li\u202ent\r", "pass")] }, []); } finally { console.log = log; }
  assert.deepEqual(lines, ["PR check lint: pass"]);
});

test("waitChecks: green required checks return at once, though a non-required one is pending", slow, async (t) => {
  const f = faked(t, [...both(), run("docs", "pending", { workflow: "other" })]);
  const result = await f.wait();
  assert.equal(f.sleeps.length, 0);
  assert.equal(result.checks.length, 3);
});

test("waitChecks: pending required checks are polled every 15 s until green", slow, async (t) => {
  const f = faked(t, both("pending"));
  f.on = (n) => { if (n === 3) f.checks(both()); };
  const result = await f.wait();
  assert.deepEqual(f.sleeps, [15000, 15000, 15000]);
  assert.ok(result.checks.every((one) => one.bucket === "pass"));
});

test("waitChecks: a required check that turns red is refused, naming it and its link", slow, async (t) => {
  const f = faked(t, both("pending"));
  f.on = () => f.checks([run(LINUX, "fail"), run(WINDOWS, "pending")]);
  await assert.rejects(f.wait(), (error) => error.message.includes(LINUX) && error.message.includes(LINK));
  assert.equal(f.sleeps.length, 1, "no further wait on a red");
});

test("waitChecks: a red check that is not required refuses", slow, async (t) => {
  const f = faked(t, [...both(), run("docs", "fail", { workflow: "other" })]);
  await assert.rejects(f.wait(), /docs/);
});

test("waitChecks: a cancelled required check refuses 'cancelled: run it again'", slow, async (t) => {
  const f = faked(t, [run(LINUX, "cancel"), run(WINDOWS)]);
  await assert.rejects(f.wait(), /cancelled: run it again/);
});

test("waitChecks: a required check still pending at the wait's end is refused with the minutes", slow, async (t) => {
  const f = faked(t, both("pending"));
  await assert.rejects(f.wait(NAMES, 3), /CI still running after 3 min/);
  assert.ok(f.at >= 3 * 60000 && f.at <= 3 * 60000 + 15000, `${f.at} ms`);
});

test("waitChecks: a required check still missing after 2 min is refused, naming it", slow, async (t) => {
  const f = faked(t, [run(LINUX, "pending")]);
  await assert.rejects(f.wait(), literal(`no CI run started for ${WINDOWS}`));
  assert.ok(f.at >= 2 * 60000 && f.at <= 2 * 60000 + 15000, `${f.at} ms`);
});

test("waitChecks: a required check that appears within 2 min is waited for", slow, async (t) => {
  const f = faked(t, []);
  f.on = (n) => { if (n === 6) f.checks(both()); };
  const result = await f.wait();
  assert.equal(result.checks.length, 2);
});

test("waitChecks: the PR head moving during the wait stops it, a green on the new head not counted", slow, async (t) => {
  const f = faked(t, both("pending"));
  f.on = () => { f.head("b".repeat(40)); f.checks(both()); };
  await assert.rejects(f.wait(), /PR head moved during the wait; run merge again/);
  assert.equal(f.sleeps.length, 1);
});

test("waitChecks: a CONFLICTING PR is refused first, no check read and nothing waited", slow, async (t) => {
  const f = faked(t, both("pending"), { env: { FAKE_GH_MERGE_REFUSE: "1" } });
  await assert.rejects(f.wait(), /conflict/i);
  assert.equal(f.sleeps.length, 0);
  assert.ok(!f.calls().some((args) => args[1] === "checks"), JSON.stringify(f.calls()));
});
