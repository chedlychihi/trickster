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
  p.seed([...names.map((name, i) => chore(i + 1, { link: { pr: null, branch: name } })), chore(n + 1, { link: null })]);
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
  for (const stories of [1, 20]) assert.deepEqual(validateConfig(valid({ work: { profiles: { normal: { stories } } } })), [], String(stories));
  for (const bad of [0, 21, 1.5, "6"]) {
    const found = validateConfig(valid({ work: { profiles: { normal: { stories: bad } } } }));
    assert.ok(found.some((line) => line.startsWith("work.profiles.normal.stories: ")), `${bad}: ${found}`);
  }
});

// #1078: normal's cap comes from its builders where nothing saved one (1 builder: 4; 3: 8)
const builders = (n, extra) => ({ work: { profiles: { normal: { builders: n, ...extra } } } });

test("cap: with 1 builder the fifth story in flight is held (4)", T, (t) => {
  free(start(inFlight(t, 3, { config: builders(1) }), 4));
  held(start(inFlight(t, 4, { config: builders(1) }), 5));
});

test("cap: with 3 builders a story starts at 7 in flight and the ninth is held at 8", T, (t) => {
  free(start(inFlight(t, 7, { config: builders(3) }), 8));
  held(start(inFlight(t, 8, { config: builders(3) }), 9));
});

test("cap: night caps at 8; normal (also with no profile chosen) at 6", T, (t) => {
  free(start(inFlight(t, 7, { profile: "night" }), 8));
  free(start(inFlight(t, 5), 6));
  held(start(inFlight(t, 6, { profile: "normal" }), 7));
  held(start(inFlight(t, 6), 7));
});

test("cap: a profile's own stories value in the config wins over the built-in one", T, (t) => {
  const config = builders(1, { stories: 3 });
  free(start(inFlight(t, 2, { config }), 3));
  held(start(inFlight(t, 3, { config }), 4));
});

test("switch: trickster work <profile> changes the next start decision at once, both ways", T, (t) => {
  const p = inFlight(t, 4, { profile: "normal" });
  const work = (profile) => {
    const run = spawnSync(process.execPath, [CLI, "work", profile], { cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 60000, env: { ...process.env, ...p.env, CLAUDE_PROJECT_DIR: p.main, TRICKSTER_AGENT: "" } });
    assert.equal(run.status, 0, `work ${profile}: ${run.stdout}${run.stderr}`);
  };
  free(start(p, 5));
  work("light");
  held(start(p, 5));
  work("turbo");
  free(start(p, 5));
});

test("legacy key: it never reaches night, and it is normal's cap at any builders number", T, (t) => {
  free(start(inFlight(t, 5, { profile: "night", config: { stories: { caps: { inFlight: 3 } } } }), 6));
  held(start(inFlight(t, 8, { profile: "night", config: { stories: { caps: { inFlight: 9 } } } }), 9));
  held(start(inFlight(t, 3, { config: { stories: { caps: { inFlight: 3 } }, ...builders(3) } }), 4));
});

test("legacy key: a profile's own stories beats it for normal", T, (t) => {
  const config = { stories: { caps: { inFlight: 3 } }, work: { profiles: { normal: { stories: 5 } } } };
  free(start(inFlight(t, 4, { config }), 5));
  held(start(inFlight(t, 5, { config }), 6));
});

test("refusal: the text names the profile and its knob, and the count", T, (t) => {
  const said = held(start(inFlight(t, 4, { config: builders(1) }), 5));
  assert.match(said, /profile normal/);
  assert.match(said, /work\.profiles\.normal\.stories/);
  assert.match(said, /4\/4 in flight/);
});

test("refusal: when the legacy key decided, the text names stories.caps.inFlight and the profile normal", T, (t) => {
  const said = held(start(inFlight(t, 3, { config: { stories: { caps: { inFlight: 3 } } } }), 4));
  assert.match(said, /profile normal/);
  assert.match(said, /stories\.caps\.inFlight/);
  free(start(inFlight(t, 7, { config: { stories: { caps: { inFlight: 9 } } } }), 8)); // above the built-in 6: still normal's value
});
