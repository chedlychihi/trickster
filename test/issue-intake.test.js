// Issue intake (#15; docs/specs/workflow-wired-in.md, "Issue intake"): the orchestrate check lists each open GitHub issue
// no story links, doctor notes it (exit 0), gh unreadable is never "fine", the skills say to triage it at session start.
// GitHub is the fake gh (test/helpers/fake-gh.js: FAKE_GH_FILE.issues); the real gh is never called.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, project, saveCopy } = require("./helpers/project");

const CLI = path.join(ROOT, "bin", "trickster.js");
const run = (cwd, args, env) => spawnSync(process.execPath, [CLI, ...args], { cwd, encoding: "utf8", windowsHide: true, env: { ...process.env, ...env } });
const ISSUES = [{ number: 71, title: "Search is slow", state: "OPEN" }, { number: 72, title: "Linked by title", state: "OPEN" },
  { number: 73, title: "Linked by details", state: "OPEN" }, { number: 74, title: "Closed one", state: "CLOSED" }];

function withIssues(t, extra = {}) {
  const p = project(t);
  saveCopy(p.main);
  const file = path.join(p.dir, "gh.json");
  fs.writeFileSync(file, "[]");
  fs.writeFileSync(`${file}.issues`, JSON.stringify(ISSUES));
  const env = { TRICKSTER_GH: path.join(ROOT, "test", "helpers", "fake-gh.js"), FAKE_GH_FILE: file, ...extra };
  assert.equal(run(p.main, ["story", "add", "Fix the cache (#72)"], env).status, 0);
  assert.equal(run(p.main, ["story", "add", "Speed up the list", "--details", "From issue #73, see there"], env).status, 0);
  return { ...p, env };
}

test("orchestrate: an open issue no story links is listed with its fix line; linked and closed ones are not", (t) => {
  const p = withIssues(t);
  const out = run(p.main, ["story", "orchestrate"], p.env);
  assert.equal(out.status, 0, out.stderr);
  assert.match(out.stdout, /#71\b.*Search is slow/);
  assert.match(out.stdout, /gh issue comment <n> --body "Tracked as story #<id> \(<title>\)"/);
  assert.match(out.stdout, /sub-story/);
  for (const n of [72, 73, 74]) assert.doesNotMatch(out.stdout, new RegExp(`#${n}\\b.*(Linked|Closed)`), `#${n} is not listed`);
  assert.doesNotMatch(out.stdout, /Nothing left out/);
});

test("orchestrate: every open issue linked -> no issue line", (t) => {
  const p = withIssues(t);
  assert.equal(run(p.main, ["story", "add", "Search (#71)"], p.env).status, 0);
  const out = run(p.main, ["story", "orchestrate"], p.env);
  assert.doesNotMatch(out.stdout, /Search is slow/);
});

test("orchestrate: gh unreadable -> the not-fine line (a guard: it holds today)", (t) => {
  const p = withIssues(t, { FAKE_GH_DOWN: "1" });
  const out = run(p.main, ["story", "orchestrate"], p.env);
  assert.equal(out.status, 0, out.stderr);
  assert.match(out.stdout, /gh couldn't be read/);
});

test("doctor: notes each open issue without a story and still exits 0", (t) => {
  const p = withIssues(t);
  const out = run(p.main, ["doctor"], p.env);
  assert.equal(out.status, 0, out.stdout + out.stderr);
  assert.match(out.stdout, /note: .*#71\b.*Search is slow/);
  assert.doesNotMatch(out.stdout, /note: .*#7[234]\b/);
});

test("skills triage and orchestrate: the intake at session start, and how to comment", () => {
  for (const name of ["triage", "orchestrate"]) {
    const text = fs.readFileSync(path.join(ROOT, "skills", name, "SKILL.md"), "utf8");
    assert.match(text, /open (GitHub )?issues?/i, `${name} names the issue intake`);
    assert.match(text, /gh issue comment <n> --body "Tracked as story #<id> \(<title>\)"/, `${name} says how to comment`);
    assert.match(text, /without being told|without asking|unprompted/i, `${name} says to do it unasked`);
  }
});
