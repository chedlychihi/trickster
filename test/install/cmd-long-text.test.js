// A cut text is refused on Windows (docs/specs/long-text-on-windows.md, #1241): cmd.exe cuts a .cmd launcher's
// arguments at the first line break, so the launcher hands node its raw command line in TRICKSTER_RAW. The node part
// runs on every system; the journeys need cmd.exe and run through PowerShell, the real caller.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { project, saveCopy, PIN, ROOT, shimRunner } = require("../helpers/project");
const { listFile } = require(path.join(ROOT, "scripts", "story", "store.js"));
const shim = require(path.join(ROOT, "scripts", "install", "shim.js"));

const MESSAGE = "Nothing was saved: Windows cut this text at its first line break. Put it on one line.";
const NOT_WINDOWS = process.platform !== "win32" && "cmd.exe and its .cmd launchers exist only on Windows";
const CLI = path.join(ROOT, "bin", "trickster.js");
const LAUNCHER = path.join(ROOT, "bin", "trickster.cmd");
const RUNNER = path.join(ROOT, "scripts", "install", "shim-run.js");
const OLD_SHIM = `@echo off\r\nnode "%~dp0${shimRunner("linux")}" %*\r\n`; // what setup --shim wrote before this fix

const temp = (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "trickster é ü "));
  t.after(() => { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { /* left in temp */ } });
  return dir;
};
const env = (extra) => {
  const all = { ...process.env };
  // Node passes only one spelling of a Windows environment key to a child.
  for (const [key, value] of Object.entries(extra || {})) {
    for (const old of Object.keys(all)) if (old.toLowerCase() === key.toLowerCase()) delete all[old];
    all[key] = value;
  }
  if (!extra || !("TRICKSTER_RAW" in extra)) delete all.TRICKSTER_RAW;
  return all;
};
const node = (cwd, args, extra) => spawnSync(process.execPath, [CLI, ...args], { cwd, env: env(extra), encoding: "utf8", windowsHide: true, timeout: 60000 });

/** A project with story 1; saved() is the story list's text */
function storyProject(t) {
  const p = project(t);
  const added = node(p.wt, ["story", "add", "Cart"]);
  assert.equal(added.status, 0, added.stdout + added.stderr);
  return { ...p, saved: () => fs.readFileSync(listFile(path.join(p.main, ".trickster")), "utf8") };
}

const quoted = (text) => `'${text.replace(/'/g, "''")}'`;
/** `call` run by PowerShell in cwd, as a user or an agent types it */
function powershell(t, cwd, call) {
  const script = path.join(temp(t), "call.ps1");
  fs.writeFileSync(script, `﻿${call}\r\nexit $LASTEXITCODE\r\n`);
  return spawnSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", script], { cwd, env: env(), encoding: "utf8", windowsHide: true, timeout: 60000 });
}

function refused(ran, p, what) {
  assert.equal(ran.status, 1, `${what}: ${ran.stdout}${ran.stderr}`);
  assert.equal(ran.stdout, "", `${what}: nothing is echoed`);
  assert.equal(ran.stderr, `${MESSAGE}\n`, `${what}: only the refusal, never the raw line`);
  assert.doesNotMatch(p.saved(), /FIRSTLINE/, `${what}: something was saved`);
}

function olderPinnedProject(t) {
  const p = project(t), home = temp(t);
  const saved = path.join(home, "saved.jsonl"), log = path.join(home, "children.jsonl"), preload = path.join(home, "preload.js");
  const bin = path.join(p.main, ".trickster", "pkg", `v${PIN}`, "bin");
  fs.mkdirSync(bin, { recursive: true });
  // An older pinned CLI saves its arguments without reading or deleting the variable.
  fs.writeFileSync(path.join(bin, "trickster.js"), `require("node:fs").appendFileSync(${JSON.stringify(saved)}, JSON.stringify(process.argv.slice(2)) + "\\n");`);
  fs.writeFileSync(preload, [
    'const cp = require("node:child_process"), original = cp.spawnSync;',
    'cp.spawnSync = function (program, args, options) {',
    `require("node:fs").appendFileSync(${JSON.stringify(log)}, JSON.stringify({ program: require("node:path").basename(program), raw: "TRICKSTER_RAW" in (options?.env || process.env) }) + "\\n");`,
    'return original.call(this, program, args, options); };',
  ].join("\n"));
  const { file, dir } = shim.installShim({ home, platform: "win32", registry: { get: () => null, set: () => {} }, broadcast: () => {} });
  // An older project's refresh copies only its unchecked runner to the shared legacy name.
  fs.writeFileSync(path.join(dir, shimRunner("linux")), fs.readFileSync(RUNNER, "utf8").replace(/  const raw[\s\S]*?\r?\n  \}\r?\n/, ""));
  const extra = { NODE_OPTIONS: `${process.env.NODE_OPTIONS || ""} --require "${preload.replace(/\\/g, "/")}"` };
  return { ...p, file, runner: path.join(dir, shimRunner("win32")), extra, log,
    saved: () => fs.existsSync(saved) ? fs.readFileSync(saved, "utf8") : "",
    children: () => fs.existsSync(log) ? fs.readFileSync(log, "utf8").trim().split("\n").filter(Boolean).map(JSON.parse) : [] };
}

// ---------- through the real .cmd

const NOTE = `& ${quoted(LAUNCHER)} story note 1`;

// two tests, not one: each PowerShell call takes seconds on a busy PC
test("journey cut text: a note with LF or CRLF through trickster.cmd is refused and nothing is saved", { timeout: 120000, skip: NOT_WINDOWS }, (t) => {
  const p = storyProject(t);
  refused(powershell(t, p.wt, NOTE + ' "FIRSTLINE one`nsecond"'), p, "LF");
  refused(powershell(t, p.wt, NOTE + ' "FIRSTLINE two`r`nsecond"'), p, "CRLF");
});

test("journey cut text: a text read from a file, or followed by a flag, is refused and nothing is saved", { timeout: 120000, skip: NOT_WINDOWS }, (t) => {
  const p = storyProject(t);
  const file = path.join(temp(t), "note.txt");
  fs.writeFileSync(file, "FIRSTLINE of the file\r\nsecond line\r\n");
  refused(powershell(t, p.wt, "$text = Get-Content -Raw -Encoding UTF8 -LiteralPath " + quoted(file) + "\r\n" + NOTE + " $text"), p, "read from a file");
  refused(powershell(t, p.wt, NOTE + ' "FIRSTLINE three`nsecond" --by you'), p, "a flag after the text");
});

test("a one-line text with ! and % reaches node unchanged through trickster.cmd", { timeout: 120000, skip: NOT_WINDOWS }, (t) => {
  const p = storyProject(t);
  const text = "ONELINE 50% done! really! a^b & c";
  const ran = powershell(t, p.wt, `& ${quoted(LAUNCHER)} story note 1 ${quoted(text)}`);
  assert.equal(ran.status, 0, ran.stdout + ran.stderr);
  assert.ok(p.saved().includes(JSON.stringify(text)), p.saved());
});

test("a batch file that calls trickster.cmd is not refused", { timeout: 120000, skip: NOT_WINDOWS }, (t) => {
  const p = storyProject(t);
  const batch = path.join(temp(t), "caller.cmd");
  // chcp: the launcher's path holds whatever letters the checkout does
  fs.writeFileSync(batch, `@echo off\r\nchcp 65001 >nul\r\ncall "${LAUNCHER}" story note 1 "FROMBATCH"\r\nexit /b %errorlevel%\r\n`);
  const ran = powershell(t, p.wt, `& ${quoted(batch)}`);
  assert.equal(ran.status, 0, ran.stdout + ran.stderr);
  assert.match(p.saved(), /FROMBATCH/);
});

test("journey old shim: after the refresh the installed trickster.cmd refuses a cut text", { timeout: 120000, skip: NOT_WINDOWS }, (t) => {
  const p = storyProject(t);
  saveCopy(p.main);
  const home = temp(t);
  const registry = { get: () => null, set: () => {} };
  const { file } = shim.installShim({ home, platform: "win32", registry, broadcast: () => {} });
  fs.writeFileSync(file, OLD_SHIM);
  shim.refreshShim({ home, platform: "win32" });
  refused(powershell(t, p.wt, `& ${quoted(file)} story note 1 "FIRSTLINE\`nsecond"`), p, "refreshed shim");
});

test("an update started through the old shim rewrites the running .cmd, ends cleanly and runs once", { timeout: 120000, skip: NOT_WINDOWS }, (t) => {
  const home = temp(t);
  const dir = path.join(home, ".trickster", "bin");
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, "trickster.cmd");
  fs.writeFileSync(file, OLD_SHIM);
  // a made-up runner standing in for `trickster update`: it refreshes the shim that is running it
  fs.writeFileSync(path.join(dir, shimRunner("linux")), [
    'const fs = require("node:fs");',
    'fs.appendFileSync(require("node:path").join(__dirname, "runs.log"), "ran\\n");',
    `require(${JSON.stringify(path.join(ROOT, "scripts", "install", "shim.js"))}).refreshShim({ home: ${JSON.stringify(home)}, platform: "win32" });`,
  ].join("\n"));
  const ran = powershell(t, home, `& ${quoted(file)} update`);
  assert.notEqual(fs.readFileSync(file, "utf8"), OLD_SHIM, "the running .cmd was rewritten");
  assert.equal(ran.status, 0, ran.stdout + ran.stderr);
  assert.equal(`${ran.stdout}${ran.stderr}`.trim(), "", "cmd ran nothing from the new text after node returned");
  assert.equal(fs.readFileSync(path.join(dir, "runs.log"), "utf8"), "ran\n");
});

test("bare trickster refuses a cut text through cmd /c and Node shell: true", { timeout: 120000, skip: NOT_WINDOWS }, (t) => {
  const p = storyProject(t);
  const options = { cwd: p.wt, env: env({ PATH: `${path.dirname(LAUNCHER)};${process.env.PATH}` }), encoding: "utf8", windowsHide: true, timeout: 60000 };
  const call = 'trickster story note 1 "FIRSTLINE\nsecond"';
  refused(spawnSync(process.env.ComSpec || "cmd.exe", ["/d", "/s", "/c", call], { ...options, windowsVerbatimArguments: true }), p, "cmd /c");
  refused(spawnSync(call, { ...options, shell: true }), p, "shell: true");
});

test("the installed launcher survives an older runner refresh and refuses LF and CRLF before any child runs", { timeout: 120000, skip: NOT_WINDOWS }, (t) => {
  const p = olderPinnedProject(t);
  const options = { cwd: p.wt, env: env({ ...p.extra, PATH: `${path.dirname(p.file)};${process.env.PATH}` }), encoding: "utf8", windowsHide: true, timeout: 60000, shell: true };
  for (const text of ["FIRSTLINE\nsecond", "FIRSTLINE\r\nsecond"]) {
    refused(spawnSync(`"${p.file}" note "${text}"`, options), p, "older pinned copy");
    assert.deepEqual(p.children(), [], "no child, including git, may start for a cut text");
  }
  const ran = spawnSync('trickster note "ONELINE"', options);
  assert.equal(ran.status, 0, ran.stdout + ran.stderr);
  assert.match(p.saved(), /ONELINE/);
  assert.equal(p.children().length, 2, "git and the older pinned copy ran");
  assert.ok(p.children().every((child) => !child.raw), JSON.stringify(p.children()));
});

// ---------- the node part, on every system

const raw = (launcher, text) => `C:\\WINDOWS\\system32\\cmd.exe /c ""${launcher}" story note 1 "${text}""`;
const SHIM_PATH = "C:\\Users\\é ü\\.trickster\\bin\\trickster.cmd";
const RAW_LINES = [["LF", raw(SHIM_PATH, "FIRSTLINE\nsecond")], ["CRLF", raw(SHIM_PATH, "FIRSTLINE\r\nsecond")],
  ["bare name", 'cmd /c trickster note "FIRSTLINE\nsecond"'], ["bare path", raw(SHIM_PATH.slice(0, -4), "FIRSTLINE\nsecond")],
  ...["cd x&&trickster", "x|trickster", "(trickster", "@trickster", "C:\\x\\trickster.cmd", "C:/x/trickster"].map((name) => [name, `cmd /c ${name} note "FIRSTLINE\nsecond"`])];
const OTHER_NAMES = ["my-trickster", "x.trickster", "tricksters", "my-trickster.cmd", "trickster-helper", "trickster.cmd.bak", "tricksterish", "trickster.js"];

test("node refuses a call whose raw command line holds a line break and names the launcher", { timeout: 120000 }, (t) => {
  const p = storyProject(t);
  for (const [what, value] of RAW_LINES) {
    refused(node(p.wt, ["story", "note", "1", "FIRSTLINE"], { TRICKSTER_RAW: value }), p, what);
  }
});

test("node runs the command when TRICKSTER_RAW is empty, unset, one line, or another program's line", { timeout: 120000 }, (t) => {
  const p = storyProject(t);
  for (const [word, extra] of [
    ["EMPTY", { TRICKSTER_RAW: "" }],
    ["UNSET", undefined],
    ["SINGLE", { TRICKSTER_RAW: raw(SHIM_PATH, "SINGLE") }],
    ["OTHER", { TRICKSTER_RAW: "cmd.exe /c build.cmd \"a\nb\"" }],
    ...OTHER_NAMES.map((name, i) =>
      [`LONGER${i}`, { TRICKSTER_RAW: raw(`C:\\tools\\${name}`, "elsewhere\nsecond") }]),
  ]) {
    const ran = node(p.wt, ["story", "note", "1", word], extra);
    assert.equal(ran.status, 0, `${word}: ${ran.stdout}${ran.stderr}`);
    assert.match(p.saved(), new RegExp(word));
  }
});

test("node deletes TRICKSTER_RAW before any child starts", { timeout: 120000 }, (t) => {
  const dir = temp(t);
  const log = path.join(dir, "seen.log");
  const preload = path.join(dir, "preload.js");
  // every node process of the call notes the variable it was started with
  fs.writeFileSync(preload, `require("node:fs").appendFileSync(${JSON.stringify(log)}, require("node:path").basename(process.argv[1]) + " " + ("TRICKSTER_RAW" in process.env) + "\\n");\n`);
  const p = project(t);
  const ran = node(p.wt, ["hook", "no-python"], { TRICKSTER_RAW: raw(SHIM_PATH, "x"), NODE_OPTIONS: `--require "${preload.replace(/\\/g, "/")}"` });
  assert.equal(ran.status, 0, ran.stdout + ran.stderr);
  const seen = fs.readFileSync(log, "utf8");
  assert.match(seen, /^no-python\.js false$/m, seen);
});

test("the standalone runner and CLI keep the same first check in main", { timeout: 120000 }, () => {
  const check = (file) => {
    const found = /function main\([^)]*\) \{\r?\n(  const raw[\s\S]*?\r?\n  \})/.exec(fs.readFileSync(file, "utf8"));
    assert.ok(found, `${file}: main must read and delete TRICKSTER_RAW first`);
    return found[1].replace(/\r\n/g, "\n");
  };
  assert.equal(check(RUNNER), check(CLI));
});

test("the copied runner clears raw lines before git and an older pinned copy, and refuses before project lookup", { timeout: 120000 }, (t) => {
  const p = olderPinnedProject(t);
  for (const value of [undefined, "", raw(SHIM_PATH, "ONELINE"), ...OTHER_NAMES.map((name) => raw(name, "elsewhere\nsecond"))]) {
    const extra = value === undefined ? p.extra : { ...p.extra, TRICKSTER_RAW: value };
    const ran = spawnSync(process.execPath, [p.runner, "note", "ONELINE"], { cwd: p.wt, env: env(extra), encoding: "utf8", windowsHide: true, timeout: 60000 });
    assert.equal(ran.status, 0, ran.stdout + ran.stderr);
    assert.equal(p.children().length, 2, "git and the older pinned copy ran");
    assert.ok(p.children().every((child) => !child.raw), JSON.stringify(p.children()));
    fs.writeFileSync(p.log, "");
  }
  for (const [what, value] of RAW_LINES) {
    const ran = spawnSync(process.execPath, [p.runner, "note", "FIRSTLINE"], { cwd: path.parse(p.main).root, env: env({ ...p.extra, TRICKSTER_RAW: value }), encoding: "utf8", windowsHide: true, timeout: 60000 });
    refused(ran, p, `before project lookup: ${what}`);
    assert.deepEqual(p.children(), []);
  }
});

test("shimNote flags an installed trickster.cmd written by an older version", { timeout: 120000 }, (t) => {
  const home = temp(t);
  const { file } = shim.installShim({ home, platform: "win32", registry: { get: () => null, set: () => {} }, broadcast: () => {} });
  assert.equal(shim.shimNote({ home, platform: "win32" }), null, "a fresh shim has no note");
  fs.writeFileSync(file, OLD_SHIM);
  assert.match(String(shim.shimNote({ home, platform: "win32" })), /trickster setup --shim/);
});
