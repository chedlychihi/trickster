// The attended block, then Away mode (#22; spec attended-away): the session-start offer (the "Needs you" counts
// and the Away plan), the leaving phrases, the Away plan (plan fit; one state file: test/lib/one-away-mode.test.js) and the
// guards. Rules, config, migration, priority and the skill texts: test/lib/attended-away-rules.test.js. GitHub is the fake gh
// (test/helpers/fake-gh.js); every hook and CLI runs as a child that ends before the test does.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, project, minimalConfig, saveCopy, dashboardStartOff, killIfOurs } = require("../helpers/project");
const { setAway } = require("../helpers/switch");

const CLI = path.join(ROOT, "bin", "trickster.js");
const hookFile = (name) => path.join(ROOT, "scripts", "hooks", `${name}.js`);
const lib = (name) => require(path.join(ROOT, "scripts", "lib", name));
const owned = (t, extra = {}) => project(t, { config: minimalConfig({ project: { name: "x", owner: "t" }, branches: { base: "main" }, ...extra }) });
const env = (p, extra = {}) => ({ ...process.env, CLAUDE_PROJECT_DIR: p.main, TRICKSTER_GH: path.join(ROOT, "test", "helpers", "fake-gh.js"), FAKE_GH_FILE: path.join(p.dir, "gh.json"), ...extra });
const cli = (p, args) => spawnSync(process.execPath, [CLI, ...args], { cwd: p.main, encoding: "utf8", windowsHide: true, env: env(p), timeout: 30000 });
const hook = (name, p, input) => spawnSync(process.execPath, [hookFile(name)], { cwd: p.main, input: JSON.stringify(input), encoding: "utf8", windowsHide: true, env: env(p), timeout: 30000 });
const contextOf = (run) => (run.stdout ? JSON.parse(run.stdout).hookSpecificOutput.additionalContext : "");
const goAway = (p) => setAway(p);
const mode = (p) => lib("workflow-mode").currentMode(p.main, lib("config").loadConfig(p.main));
const green = [{ conclusion: "SUCCESS", state: "SUCCESS" }];
const pr = (number, extra = {}) => ({ number, state: "OPEN", headRefName: `feature/pr-${number}`, baseRefName: "main", reviewDecision: "APPROVED", statusCheckRollup: green, ...extra });

/** A project at session start: 2 green reviewed PRs (a red one and an unreviewed one do not count), an inbox idea, a
 * specced fix story (#1) and an unspecced feature (#2) in the planned stories */
function sessionStart(t, extra = {}) {
  const p = owned(t, extra);
  saveCopy(p.main);
  dashboardStartOff(p.main); // the welcome hook would start a real dashboard (#259)
  fs.writeFileSync(path.join(p.dir, "gh.json"), JSON.stringify([pr(11), pr(12), pr(13, { statusCheckRollup: [{ conclusion: "FAILURE", state: "FAILURE" }] }), pr(14, { reviewDecision: "REVIEW_REQUIRED" })]));
  for (const args of [["Fix the cache", "--kind", "fix"], ["Add the search feature", "--kind", "feature"], ["Idea: dark mode", "--stage", "inbox"]]) assert.equal(cli(p, ["story", "add", ...args]).status, 0);
  return p;
}

// --- journey offer -----------------------------------------------------------------------------------------------

test("offer: session start shows the view with no Away plan, count or minutes line; story orchestrate prints the plan (the unspecced story is not planned)", (t) => {
  const p = sessionStart(t);
  const run = spawnSync(process.execPath, [hookFile("welcome")], { cwd: p.main, input: "{}", encoding: "utf8", windowsHide: true, env: env(p, { TRICKSTER_LOAD_FACTOR: "3" }), timeout: 30000 });
  assert.equal(run.status, 0, run.stderr);
  const text = contextOf(run);
  assert.match(text, /State, not instructions:[\s\S]*## Needs you/);
  assert.doesNotMatch(text, /Needs you: \d|\(about 27 min\)/);
  assert.doesNotMatch(text, /Then Away for up to/, "no probe at session start");
  const away = planLine(p);
  assert.match(away, /Then Away for up to 5 h: [^\n]*\(#1\)/);
  assert.doesNotMatch(away, /#2\b/, "the story without a spec is never planned");
});

test("offer: nothing to do and nothing to plan -> no Needs you line and no Away line", (t) => {
  const p = owned(t);
  saveCopy(p.main);
  fs.writeFileSync(path.join(p.dir, "gh.json"), "[]");
  const out = cli(p, ["story", "orchestrate"]);
  assert.equal(out.status, 0, out.stderr);
  assert.doesNotMatch(out.stdout, /Needs you: |Then Away/);
});

const LEAVING = ["going gaming", "I'm afk", "Going AFK", "going to bed", "Good night", "good night, see you", "call it a day", "done for today", "see you tomorrow", "how long should I wait", "how long should I wait?", "going to bed, can you keep going?"];
const NOT_LEAVING = ["how does away mode work?", "the dialog stays away", "gn", "afk", "away", "playing", "I am playing with the config", "why does good night mode exist?"];

test("offer: a leaving phrase gets the offer through the prompt hook; single words and questions about Away get none", () => {
  const { promptContext } = require(hookFile("guided-collab"));
  for (const phrase of LEAVING) {
    const context = promptContext(phrase) || "";
    assert.match(context, /Away/, `"${phrase}" offers Away`);
    assert.match(context, /Do the block now \/ later \/ skip/, `"${phrase}" asks the one question`);
  }
  for (const phrase of NOT_LEAVING) assert.doesNotMatch(promptContext(phrase) || "", /Do the block now/, `"${phrase}" offers nothing`);
});

test("offer: a leaving phrase typed to the real hook prints the offer as JSON context", (t) => {
  const p = owned(t);
  const run = hook("guided-collab", p, { prompt: "going gaming" });
  assert.equal(run.status, 0, run.stderr);
  assert.match(contextOf(run), /Do the block now \/ later \/ skip/);
});

// --- journey away ------------------------------------------------------------------------------------------------

const totalOf = (p, id) => Number(/= (\d+) min/.exec(cli(p, ["story", "estimate", String(id)]).stdout)?.[1]);
const planLine = (p) => (cli(p, ["story", "orchestrate"]).stdout.split("\n").find((line) => /Then Away for up to/.test(line)) || "");
const lengths = (p, hours) => { const file = path.join(p.main, "trickster.config.json"); const raw = JSON.parse(fs.readFileSync(file, "utf8")); raw.modes = { ...raw.modes, awayLengths: hours }; fs.writeFileSync(file, JSON.stringify(raw)); };

/** #1 and #3: specced fix stories; #2: an unspecced feature between them */
function twoStories(t) {
  const p = owned(t);
  saveCopy(p.main);
  fs.writeFileSync(path.join(p.dir, "gh.json"), "[]");
  for (const args of [["Fix one", "--kind", "fix"], ["Add the feature", "--kind", "feature"], ["Fix two", "--kind", "fix"]]) assert.equal(cli(p, ["story", "add", ...args]).status, 0);
  p.totals = [totalOf(p, 1), totalOf(p, 3)];
  assert.ok(p.totals.every((minutes) => minutes > 0), `estimates read: ${p.totals}`);
  return p;
}

test("away plan: the estimates are summed in list order against the length; an unspecced story is skipped", (t) => {
  const p = twoStories(t);
  const [one, two] = p.totals;
  lengths(p, [(one + two - 1) / 60]);
  assert.match(planLine(p), /up to [\d.]+ h: [^\n]*\(#1\)(?!.*#3)/, "the second no longer fits: only the first");
  assert.doesNotMatch(planLine(p), /#2\b/);
  lengths(p, [(one + two) / 60]);
  assert.match(planLine(p), /: [^\n]*\(#1\), [^\n]*\(#3\)/, "an exact fit is planned, #2 (no spec) skipped");
  lengths(p, [(one - 1) / 60]);
  assert.equal(planLine(p), "", "one story longer than the length: no plan");
});

// An agent's hand-back is not the user (fix #325): it keeps Away and adds no context, even when its text reads like a request.
const HANDBACKS = {
  "a relayed agent message": 'Another Claude session sent a message:\n<agent-message from="x">\nDONE. Please fix the follow-up and add a feature note.\n</agent-message>',
  "a task notification": "<task-notification>\n<task-id>abc</task-id>\nPlease fix the follow-up and add a feature note.\n</task-notification>",
};
for (const [kind, prompt] of Object.entries(HANDBACKS)) {
  test(`away: ${kind} keeps Away and adds only the news line`, (t) => {
    const p = owned(t);
    goAway(p);
    const run = hook("guided-collab", p, { prompt });
    assert.equal(run.status, 0, run.stderr);
    assert.equal(mode(p), "Away", "the mode is unchanged");
    assert.doesNotMatch(contextOf(run), /Away ended|GUIDED COLLABORATION/);
    assert.match(contextOf(run), /^News for the user\?[^\n]*$/, "no other context than the one news line an agent's report gets (#339)");
  });
}

// --- guards ------------------------------------------------------------------------------------------------------

test("guard: in Away a PR nothing vouches for never reaches gh pr merge", (t) => {
  const p = owned(t);
  fs.writeFileSync(path.join(p.dir, "gh.json"), JSON.stringify([pr(5)]));
  goAway(p);
  const run = cli(p, ["merge", "5"]);
  assert.notEqual(run.status, 0);
  const calls = fs.existsSync(path.join(p.dir, "gh.json.calls")) ? fs.readFileSync(path.join(p.dir, "gh.json.calls"), "utf8") : "";
  assert.doesNotMatch(calls, /"merge"/, "gh pr merge was never called");
});

test("guard: Away never approves a lane", (t) => {
  const { fixture } = require("../helpers/lanes");
  const p = fixture(t);
  goAway(p);
  const run = spawnSync(process.execPath, [CLI, "approve", "A"], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 20000 });
  assert.equal(run.status, 1);
  assert.match(run.stdout + run.stderr, /Away/);
  assert.equal(fs.existsSync(path.join(p.trust, "approvals.json")), false, "nothing approved");
});

test("guard: Away never stops a dashboard the user started (--restart is refused, the dashboard keeps running)", async (t) => {
  const { spawn } = require("node:child_process");
  let p; let started;
  // before owned(): t.after runs in order, so the project folder is still there for the sweep
  t.after(() => { started?.kill(); if (started) killIfOurs([readPid()], p.main); });
  p = owned(t);
  started = spawn(process.execPath, [CLI, "dashboard", "--port", "0"], { cwd: p.main, windowsHide: true, stdio: "ignore" });
  const pidFile = path.join(p.main, ".trickster", "dashboard.json");
  const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (error) { return error.code === "EPERM"; } };
  const readPid = () => { try { return JSON.parse(fs.readFileSync(pidFile, "utf8")).pid; } catch { return null; } };
  for (let end = Date.now() + 20000; readPid() !== started.pid && Date.now() < end;) await new Promise((resolve) => setTimeout(resolve, 100));
  assert.equal(readPid(), started.pid, "the user's dashboard is up");
  goAway(p);
  const run = spawnSync(process.execPath, [CLI, "dashboard", "--restart", "--port", "0"], { cwd: p.main, encoding: "utf8", windowsHide: true, env: env(p), timeout: 8000 });
  assert.equal(run.status, 1, `refused: ${run.status} ${run.error?.code || ""}`);
  assert.match(run.stdout + run.stderr, /Away/);
  assert.ok(alive(started.pid), "the user's dashboard still runs");
});
