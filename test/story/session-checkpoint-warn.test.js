// #249 the context warning (docs/specs/session-checkpoint.md, Flow 1-2): hook guided-collab reads the context size from the
// transcript and adds one line at handoff.warnPercent of the model's window (#384: default 40, the clone's `git config
// trickster.compactAt` first; no line while Claude Code's autocompact is on), once per session until a compact. The
// checkpoint itself: test/story/session-checkpoint.test.js. Every hook runs as a child that ends before the test does; the
// Claude Code config is the project's own (CLAUDE_CONFIG_DIR, autocompact off unless a test turns it on).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { checkpointProject, usageLine, userLine, transcript, promptOf, compactOf } = require("../helpers/checkpoint");

const COMPACT_LINE = /Context 80k: run \/compact now \(work is live; a checkpoint is saved first\)\./;
const CLEAR_LINE = /Context 80k: save the hand-off \(`trickster story handoff session .+`\), then \/clear and orchestrate\./;
const ANY = /Context \d+k/;
const ONE_M = "claude-opus-4-6[1m]";

test("warns from 40% of a 200k window (80000 tokens, the three usage counters summed), never at 79999", (t) => {
  const p = checkpointProject(t);
  const below = p.hook("guided-collab", promptOf(transcript(p, [userLine("hi"), usageLine(79999)])));
  assert.equal(below.status, 0, below.stderr);
  assert.doesNotMatch(below.context, ANY);
  const at = p.hook("guided-collab", promptOf(transcript(p, [userLine("hi"), usageLine(79999), usageLine(80000)])));
  assert.match(at.context, CLEAR_LINE);
});

test("a [1m] model has a 1,000,000 window: 399999 gives no line, 400000 warns", (t) => {
  const p = checkpointProject(t);
  const below = p.hook("guided-collab", promptOf(transcript(p, [usageLine(399999, {}, ONE_M)]), "a"));
  assert.equal(below.status, 0, below.stderr);
  assert.doesNotMatch(below.context, ANY);
  assert.match(p.hook("guided-collab", promptOf(transcript(p, [usageLine(400000, {}, ONE_M)]), "b")).context, /Context 400k: /);
});

test("ANTHROPIC_MODEL naming [1m] gives a 1,000,000 window to an entry without [1m]: 399999 no line, 400000 warns", (t) => {
  const p = checkpointProject(t);
  const env = { ANTHROPIC_MODEL: ONE_M };
  const below = p.hook("guided-collab", promptOf(transcript(p, [usageLine(399999)]), "a"), env);
  assert.equal(below.status, 0, below.stderr);
  assert.doesNotMatch(below.context, ANY);
  assert.match(p.hook("guided-collab", promptOf(transcript(p, [usageLine(400000)]), "b"), env).context, /Context 400k: /);
});

test("a user settings model naming [1m] (CLAUDE_CONFIG_DIR/settings.json) gives a 1,000,000 window: 399999 no line, 400000 warns", (t) => {
  const p = checkpointProject(t);
  fs.writeFileSync(path.join(p.claudeDir, "settings.json"), JSON.stringify({ model: "opus[1m]" }));
  const below = p.hook("guided-collab", promptOf(transcript(p, [usageLine(399999)]), "a"));
  assert.equal(below.status, 0, below.stderr);
  assert.doesNotMatch(below.context, ANY);
  assert.match(p.hook("guided-collab", promptOf(transcript(p, [usageLine(400000)]), "b")).context, /Context 400k: /);
});

test("no model on the size's entry: no line, exit 0, even at 190000", (t) => {
  const p = checkpointProject(t);
  const done = p.hook("guided-collab", promptOf(transcript(p, [usageLine(190000, {}, null)])));
  assert.equal(done.status, 0, done.stderr);
  assert.doesNotMatch(done.context, ANY);
});

test("handoff.warnPercent moves the limit (10 → 20000 of a 200k window warns, 19999 does not)", (t) => {
  const p = checkpointProject(t, { handoff: { warnPercent: 10 } });
  assert.doesNotMatch(p.hook("guided-collab", promptOf(transcript(p, [usageLine(19999)]), "a")).context, ANY);
  assert.match(p.hook("guided-collab", promptOf(transcript(p, [usageLine(20000)]), "b")).context, /Context 20k: /);
});

test("git config trickster.compactAt overrides the config for this clone (50 → 80000 silent, 100000 warns)", (t) => {
  const p = checkpointProject(t);
  p.compactAt(50);
  assert.doesNotMatch(p.hook("guided-collab", promptOf(transcript(p, [usageLine(80000)]), "a")).context, ANY);
  assert.match(p.hook("guided-collab", promptOf(transcript(p, [usageLine(100000)]), "b")).context, /Context 100k: /);
});

test("an invalid trickster.compactAt (0, 101, abc, 40.5) is ignored: the config's percent applies", (t) => {
  const p = checkpointProject(t, { handoff: { warnPercent: 10 } });
  for (const [at, value] of ["0", "101", "abc", "40.5"].entries()) {
    p.compactAt(value);
    const done = p.hook("guided-collab", promptOf(transcript(p, [usageLine(20000)]), `s${at}`));
    assert.equal(done.status, 0, done.stderr);
    assert.match(done.context, /Context 20k: /, `compactAt ${value}`);
  }
});

test("no line while Claude Code's autocompact is on: autoCompactEnabled true, the key left out (default on) or no .claude.json", (t) => {
  const p = checkpointProject(t);
  const file = transcript(p, [usageLine(150000)]);
  for (const [at, value] of [true, undefined, null].entries()) {
    p.autoCompact(value);
    const done = p.hook("guided-collab", promptOf(file, `s${at}`));
    assert.equal(done.status, 0, done.stderr);
    assert.doesNotMatch(done.context, ANY, `autoCompactEnabled ${value}`);
  }
  p.autoCompact(false);
  assert.match(p.hook("guided-collab", promptOf(file, "off")).context, /Context 150k: /, "autocompact off: the line");
});

test("a broken .claude.json counts as autocompact on: no line, exit 0", (t) => {
  const p = checkpointProject(t);
  fs.writeFileSync(path.join(p.claudeDir, ".claude.json"), '{"autoCompactEnabled": fal');
  const done = p.hook("guided-collab", promptOf(transcript(p, [usageLine(150000)])));
  assert.equal(done.status, 0, done.stderr);
  assert.doesNotMatch(done.context, ANY);
});

/** Claude Code's settings files of p: { local, project, user } as JSON values, or a string written as is */
const settings = (p, files) => {
  const where = { local: path.join(p.main, ".claude", "settings.local.json"), project: path.join(p.main, ".claude", "settings.json"), user: path.join(p.claudeDir, "settings.json") };
  for (const [name, value] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(where[name]), { recursive: true });
    fs.writeFileSync(where[name], typeof value === "string" ? value : JSON.stringify(value));
  }
};

test("a broken settings file is skipped: the next source's model sets the window (user opus[1m]: 399999 no line)", (t) => {
  const p = checkpointProject(t);
  settings(p, { local: '{"model": "sonn', user: { model: "opus[1m]" } });
  const done = p.hook("guided-collab", promptOf(transcript(p, [usageLine(399999)])));
  assert.equal(done.status, 0, done.stderr);
  assert.doesNotMatch(done.context, ANY);
});

test("the settings model comes from local, then project, then user settings", (t) => {
  const p = checkpointProject(t);
  settings(p, { local: { model: "sonnet" }, project: { model: "opus[1m]" }, user: { model: "opus[1m]" } });
  assert.match(p.hook("guided-collab", promptOf(transcript(p, [usageLine(100000)]), "a")).context, /Context 100k: /, "local sonnet: a 200k window");
  fs.rmSync(path.join(p.main, ".claude", "settings.local.json"), { force: true });
  settings(p, { project: { model: "sonnet" } });
  assert.match(p.hook("guided-collab", promptOf(transcript(p, [usageLine(100000)]), "b")).context, /Context 100k: /, "project sonnet over user opus[1m]");
  settings(p, { project: {} });
  assert.doesNotMatch(p.hook("guided-collab", promptOf(transcript(p, [usageLine(100000)]), "c")).context, ANY, "no local or project model: the user's opus[1m]");
});

test("warns once: a second prompt of the same session gets no line", (t) => {
  const p = checkpointProject(t);
  const file = transcript(p, [usageLine(130000)]);
  assert.match(p.hook("guided-collab", promptOf(file)).context, /Context 130k: /);
  assert.doesNotMatch(p.hook("guided-collab", promptOf(file)).context, ANY);
  assert.deepEqual(Object.keys(JSON.parse(fs.readFileSync(path.join(p.state, "context-warned.json"), "utf8"))), ["s1"], "the mark holds this session");
});

test("warns again after a checkpoint of the same session (a compact keeps the session id)", (t) => {
  const p = checkpointProject(t);
  const file = transcript(p, [usageLine(125000)]);
  assert.match(p.hook("guided-collab", promptOf(file)).context, /Context 125k: /);
  assert.equal(p.hook("checkpoint", compactOf("manual")).status, 0);
  assert.match(p.hook("guided-collab", promptOf(file)).context, /Context 125k: /);
});

test("warns again for a new session id, and the mark keeps only the newest session", (t) => {
  const p = checkpointProject(t);
  const file = transcript(p, [usageLine(125000)]);
  assert.match(p.hook("guided-collab", promptOf(file, "s1")).context, /Context 125k: /);
  assert.match(p.hook("guided-collab", promptOf(file, "s2")).context, /Context 125k: /);
  assert.deepEqual(Object.keys(JSON.parse(fs.readFileSync(path.join(p.state, "context-warned.json"), "utf8"))), ["s2"]);
});

test("takes the main-thread size: a newer sidechain entry is skipped, larger or smaller", (t) => {
  const p = checkpointProject(t);
  const small = p.hook("guided-collab", promptOf(transcript(p, [usageLine(130000), usageLine(10, { isSidechain: true })]), "a"));
  assert.match(small.context, /Context 130k: /, "a small sidechain entry does not hide the main thread's size");
  const large = p.hook("guided-collab", promptOf(transcript(p, [usageLine(50000), usageLine(200000, { isSidechain: true })]), "b"));
  assert.equal(large.status, 0, large.stderr);
  assert.doesNotMatch(large.context, ANY, "a large sidechain entry is no main-thread size");
});

test("skips a zero-usage entry and a partial last line", (t) => {
  const p = checkpointProject(t);
  const zero = p.hook("guided-collab", promptOf(transcript(p, [usageLine(80000), usageLine(0)]), "a"));
  assert.match(zero.context, /Context 80k: /);
  const partial = p.hook("guided-collab", promptOf(transcript(p, [usageLine(121000)], '{"type":"assistant","message":{"usage":{"input_tok'), "b"));
  assert.equal(partial.status, 0, partial.stderr);
  assert.match(partial.context, /Context 121k: /);
});

test("a transcript with no usage entry gives no line and exit 0, the first big entry then gives it", (t) => {
  const p = checkpointProject(t);
  const none = p.hook("guided-collab", promptOf(transcript(p, [userLine("hi")])));
  assert.equal(none.status, 0, none.stderr);
  assert.doesNotMatch(none.context, ANY);
  assert.match(p.hook("guided-collab", promptOf(transcript(p, [userLine("hi"), usageLine(140000)]))).context, /Context 140k: /);
});

test("reads only the file's last 256 KB: a big entry before it does not count", (t) => {
  const p = checkpointProject(t);
  const padding = Array.from({ length: 300 }, (_, at) => userLine(`${at} ${"x".repeat(1000)}`));
  const file = transcript(p, [usageLine(500000), ...padding, usageLine(130000)]);
  assert.match(p.hook("guided-collab", promptOf(file, "a")).context, /Context 130k: /);
  const old = transcript(p, [usageLine(500000), ...padding]);
  assert.doesNotMatch(p.hook("guided-collab", promptOf(old, "b")).context, /Context 500k/);
});

test("live work (an agent running) gets the /compact line", (t) => {
  const p = checkpointProject(t);
  p.agent("builder", "#1 A story");
  assert.match(p.hook("guided-collab", promptOf(transcript(p, [usageLine(80000)]))).context, COMPACT_LINE);
});

test("live work (a story in building with an open step) gets the /compact line", (t) => {
  const p = checkpointProject(t);
  p.add("Build it", { stage: "building", branch: "feature/b", steps: ["write the hook"] });
  assert.match(p.hook("guided-collab", promptOf(transcript(p, [usageLine(80000)]))).context, COMPACT_LINE);
});

test("a story in spec only is not live: the hand-off and /clear line", (t) => {
  const p = checkpointProject(t);
  p.add("Only a spec", { stage: "spec", steps: ["ask the questions"] });
  assert.match(p.hook("guided-collab", promptOf(transcript(p, [usageLine(80000)]))).context, CLEAR_LINE);
});
