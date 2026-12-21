// One Away mode (#448; docs/specs/one-away-mode.md, values 1-8): `away` with no awayUntil holds up to a 24 h ceiling
// from awayStarted, a ceiling end holds merge, approve and dashboard --restart until the owner's next prompt, a
// non-string prompt keeps Away, the refusal texts name the way out, and session start says Away is on. Every hook and
// CLI runs as a child that ends before the test does; GitHub is the fake gh (test/helpers/fake-gh.js).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { ROOT, project, minimalConfig, saveCopy, dashboardStartOff } = require("../helpers/project");

const CLI = path.join(ROOT, "bin", "trickster.js");
const lib = (name) => require("../../scripts/lib/" + name);
const owned = (t, extra = {}) => project(t, { config: minimalConfig({ project: { name: "x", owner: "t" }, branches: { base: "main" }, ...extra }) });
const env = (p) => ({ ...process.env, CLAUDE_PROJECT_DIR: p.main, TRICKSTER_GH: path.join(ROOT, "test", "helpers", "fake-gh.js"), FAKE_GH_FILE: path.join(p.dir, "gh.json") });
const cli = (p, args, cwd = p.main) => spawnSync(process.execPath, [CLI, ...args], { cwd, encoding: "utf8", windowsHide: true, env: env(p), timeout: 30000 });
const hook = (name, p, input) => spawnSync(process.execPath, [path.join(ROOT, "scripts", "hooks", `${name}.js`)], { cwd: p.main, input: JSON.stringify({ cwd: p.main, ...input }), encoding: "utf8", windowsHide: true, env: env(p), timeout: 30000 });
const contextOf = (run) => (run.stdout ? JSON.parse(run.stdout).hookSpecificOutput?.additionalContext || "" : "");
const get = (p, key) => { const r = spawnSync("git", ["config", "--local", "--get", key], { cwd: p.main, encoding: "utf8", windowsHide: true }); return r.status === 0 ? r.stdout.trim() : null; };
const set = (p, key, value) => p.git("config", "--local", key, value);
const H = 3600e3;
const config = (p) => lib("config").loadConfig(p.main);
const mode = () => lib("workflow-mode");
const at = (ms) => new Date(ms).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

test("value 4: `away` with no awayUntil reads Away at 23 h (fake clock) and ends at 24 h with awayEndedAt", (t) => {
  const p = owned(t);
  const start = Date.now();
  set(p, "trickster.mode", "away");
  set(p, "trickster.awayStarted", new Date(start).toISOString());
  assert.equal(mode().currentMode(p.main, config(p), start + 23 * H), "Away");
  assert.equal(get(p, "trickster.awayEndedAt"), null);
  assert.equal(mode().currentMode(p.main, config(p), start + 24 * H + 1000), "Normal");
  assert.equal(get(p, "trickster.awayEndedAt"), new Date(start + 24 * H).toISOString(), "the ceiling time, recorded");
  for (const key of ["trickster.mode", "trickster.awayStarted", "trickster.awayUntil"]) assert.equal(get(p, key), null, key);
});

test("value 4: an absent awayStarted is stamped on the first read; a future one is clamped; an unreadable one ends Away", (t) => {
  const p = owned(t);
  set(p, "trickster.mode", "away");
  const before = Date.now();
  assert.equal(mode().currentMode(p.main, config(p)), "Away");
  const stamped = Date.parse(get(p, "trickster.awayStarted"));
  assert.ok(stamped >= before - 1000 && stamped <= Date.now() + 1000, "stamped now");
  const now = Date.now();
  set(p, "trickster.awayStarted", new Date(now + 48 * H).toISOString());
  assert.equal(mode().currentMode(p.main, config(p), now), "Away", "clamped to now on this read");
  assert.equal(mode().currentMode(p.main, config(p), now + 23 * H), "Away");
  assert.equal(mode().currentMode(p.main, config(p), now + 24 * H + 1000), "Normal", "a future awayStarted ends at now + 24 h at most");
  set(p, "trickster.mode", "away");
  set(p, "trickster.awayStarted", "not a time");
  assert.equal(mode().currentMode(p.main, config(p)), "Normal", "an unreadable awayStarted ends Away");
  assert.ok(get(p, "trickster.awayEndedAt"), "recorded");
});

test("value 4: a present but unreadable awayUntil ends Away (no open-ended reading); an expired one still ends it", (t) => {
  const p = owned(t);
  for (const until of ["garbage", new Date(Date.now() - 1000).toISOString()]) {
    set(p, "trickster.mode", "away");
    set(p, "trickster.awayUntil", until);
    assert.equal(mode().currentMode(p.main, config(p)), "Normal", until);
    assert.equal(get(p, "trickster.mode"), null, until);
  }
});

test("value 4: a failing stamp write (locked .git/config) does not throw and reads Away; the next read stamps", (t) => {
  const p = owned(t);
  set(p, "trickster.mode", "away");
  const lock = path.join(p.main, ".git", "config.lock");
  fs.writeFileSync(lock, "");
  try { assert.equal(mode().currentMode(p.main, config(p)), "Away"); } finally { fs.rmSync(lock, { force: true }); }
  assert.equal(get(p, "trickster.awayStarted"), null, "the write failed");
  assert.equal(mode().currentMode(p.main, config(p)), "Away");
  assert.ok(get(p, "trickster.awayStarted"), "stamped on the next read");
});

test("review fixes: expired Away holds while config.lock prevents the end marker; the next read retries", async (t) => {
  for (const timed of [true, false]) await t.test(timed ? "awayUntil expired" : "24 h ceiling expired", (t) => {
    const p = owned(t, { work: { default: "turbo" } });
    const cfg = config(p), lock = path.join(p.main, ".git", "config.lock");
    const ended = new Date(Date.now() - H).toISOString();
    const keys = { "trickster.mode": "away", "trickster.awayStarted": new Date(Date.parse(ended) - 24 * H).toISOString(), ...(timed ? { "trickster.awayUntil": ended } : {}) };
    for (const [key, value] of Object.entries(keys)) set(p, key, value);
    fs.writeFileSync(lock, "");
    try {
      assert.equal(mode().currentMode(p.main, cfg), "Away");
      assert.match(mode().awayHold(p.main, cfg, "approve") || "", /Away never approves/);
      assert.equal(get(p, "trickster.awayEndedAt"), null, "the marker write failed");
      for (const [key, value] of Object.entries(keys)) assert.equal(get(p, key), value, `${key} stays for the retry`);
    } finally { fs.rmSync(lock, { force: true }); }
    assert.equal(mode().currentMode(p.main, cfg), "Turbo");
    assert.equal(get(p, "trickster.awayEndedAt"), ended, "the next read records the expiry");
    for (const key of ["trickster.mode", "trickster.awayStarted", "trickster.awayUntil"]) assert.equal(get(p, key), null, key);
  });
});

test("value 4: a stale awayStarted is unset on a non-Away read and on setMode non-Away; a later hand-set away gets a fresh 24 h", (t) => {
  const p = owned(t);
  set(p, "trickster.awayStarted", new Date(Date.now() - 30 * H).toISOString());
  assert.equal(mode().currentMode(p.main, config(p)), "Normal");
  assert.equal(get(p, "trickster.awayStarted"), null, "unset on the non-Away read");
  set(p, "trickster.mode", "away");
  assert.equal(mode().currentMode(p.main, config(p)), "Away", "a fresh 24 h");
  set(p, "trickster.awayStarted", new Date(Date.now() - 30 * H).toISOString());
  mode().setMode(p.main, "Turbo");
  assert.equal(get(p, "trickster.awayStarted"), null, "unset by setMode non-Away");
});

test("value 4/7: setMode Away with no until writes awayStarted and no awayUntil; with until it writes it; both before trickster.mode", (t) => {
  const p = owned(t);
  set(p, "trickster.awayStarted", new Date(Date.now() - 30 * H).toISOString());
  set(p, "trickster.awayUntil", new Date(Date.now() + H).toISOString());
  mode().setMode(p.main, "Away");
  assert.equal(get(p, "trickster.mode"), "away");
  assert.equal(get(p, "trickster.awayUntil"), null, "no awayUntil: open-ended");
  assert.ok(Date.now() - Date.parse(get(p, "trickster.awayStarted")) < 60e3, "a leftover awayStarted is overwritten");
  const until = new Date(Date.now() + 3 * H);
  mode().setMode(p.main, "Away", { until });
  assert.equal(get(p, "trickster.awayUntil"), until.toISOString());
  // the write order, seen through git's own calls
  const child = require("node:child_process");
  const original = child.execFileSync;
  const keys = [];
  const file = require.resolve("../../scripts/lib/workflow-mode");
  child.execFileSync = (cmd, args, opts) => { if (args[0] === "config" && args[1] === "--local" && /^trickster\./.test(args[2] || "")) keys.push(args[2]); return original(cmd, args, opts); };
  try { delete require.cache[file]; require("../../scripts/lib/workflow-mode").setMode(p.main, "Away", { until }); } finally { child.execFileSync = original; delete require.cache[file]; }
  assert.deepEqual(keys.filter((key) => key !== "trickster.awayEndedAt"), ["trickster.awayStarted", "trickster.awayUntil", "trickster.mode"]);
});

test("value 7: a hand-set `night` keeps its meaning; an old modes.default Away or Night reads as work.default normal", (t) => {
  const p = owned(t);
  set(p, "trickster.mode", "night");
  assert.equal(mode().currentMode(p.main, config(p)), "Away");
  const until = new Date(get(p, "trickster.awayUntil"));
  assert.deepEqual([until.getHours(), until.getMinutes()], [12, 0], "until the night's end: the knob work.profiles.night.until, 12:00 (#1072 value 7), no longer modes.morning");
  for (const word of ["Away", "Night"]) assert.equal(lib("config").parseConfig(JSON.stringify({ version: 11, trickster: "0.0.0", modes: { default: word } })).work?.default, "normal", word);
});

test("value 4: after a ceiling end awayEndedAt holds past 24 h: merge, approve and dashboard --restart are refused until the owner's next prompt", (t) => {
  const { fixture } = require("../helpers/lanes");
  const p = fixture(t, { project: { name: "x", owner: "t" } });
  fs.writeFileSync(path.join(p.dir, "gh.json"), "[]");
  set(p, "trickster.mode", "away");
  set(p, "trickster.awayStarted", new Date(Date.now() - 50 * H).toISOString());
  assert.equal(mode().currentMode(p.main, config(p)), "Normal", "the ceiling passed 26 h ago");
  const merge = cli(p, ["merge", "5"]);
  assert.notEqual(merge.status, 0);
  assert.match(merge.stdout + merge.stderr, /Away's time is up/, "merge");
  const approve = cli(p, ["approve", "A"], p.wt);
  assert.equal(approve.status, 1);
  assert.match(approve.stdout + approve.stderr, /Away's time is up/, "approve");
  assert.equal(fs.existsSync(path.join(p.trust, "approvals.json")), false, "nothing approved");
  const restart = cli(p, ["dashboard", "--restart", "--port", "0"]);
  assert.equal(restart.status, 1);
  assert.match(restart.stdout + restart.stderr, /Away's time is up/, "dashboard --restart");
  assert.match(mode().awayHold(p.main, config(p), "restart") || "", /Away's time is up/);
  assert.equal(hook("guided-collab", p, { prompt: "ok" }).status, 0);
  assert.equal(get(p, "trickster.awayEndedAt"), null, "the owner's prompt clears it");
  assert.doesNotMatch(cli(p, ["merge", "5"]).stderr, /Away/, "merge is no longer refused for Away");
  assert.equal(cli(p, ["approve", "A"], p.wt).status, 0, "approve works again");
  assert.equal(mode().awayHold(p.main, config(p), "restart"), null, "restart allowed");
});

test("review round 1: dashboard --ensure is held while awayEndedAt is set, as --restart is", (t) => {
  const p = owned(t);
  set(p, "trickster.awayEndedAt", new Date(Date.now() - 50 * H).toISOString());
  const run = cli(p, ["dashboard", "--ensure"]); // no --port with --ensure (#1065); without a pinned copy this can start nothing
  assert.equal(run.status, 1);
  assert.match(run.stdout + run.stderr, /Away's time is up/);
});

test("review round 1: codex run is refused for an awayEndedAt older than 24 h (no lapse)", (t) => {
  const { fixture } = require("../helpers/codex");
  const p = fixture(t, true, "patches");
  p.git("config", "--local", "trickster.awayEndedAt", new Date(Date.now() - 50 * H).toISOString());
  const r = p.run(["run", "1"]);
  assert.notEqual(r.status, 0);
  assert.match(`${r.stdout}${r.stderr}`, /Away's time is up/);
});

test("review round 1: when awayEndedAt cannot be written, the mode keys stay (the next read retries); written, they go", (t) => {
  const p = owned(t);
  const child = require("node:child_process");
  const original = child.execFileSync;
  const file = require.resolve("../../scripts/lib/workflow-mode");
  const readOnce = (failMarker) => {
    set(p, "trickster.mode", "away");
    set(p, "trickster.awayUntil", new Date(Date.now() - 1000).toISOString());
    child.execFileSync = (cmd, args, opts) => { if (failMarker && args[0] === "config" && args[2] === "trickster.awayEndedAt") throw new Error("locked"); return original(cmd, args, opts); };
    try { delete require.cache[file]; require("../../scripts/lib/workflow-mode").currentMode(p.main, config(p)); } finally { child.execFileSync = original; delete require.cache[file]; }
  };
  readOnce(true);
  assert.equal(get(p, "trickster.mode"), "away", "marker not written: Away's keys stay");
  readOnce(false);
  assert.equal(get(p, "trickster.mode"), null, "marker written: Away ends");
  assert.ok(get(p, "trickster.awayEndedAt"));
});

test("value 5: the approve and restart refusal texts name the three phrases, the hand exit and the ceiling time", (t) => {
  const { fixture } = require("../helpers/lanes");
  const p = fixture(t, { project: { name: "x", owner: "t" } });
  fs.writeFileSync(path.join(p.dir, "gh.json"), "[]");
  const started = Date.now() - H;
  set(p, "trickster.mode", "away");
  set(p, "trickster.awayStarted", new Date(started).toISOString());
  const runs = { approve:cli(p, ["approve", "A"], p.wt), restart: cli(p, ["dashboard", "--restart", "--port", "0"]) };
  for (const [name, run] of Object.entries(runs)) {
    const out = run.stdout + run.stderr;
    assert.notEqual(run.status, 0, name);
    assert.match(out, /"back", "stop away" or "normal mode"/, name);
    assert.match(out, /git config --unset trickster\.mode/, name);
    assert.ok(out.includes(at(started + 24 * H)), `${name}: the ceiling time ${at(started + 24 * H)} in ${out}`);
    assert.doesNotMatch(out, /any message/i, name);
  }
});

test("value 5: a payload with no prompt or a non-string one keeps Away; back, stop away and normal mode still end it", (t) => {
  const p = owned(t);
  const until = new Date(Date.now() + H).toISOString();
  const away = () => { set(p, "trickster.mode", "away"); set(p, "trickster.awayUntil", until); };
  assert.equal(lib("away-back").stillAway(undefined), true);
  assert.equal(lib("away-back").stillAway({ not: "a string" }), true);
  for (const input of [{}, { prompt: 42 }, { prompt: { text: "back" } }, { prompt: ["back"] }, { prompt: null }]) {
    away();
    assert.equal(hook("guided-collab", p, { hook_event_name: "UserPromptSubmit", ...input }).status, 0);
    assert.equal(get(p, "trickster.mode"), "away", JSON.stringify(input));
  }
  for (const text of ["back", "stop away", "normal mode"]) {
    away();
    const run = hook("guided-collab", p, { hook_event_name: "UserPromptSubmit", prompt: text });
    assert.equal(get(p, "trickster.mode"), null, text);
    assert.match(contextOf(run), /"back", "stop away" or "normal mode"/, `${text}: BACK_CONTEXT names the three phrases`);
    assert.doesNotMatch(contextOf(run), /any message ends it/, text);
  }
});

test("value 6: session start says Away is on since the parsed time, prints no time for an unreadable one, and nothing after Away", (t) => {
  const p = owned(t);
  saveCopy(p.main);
  dashboardStartOff(p.main); // the welcome hook would start a real dashboard (#259)
  fs.writeFileSync(path.join(p.dir, "gh.json"), "[]");
  const welcome = () => contextOf(hook("welcome", p, {}));
  const started = Date.now() - H;
  set(p, "trickster.mode", "away");
  set(p, "trickster.awayStarted", new Date(started).toISOString());
  const time = new Date(started).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  assert.ok(welcome().includes(`Away is on since ${time}: say back to end it`));
  set(p, "trickster.awayUntil", new Date(Date.now() + H).toISOString());
  set(p, "trickster.awayStarted", "<b>garbage</b>");
  const text = welcome();
  assert.match(text, /Away is on: say back to end it/);
  assert.doesNotMatch(text, /garbage|<b>/, "never the raw config text");
  p.git("config", "--local", "--unset", "trickster.mode");
  assert.doesNotMatch(welcome(), /Away is on/);
});
