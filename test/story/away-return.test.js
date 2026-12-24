// #692: coming back from Away shows only what changed while away, never the backlog. "The return" is what the hook adds
// to the owner's "back", plus the output of each command that text tells Claude to run. GitHub is the fake gh.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, project, minimalConfig, saveCopy } = require("../helpers/project");
const { appendRun } = require("../../scripts/lib/runs");

const BACKLOG = /Needs you:|Then Away|\b\d+ (?:specs?|triage items?|looks?|morning steps?)\b/i;
const COMMAND = /trickster (story orchestrate|changes)((?: +--[\w-]+(?:[ =]+(?!-)[^\s,;()"'`]+)?)*)/g;

/** A project with a backlog (two unspecced features, an inbox idea) and, before Away, one merge and one question */
function away(t) {
  const p = project(t, { config: minimalConfig({ project: { name: "x", owner: "t" }, branches: { base: "main" } }) });
  saveCopy(p.main);
  const gh = path.join(p.dir, "gh.json");
  fs.writeFileSync(gh, "[]");
  const env = { ...process.env, CLAUDE_PROJECT_DIR: p.main, TRICKSTER_GH: path.join(ROOT, "test", "helpers", "fake-gh.js"), FAKE_GH_FILE: gh };
  const node = (args, input) => {
    const run = spawnSync(process.execPath, args, { cwd: p.main, input, encoding: "utf8", windowsHide: true, env, timeout: 30000 });
    assert.equal(run.status, 0, `${args.join(" ")}: ${run.stdout}${run.stderr}`);
    return run.stdout;
  };
  const story = (...args) => node([path.join(ROOT, "bin", "trickster.js"), "story", ...args]);
  const merged = (id, pr) => story("fact", id, "merged", "--data", JSON.stringify({ pr }), "--force", "test");

  for (const title of ["Old export button", "Add the search feature", "Add the share feature", "Old colour choice"]) story("add", title, "--kind", "feature");
  story("add", "Idea: dark mode", "--stage", "inbox");
  merged("1", 30);
  story("step", "add", "4", "question", "Which old colour?");
  require(path.join(ROOT, "scripts", "lib", "workflow-mode")).setMode(p.main, "Away", { until: new Date(Date.now() + 3600e3) });

  const back = () => {
    const out = node([path.join(ROOT, "scripts", "hooks", "guided-collab.js")], JSON.stringify({ cwd: p.main, hook_event_name: "UserPromptSubmit", prompt: "back" }));
    const context = JSON.parse(out).hookSpecificOutput.additionalContext;
    const ran = [...context.matchAll(COMMAND)].map(([, command, flags]) => node([path.join(ROOT, "bin", "trickster.js"), ...command.split(" "), ...flags.split(/[ =]+/).filter(Boolean).map((one) => one.replace(/[.:]+$/, ""))]));
    return [context, ...ran].join("\n");
  };
  return { story, merged, gh, back, main: p.main };
}

test("back after Away shows the merge, the waiting PR, the new question and the failure from while away, and no backlog", { timeout: 180000 }, (t) => {
  const p = away(t);
  for (const title of ["Faster login", "Badge colour", "Invoice totals", "Upload retry"]) p.story("add", title, "--kind", "fix");
  p.merged("6", 41);
  p.story("step", "add", "7", "question", "Which colour for the badge?");
  p.story("fact", "8", "shipped", "--data", JSON.stringify({ pr: 42 }), "--force", "test");
  p.story("fact", "8", "approved", "--force", "test");
  fs.writeFileSync(p.gh, JSON.stringify([{ number: 42, state: "OPEN", headRefName: "fix/invoice", baseRefName: "main", reviewDecision: "APPROVED", statusCheckRollup: [{ conclusion: "SUCCESS", state: "SUCCESS" }] }]));
  p.story("fact", "9", "red", "--force", "test");

  const shown = p.back();

  assert.doesNotMatch(shown, BACKLOG);
  assert.match(shown, /\n\r?\n\*\*New since [^]*Faster login/, "the merge while away, after a blank line");
  assert.match(shown, /\| (\*\*)?Faster login(\*\*)? \| *\|\r?\n\r?\n[^]*#42\b/, "a blank line between the recap and the waiting PR");
  assert.match(shown, /#42\b/, "the PR waiting for the owner");
  assert.match(shown, /Which colour for the badge|Badge colour|#7\b/, "the new question");
  assert.match(shown, /Upload retry|#9\b/, "the new failure");
  assert.doesNotMatch(shown, /#30\b|Old export button/, "merged before Away");
  assert.doesNotMatch(shown, /Which old colour|Old colour choice/, "asked before Away");
});

test("back after an Away where nothing happened says so and shows no backlog", { timeout: 180000 }, (t) => {
  const p = away(t);

  const shown = p.back();

  assert.doesNotMatch(shown, BACKLOG);
  assert.match(shown, /nothing (?:happened|changed|new)|no changes?\b/i);
  assert.doesNotMatch(shown, /#30\b|Which old colour/);
});

test("the first prompt after Away's time ran out shows what changed while away", { timeout: 180000 }, (t) => {
  const p = away(t);
  p.merged("2", 41);
  const end = spawnSync("git", ["config", "--local", "trickster.awayUntil", new Date(Date.now() - 1000).toISOString()], { cwd: p.main, windowsHide: true, timeout: 30000 });
  assert.equal(end.status, 0, "the Away's end is moved into the past");

  const shown = p.back();

  assert.doesNotMatch(shown, BACKLOG);
  assert.match(shown, /\*\*New since [^]*Add the search feature/, "the merge while away");
  assert.doesNotMatch(shown, /#30\b|Which old colour/);
});

test("back after Away names a branch whose newest check or ship is red as a new failure", { timeout: 180000 }, (t) => {
  const p = away(t);
  const ctx = require(path.join(ROOT, "scripts", "ship", "context")).context(p.main);
  const run = (branch, kind, status) => appendRun({ ...ctx, branch }, kind, { sha: "a".repeat(40), status, started: Date.now(), red: [{ lane: "story", text: `${branch} broke` }] });
  run("fix/night", "ship", "red");
  run("fix/healed", "check", "red");
  run("fix/healed", "check", "green");

  const shown = p.back();

  assert.match(shown, /New failures:\s+- ship red on fix\/night: story/);
  assert.doesNotMatch(shown, /fix\/healed/, "green since");
  assert.doesNotMatch(shown, /broke/, "the lane only, never the branch's own test text");
});

test("back after Away keeps a red ship listed when a later check on that branch is green", { timeout: 180000 }, (t) => {
  const p = away(t);
  const ctx = require(path.join(ROOT, "scripts", "ship", "context")).context(p.main);
  const run = (kind, status) => appendRun({ ...ctx, branch: "fix/night" }, kind, { sha: "a".repeat(40), status, started: Date.now(), red: [{ lane: "story" }] });
  run("ship", "red");
  run("check", "green");

  const shown = p.back();

  assert.match(shown, /ship red on fix\/night/);
});
