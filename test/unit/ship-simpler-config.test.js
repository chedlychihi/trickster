// #1483 (docs/specs/ship-simpler.md, "Projects that still hold a removed key"): a config, a clone's settings and
// .claude/settings.json from before the merge train, the choices and story branches went: read as they are, cleaned once
// by update. Lasting (owner rule #869): every test here.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { project, minimalConfig, DEV_CHANNEL, ROOT } = require("../helpers/project");
const { sourceRepo } = require("../helpers/source");
const { parseConfig } = require("../../scripts/lib/config");
const Settings = require("../../scripts/lib/settings");

const MERGE = { trainMax: 3, trainWaitMinutes: 5, trainRebuilds: 1, syncMax: 2, syncScope: "all", syncTimeoutSeconds: 30, behindOk: "off" };
const OLD = { merge: MERGE, work: { awayMerge: "train" }, prGate: { profiles: { quick: { proof: "local" }, standard: { proof: "train" }, strict: { proof: "ci" } } } };
const entry = (value) => ({ value, at: "2026-12-01T00:00:00.000Z", by: "owner" });
const CLONE = Object.fromEntries(Object.entries(MERGE).map(([key, value]) => [`merge.${key}`, entry(value)]));

test("a config and clone settings with every removed key are read: the keys dropped, none called bad", () => {
  const read = parseConfig(minimalConfig(OLD));
  assert.equal(read.merge, undefined);
  assert.equal(read.work.awayMerge, undefined);
  assert.deepEqual(Object.values(read.prGate.profiles).filter((one) => one?.proof !== undefined), []);
  assert.deepEqual(Settings.inspect(CLONE), { good: {}, bad: [] });
});

test("update drops every removed key and the story deny rules and says what changes; a second run changes nothing", { timeout: 300000 }, (t) => {
  const p = project(t, { config: minimalConfig({ ...DEV_CHANNEL, trickster: "0.0.0", branches: { base: "main" }, ...OLD }) });
  const config = path.join(p.wt, "trickster.config.json"), clone = path.join(p.main, ".git", "trickster", "settings.json");
  const settings = path.join(p.wt, ".claude", "settings.json");
  const stories = ["Bash", "PowerShell"].flatMap((shell) => [`${shell}(git push *story/*)`, `${shell}(git push *Story/*)`]);
  fs.mkdirSync(path.join(p.main, ".trickster"));
  fs.mkdirSync(path.dirname(clone), { recursive: true });
  fs.writeFileSync(clone, JSON.stringify({ ...CLONE, heavySlots: entry(2) }));
  fs.mkdirSync(path.dirname(settings), { recursive: true });
  fs.writeFileSync(settings, JSON.stringify({ permissions: { deny: [...stories, "Bash(rm -rf:*)"] } }));
  const src = sourceRepo(t);
  const update = () => spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), "update", "--source", src.dir], { cwd: p.wt, encoding: "utf8", windowsHide: true, timeout: 120000 });
  const said = (run) => run.stdout.split(/\r?\n/).filter((line) => line.startsWith("notice:") && /merg|proof/i.test(line)).join("\n");

  const first = update();
  assert.equal(first.status, 0, first.stdout + first.stderr);
  const repaired = JSON.parse(fs.readFileSync(config, "utf8"));
  assert.equal("merge" in repaired, false, "the emptied merge block stays in the config");
  assert.equal(repaired.work?.awayMerge, undefined);
  assert.doesNotMatch(JSON.stringify(repaired.prGate), /"proof"/);
  assert.deepEqual(JSON.parse(fs.readFileSync(clone, "utf8")), { heavySlots: entry(2) });
  const deny = JSON.parse(fs.readFileSync(settings, "utf8")).permissions.deny;
  assert.deepEqual(deny.filter((rule) => /story\//i.test(rule)), []);
  assert.ok(deny.includes("Bash(rm -rf:*)"), "the project's own deny rule is kept");
  for (const word of [/awayMerge/, /autoMerge/, /behind/i, /proof/, /trainMax/]) assert.match(said(first), word);

  const bytes = () => [config, clone, settings].map((file) => fs.readFileSync(file, "utf8"));
  const after = bytes(), second = update();
  assert.equal(second.status, 0, second.stdout + second.stderr);
  assert.deepEqual(bytes(), after);
  assert.doesNotMatch(said(second), /awayMerge|behindOk|proof|trainMax/);
});

test("a switch of a removed name left in the owner's file is ignored silently; another unknown name is still named", (t) => {
  const p = project(t);
  const Switches = require("../../scripts/lib/switches");
  const file = path.join(p.main, ".git", "trickster", "switches.json");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify({ behindOk: entry("off") }));
  assert.equal(Switches.get(p.main, "autoMerge").why, null);
  assert.doesNotMatch(Switches.switchLine(p.main, "autoMerge"), /unreadable/);
  fs.writeFileSync(file, JSON.stringify({ behindOk: entry("off"), nonsense: entry("on") }));
  assert.match(Switches.get(p.main, "autoMerge").why, /unknown switch "nonsense"/);
});
