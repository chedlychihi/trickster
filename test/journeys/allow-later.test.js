// Journey allow later (#383, docs/specs/allow-later.md): `trickster setup --allow` with no version writes every rule of
// trickster's allow list not yet in .claude/settings.json permissions.allow, never removing an ask or deny rule;
// `trickster doctor` names the missing rules once as a hint and writes nothing; every setup asks the owner before a
// `trickster setup`; a linked .claude folder is never written through. Temp projects with a private HOME (helper).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { project, minimalConfig, DEV_CHANNEL, ROOT } = require("../helpers/project");
const { ALLOW, ASK, prepareSettings } = require("../../scripts/install/plugin-settings");

const cli = (cwd, args) => spawnSync(process.execPath, [path.join(ROOT, "bin", "trickster.js"), ...args], { cwd, encoding: "utf8", windowsHide: true, timeout: 60000 });
/** A trickster project; `settings`: the settings.json text or object (none: no file); p.write replaces the file */
function make(t, settings) {
  const p = project(t, { config: minimalConfig({ ...DEV_CHANNEL }) });
  p.settings = path.join(p.main, ".claude", "settings.json");
  p.write = (value) => {
    fs.mkdirSync(path.dirname(p.settings), { recursive: true });
    fs.writeFileSync(p.settings, typeof value === "string" ? value : JSON.stringify(value));
  };
  if (settings !== undefined) p.write(settings);
  return p;
}
const allowOf = (p) => JSON.parse(fs.readFileSync(p.settings, "utf8")).permissions.allow;
const stamp = (file) => ({ bytes: fs.readFileSync(file).toString("base64"), mtime: fs.statSync(file).mtimeMs });
const times = (text, rule) => text.split(rule).length - 1;
const SETUP_ASK = ["Bash(trickster setup *)", "Bash(trickster.cmd setup *)", "PowerShell(trickster setup *)", "PowerShell(trickster.cmd setup *)",
  "Bash(node *trickster* setup*)", "PowerShell(node *trickster* setup*)"];

test("setup --allow with no version writes every allow rule not yet allowed, after the owner's own", (t) => {
  const p = make(t, { permissions: { allow: ["Read", ALLOW[1]] } });
  const ran = cli(p.main, ["setup", "--allow"]);
  assert.equal(ran.status, 0, ran.stdout + ran.stderr);
  assert.deepEqual(allowOf(p), ["Read", ALLOW[1], ...ALLOW.filter((rule) => rule !== ALLOW[1])]);
});

test("setup --allow never removes an ask or deny rule and names the allow rules they override", (t) => {
  const p = make(t, { permissions: { ask: ["Bash(git status *)", "Bash(rm:*)"], deny: ["Bash(git branch --list)", "Bash(curl:*)"] } });
  const ran = cli(p.main, ["setup", "--allow"]);
  assert.equal(ran.status, 0, ran.stdout + ran.stderr);
  const { permissions } = JSON.parse(fs.readFileSync(p.settings, "utf8"));
  assert.deepEqual(permissions.ask.slice(0, 2), ["Bash(git status *)", "Bash(rm:*)"]);
  assert.deepEqual(permissions.deny.slice(0, 2), ["Bash(git branch --list)", "Bash(curl:*)"]);
  const overridden = ran.stdout.split(/\r?\n/).find((line) => /overrid/i.test(line)) ?? "";
  assert.ok(overridden.includes("Bash(git branch --list)") && overridden.includes("Bash(git status *)"), `names the overridden rules: ${ran.stdout}`);
});

test("a second setup --allow writes nothing and says there is nothing new to allow", (t) => {
  const p = make(t, { permissions: { allow: ["Read"] } });
  assert.equal(cli(p.main, ["setup", "--allow"]).status, 0);
  const before = stamp(p.settings);
  const again = cli(p.main, ["setup", "--allow"]);
  assert.equal(again.status, 0, again.stdout + again.stderr);
  assert.match(again.stdout, /nothing new to allow/);
  assert.deepEqual(stamp(p.settings), before);
});

test("setup --allow reads a settings file that starts with a BOM", (t) => {
  const p = make(t, `﻿${JSON.stringify({ permissions: { allow: ["Read"] } })}`);
  const ran = cli(p.main, ["setup", "--allow"]);
  assert.equal(ran.status, 0, ran.stdout + ran.stderr);
  assert.deepEqual(allowOf(p), ["Read", ...ALLOW]);
});

test("setup --allow refuses broken settings and writes nothing", (t) => {
  const p = make(t);
  for (const text of ["{ not json", "[]", JSON.stringify({ permissions: { allow: "Read" } })]) {
    p.write(text);
    const ran = cli(p.main, ["setup", "--allow"]);
    assert.equal(ran.status, 1, `${text}: ${ran.stdout}`);
    assert.match(ran.stderr, /settings\.json/, text);
    assert.equal(fs.readFileSync(p.settings, "utf8"), text);
  }
});

test("setup --allow with a wrong argument is a usage error and writes nothing", (t) => {
  const p = make(t, { permissions: { allow: ["Read"] } });
  const before = stamp(p.settings);
  for (const args of [["--allow", "0.0.0", "x"], ["--allow=1"], ["--allow", "../x"]]) {
    const ran = cli(p.main, ["setup", ...args]);
    assert.equal(ran.status, 1, args.join(" "));
    assert.deepEqual(stamp(p.settings), before, args.join(" "));
  }
});

test("setup --allow never reads or writes settings.local.json", (t) => {
  const p = make(t, { permissions: { allow: ["Read"] } });
  const local = path.join(p.main, ".claude", "settings.local.json");
  fs.writeFileSync(local, "{ not json");
  const ran = cli(p.main, ["setup", "--allow"]);
  assert.equal(ran.status, 0, ran.stdout + ran.stderr);
  assert.equal(fs.readFileSync(local, "utf8"), "{ not json");
});

test("setup --allow refuses a .claude folder that is a junction and leaves the folder it points to unchanged", (t) => {
  const p = make(t);
  const outside = path.join(p.dir, "home é", ".claude");
  fs.mkdirSync(outside, { recursive: true });
  fs.writeFileSync(path.join(outside, "settings.json"), JSON.stringify({ permissions: { allow: ["Read"] } }));
  const before = stamp(path.join(outside, "settings.json"));
  fs.symlinkSync(outside, path.join(p.main, ".claude"), "junction");
  const ran = cli(p.main, ["setup", "--allow"]);
  assert.equal(ran.status, 1, ran.stdout + ran.stderr);
  assert.match(ran.stderr, /\.claude/);
  assert.deepEqual(stamp(path.join(outside, "settings.json")), before);
  assert.deepEqual(fs.readdirSync(outside), ["settings.json"], "no temp file left behind");
});

test("writeJson refuses to write through a .claude folder that is a link", (t) => {
  const p = make(t);
  const outside = path.join(p.dir, "outside é");
  fs.mkdirSync(outside);
  fs.symlinkSync(outside, path.join(p.main, ".claude"), "junction");
  const { writeJson } = require("../../scripts/lib/artifacts");
  assert.throws(() => writeJson(path.join(p.main, ".claude", "settings.json"), { permissions: {} }), /\.claude/);
  assert.deepEqual(fs.readdirSync(outside), []);
});

// E2 (owner's ruling): a settings.json that is itself a link is refused, never replaced or written through. A file
// symlink needs Developer Mode on Windows; without it a junction named settings.json is the link.
test("writeJson refuses a .claude/settings.json that is itself a link", (t) => {
  const p = make(t);
  const outside = path.join(p.dir, "outside é");
  fs.mkdirSync(outside);
  const real = path.join(outside, "settings.json");
  fs.writeFileSync(real, "{}");
  const link = path.join(p.main, ".claude", "settings.json");
  fs.mkdirSync(path.dirname(link));
  try { fs.symlinkSync(real, link, "file"); } catch (error) {
    if (error.code !== "EPERM") throw error;
    fs.symlinkSync(outside, link, "junction");
  }
  const { writeJson } = require("../../scripts/lib/artifacts");
  assert.throws(() => writeJson(link, { permissions: {} }), /settings\.json is a link/);
  assert.equal(fs.lstatSync(link).isSymbolicLink(), true, "the link is not replaced");
  assert.equal(fs.readFileSync(real, "utf8"), "{}");
  assert.deepEqual(fs.readdirSync(path.dirname(link)), ["settings.json"], "no temp file left behind");
});

test("every settings write asks the owner before trickster setup, also after the owner removed the rule", (t) => {
  const p = make(t);
  prepareSettings(p.main)();
  const asked = () => JSON.parse(fs.readFileSync(p.settings, "utf8")).permissions.ask;
  for (const rule of SETUP_ASK) assert.ok(ASK.includes(rule) && asked().includes(rule), rule);
  p.write({ permissions: { ask: [] } });
  prepareSettings(p.main)();
  for (const rule of SETUP_ASK) assert.ok(asked().includes(rule), `written again: ${rule}`);
});

test("doctor names each missing allow rule once, as a hint, and writes nothing", (t) => {
  const p = make(t, { permissions: { allow: [ALLOW[1]] } });
  const before = stamp(p.settings);
  const ran = cli(p.main, ["doctor"]);
  assert.match(ran.stdout, /^hint: .*trickster setup --allow/m, ran.stdout + ran.stderr);
  for (const rule of ALLOW.filter((one) => one !== ALLOW[1])) assert.equal(times(ran.stdout, rule), 1, rule);
  assert.equal(times(ran.stdout, ALLOW[1]), 0, "an allowed rule is not named");
  assert.deepEqual(stamp(p.settings), before);
});

test("doctor without a settings file names every rule and creates no file", (t) => {
  const p = make(t);
  const ran = cli(p.main, ["doctor"]);
  for (const rule of ALLOW) assert.equal(times(ran.stdout, rule), 1, rule);
  assert.equal(fs.existsSync(path.join(p.main, ".claude")), false);
});

test("doctor with malformed settings gives a hint naming the file and does not throw", (t) => {
  const p = make(t, "{ not json");
  const ran = cli(p.main, ["doctor"]);
  assert.match(ran.stdout, /^hint: .*settings\.json/m, ran.stdout + ran.stderr);
  assert.doesNotMatch(ran.stdout + ran.stderr, /\n\s+at /, "no stack trace");
  assert.equal(fs.readFileSync(p.settings, "utf8"), "{ not json");
});

test("no hook, skill, agent or rule runs setup --allow on its own: only the update skill names it, for the owner's yes", () => {
  const found = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(file);
      else if (/setup --allow/.test(fs.readFileSync(file, "utf8"))) found.push(path.relative(ROOT, file).replace(/\\/g, "/"));
    }
  };
  for (const dir of ["skills", "agents", "rules", "hooks", path.join("scripts", "hooks")]) walk(path.join(ROOT, dir));
  assert.deepEqual(found, ["skills/update/SKILL.md"]);
});
