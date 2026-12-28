// #1438 (docs/specs/dead-zones.md, journey removed-parts): update drops the removed keys `traps` and `agents.tracker` from
// the config and the clone's settings, old facts stay readable, and session start runs no `story orchestrate`.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { project, minimalConfig, saveCopy, dashboardStartOff, DEV_CHANNEL, ROOT } = require("../helpers/project");
const { sourceRepo } = require("../helpers/source");

test("update drops `traps` and `agents.tracker` from the config and the clone's settings, says so once; a second run changes nothing", { timeout: 300000 }, (t) => {
  const p = project(t, { config: minimalConfig({ ...DEV_CHANNEL, trickster: "0.0.0", branches: { base: "main" }, traps: { file: "docs/traps.md" },
    work: { profiles: { normal: { agents: { tracker: { model: "haiku" }, builder: { model: "opus" } } } } } }) });
  const config = path.join(p.wt, "trickster.config.json"), clone = path.join(p.main, ".git", "trickster", "settings.json");
  const entry = (value) => ({ value, at: "2026-12-01T00:00:00.000Z", by: "owner" });
  fs.mkdirSync(path.join(p.main, ".trickster"));
  fs.mkdirSync(path.dirname(clone), { recursive: true });
  fs.writeFileSync(clone, JSON.stringify({ "work.profiles.normal.agents.tracker.model": entry("sonnet"), heavySlots: entry(2) }));
  const src = sourceRepo(t);
  const update = () => spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "update", "--source", src.dir], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 120000 });
  const said = (run) => run.stdout.split(/\r?\n/).filter((line) => /\btraps\b|\btracker\b/.test(line));

  const first = update();
  assert.equal(first.status, 0, first.stdout + first.stderr);
  const repaired = JSON.parse(fs.readFileSync(config, "utf8"));
  assert.equal("traps" in repaired, false, "traps stays in the config");
  assert.deepEqual(repaired.work.profiles.normal.agents, { builder: { model: "opus" } });
  assert.deepEqual(JSON.parse(fs.readFileSync(clone, "utf8")), { heavySlots: entry(2) });
  assert.match(said(first).join("\n"), /traps/);
  assert.match(said(first).join("\n"), /tracker/);

  const bytes = [fs.readFileSync(config), fs.readFileSync(clone)];
  const second = update();
  assert.equal(second.status, 0, second.stdout + second.stderr);
  assert.deepEqual([fs.readFileSync(config), fs.readFileSync(clone)], bytes);
  assert.deepEqual(said(second), []);
});

test("an old config that still holds the removed keys is read, not refused", () => {
  const { parseConfig } = require("../../scripts/lib/config");
  const read = parseConfig(minimalConfig({ traps: { file: "docs/traps.md" }, work: { profiles: { normal: { agents: { tracker: { model: "haiku" } } } } } }));
  assert.equal(read.traps, undefined);
  assert.equal(read.work.profiles.normal.agents?.tracker, undefined);
});

// The kinds stay (spec "Stays"): this guards old logs, so it passes before the change too
test("a facts log with `cloud-done` and `first-use` reads with no warning", { timeout: 120000 }, (t) => {
  const p = project(t);
  const file = path.join(p.dir, "facts.jsonl");
  const fact = (kind, data) => JSON.stringify({ ts: "2026-12-01T00:00:00.000Z", story: "a-1", kind, by: "t", data });
  fs.writeFileSync(file, `${fact("cloud-done", { branch: "feature/a-1-x", sha: "a".repeat(40) })}\n${fact("first-use", { value: "waiting" })}\n`);
  const read = require("../../scripts/story/facts").readFacts(file);
  assert.deepEqual(read.facts.map((one) => one.kind), ["cloud-done", "first-use"]);
  assert.deepEqual(read.warnings, []);
});

test("session start shows the view and runs no `story orchestrate`", { timeout: 120000 }, (t) => {
  const p = project(t);
  saveCopy(p.main);
  dashboardStartOff(p.main); // the welcome hook would start a real dashboard (#259)
  const added = spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "story", "add", "Ship the readers"], { cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 60000 });
  assert.equal(added.status, 0, added.stderr);
  const log = path.join(p.dir, "probe argv.txt"), preload = path.join(p.dir, "preload é.js");
  fs.writeFileSync(preload, `if (process.argv.includes("orchestrate")) require("node:fs").appendFileSync(${JSON.stringify(log)}, process.argv.slice(2).join(" ") + "\\n");\n`);
  const run = spawnSync(process.execPath, [path.join(ROOT, "scripts", "hooks", "welcome.js")], { cwd: p.main, encoding: "utf8", windowsHide: true, timeout: 60000,
    input: JSON.stringify({ cwd: p.main, source: "startup" }),
    env: { ...process.env, CLAUDE_PROJECT_DIR: p.main, TRICKSTER_LOAD_FACTOR: "3", NODE_OPTIONS: `${process.env.NODE_OPTIONS || ""} --require "${preload.replace(/\\/g, "/")}"` } });
  assert.equal(run.status, 0, run.stderr);
  assert.match(JSON.parse(run.stdout).hookSpecificOutput.additionalContext, /## Needs you/);
  assert.equal(fs.existsSync(log), false, "a `story orchestrate` ran at session start");
});
