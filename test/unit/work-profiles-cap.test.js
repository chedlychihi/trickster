// #813 value 13 (docs/specs/work-profiles.md): the story cap is the work profile's `stories` knob. The agents-status hook is
// run as Claude Code runs it, in a temp project (spaces, non-ASCII letters); stories are chores with no main, so only the
// overall cap speaks; the profile is the git config key `trickster.work` or `trickster work <profile>`.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { simplify, story } = require("../helpers/simplify");
const { ROOT, PIN } = require("../helpers/project");

const T = { timeout: 120000 };
const SHA = "a".repeat(40);
const HOOK = path.join(ROOT, "scripts", "hooks", "agents-status.js");
const CLI = path.join(ROOT, "bin", "trickster.js");
const lib = (name) => require(path.join(ROOT, "scripts", "lib", name));
const valid = (extra = {}) => ({ version: lib("config").FORMAT, trickster: PIN, ...extra });
const chore = (id, fields) => story(id, { kind: "chore", ...fields });

/** a project with `n` chores in flight (stories 1..n) and a waiting one (n + 1); `profile` is the clone's work profile */
function inFlight(t, n, { profile, config } = {}) {
  const p = simplify(t, config);
  const names = Array.from({ length: n }, (_, i) => `feature/s${i + 1}`);
  p.seed([...names.map((name, i) => chore(i + 1, { agent: "builder", link: { pr: null, branch: name } })), chore(n + 1, { link: null })]);
  p.view({ branches: Object.fromEntries(names.map((name) => [name, { head: SHA, ahead: 2 }])) });
  if (profile) p.git("config", "--local", "trickster.work", profile);
  return p;
}
/** a builder start for the waiting story, as the hook sees it */
const start = (p, id) => spawnSync(process.execPath, [HOOK], { cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 60000, env: { ...process.env, ...p.env, CLAUDE_PROJECT_DIR: p.main },
  input: JSON.stringify({ cwd: p.main, hook_event_name: "PreToolUse", tool_name: "Agent", tool_input: { subagent_type: "trickster:builder", prompt: `Job card on story #${id}, branch feature/x. Read it with: trickster story card show ${id}` } }) });
const held = (done) => { assert.equal(done.status, 2, done.stdout + done.stderr); assert.match(done.stderr, /held by inFlight/); return done.stderr; };
const free = (done) => assert.equal(done.status, 0, done.stdout + done.stderr);

test("config: stories is a knob of every profile, 1 to 20; 0, 21 and 1.5 are refused by key", T, () => {
  const { validateConfig } = lib("config");
  for (const stories of [1, 20]) assert.deepEqual(validateConfig(valid({ work: { profiles: { turbo: { stories } } } })), [], String(stories));
  for (const bad of [0, 21, 1.5, "6"]) {
    const found = validateConfig(valid({ work: { profiles: { turbo: { stories: bad } } } }));
    assert.ok(found.some((line) => line.startsWith("work.profiles.turbo.stories: ")), `${bad}: ${found}`);
  }
});

test("cap: light holds the third story in flight (2), where the old default 4 let it start", T, (t) => {
  held(start(inFlight(t, 2, { profile: "light" }), 3));
});

test("cap: turbo lets a story start at 7 in flight and holds the ninth at 8", T, (t) => {
  free(start(inFlight(t, 7, { profile: "turbo" }), 8));
  held(start(inFlight(t, 8, { profile: "turbo" }), 9));
});

test("cap: night caps at 8 like turbo; normal (also with no profile chosen) at 6", T, (t) => {
  free(start(inFlight(t, 7, { profile: "night" }), 8));
  free(start(inFlight(t, 5), 6));
  held(start(inFlight(t, 6, { profile: "normal" }), 7));
  held(start(inFlight(t, 6), 7));
});

test("cap: a profile's own stories value in the config wins over the built-in one", T, (t) => {
  const config = { work: { profiles: { light: { stories: 3, builders: 1 } } } }; // #1101: Light ships with no builder agent
  free(start(inFlight(t, 2, { profile: "light", config }), 3));
  held(start(inFlight(t, 3, { profile: "light", config }), 4));
});

test("switch: trickster work <profile> changes the next start decision at once, both ways", T, (t) => {
  const p = inFlight(t, 3, { profile: "normal" });
  const work = (profile) => {
    const run = spawnSync(process.execPath, [CLI, "work", profile], { cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 60000, env: { ...process.env, ...p.env, CLAUDE_PROJECT_DIR: p.main, TRICKSTER_AGENT: "" } });
    assert.equal(run.status, 0, `work ${profile}: ${run.stdout}${run.stderr}`);
  };
  free(start(p, 4));
  work("light");
  held(start(p, 4));
  work("turbo");
  free(start(p, 4));
});

test("legacy key: it never reaches another profile (light keeps 2, turbo keeps 8)", T, (t) => {
  held(start(inFlight(t, 2, { profile: "light", config: { stories: { caps: { inFlight: 9 } } } }), 3));
  free(start(inFlight(t, 5, { profile: "turbo", config: { stories: { caps: { inFlight: 3 } } } }), 6));
});

test("legacy key: a profile's own stories beats it for normal", T, (t) => {
  const config = { stories: { caps: { inFlight: 3 } }, work: { profiles: { normal: { stories: 5 } } } };
  free(start(inFlight(t, 4, { config }), 5));
  held(start(inFlight(t, 5, { config }), 6));
});

test("refusal: the text names the profile and its knob, and the count", T, (t) => {
  const said = held(start(inFlight(t, 2, { profile: "light" }), 3));
  assert.match(said, /profile light/);
  assert.match(said, /work\.profiles\.light\.stories/);
  assert.match(said, /2\/2 in flight/);
});

test("refusal: when the legacy key decided, the text names stories.caps.inFlight and the profile normal", T, (t) => {
  const said = held(start(inFlight(t, 3, { config: { stories: { caps: { inFlight: 3 } } } }), 4));
  assert.match(said, /profile normal/);
  assert.match(said, /stories\.caps\.inFlight/);
  free(start(inFlight(t, 7, { config: { stories: { caps: { inFlight: 9 } } } }), 8)); // above the built-in 6: still normal's value
});
