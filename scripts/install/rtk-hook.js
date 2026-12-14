// rtk's hook entry in Claude's user settings, rtk's own config and trickster's record (#908, docs/specs/only-rtk.md values 5, 6, 8;
// Build rules c, d, e). Tests: test/journeys/rtk-setup*.test.js. `hookCommand` is the one place that says WHAT the entry runs
// (value 6, rule j: a later step of ours between Claude Code and rtk changes it, and `hookNames`, here only).
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { writeJson, writeText } = require("../lib/artifacts");

const forward = (file) => file.replace(/\\/g, "/");
const sha256 = (text) => crypto.createHash("sha256").update(text).digest("hex");
const quote = (text) => `'${text.replace(/'/g, "'\\''")}'`; // for sh, the shell Claude runs a hook with: a $ or an apostrophe in a user name
const TIMEOUT = 10;
const SAMPLE = ["git status", "rtk git status"]; // rule c: the exact file must rewrite this before an entry is written
const EXCLUDED = ["git diff", "git show", "git log -p", "git format-patch", "gh pr diff", "gh api"]; // value 6: a reviewer sees every line

/** What the hook entry runs: the safety step (a copy in ~/.trickster/bin) with the rtk program as its one argument */
const hookCommand = (program, step) => `node ${quote(forward(step))} ${quote(forward(program))}`;
/** Copies the safety step into `dir` (temp name, then rename) unless the copy is already the same; returns the copy's path */
function copyStep(dir) {
  const from = path.join(__dirname, "rtk-step.js"), to = path.join(dir, "rtk-step.js");
  if (!fs.existsSync(to) || !fs.readFileSync(from).equals(fs.readFileSync(to))) {
    fs.mkdirSync(dir, { recursive: true });
    fs.copyFileSync(from, `${to}.${process.pid}.tmp`);
    fs.renameSync(`${to}.${process.pid}.tmp`, to);
  }
  return to;
}
/** true when `command` (an entry the user may have changed) still runs this program */
const hookNames = (command, program) => command.includes(quote(forward(program)));
/** an entry that names rtk's hook (value 5): `rtk hook`, `rtk-rewrite`, by any path */
const namesRtk = (command) => /(^|[\s'"/\\])rtk(\.exe)?['"]?\s+hook\b|rtk-rewrite|rtk-step\.js/i.test(String(command));

/** The parsed settings file; {} when it is not there; an unreadable one throws a line naming it (it is never moved aside) */
function readSettings(file) {
  let text;
  try { text = fs.readFileSync(file, "utf8"); } catch (error) {
    if (error.code === "ENOENT") return {};
    throw new Error(`${file} cannot be read (${error.code}): left as it is`);
  }
  try {
    const json = JSON.parse(text.replace(/^﻿/, ""));
    if (json === null || typeof json !== "object" || Array.isArray(json)) throw new Error("not an object");
    return json;
  } catch (error) { throw new Error(`${file} does not parse (${String(error.message).split("\n")[0]}): left as it is`); }
}

/** rtk's own hook (value 5): exactly `rtk hook claude`, bare, `rtk.exe` or a path to it, quoted or not; nothing after it */
const OWN = /^\s*(?:(["'])(?:[^"']*[\\/])?rtk(?:\.exe)?\1|(?:\S*[\\/])?rtk(?:\.exe)?)\s+hook\s+claude\s*$/i;
const ownHook = (command) => OWN.test(String(command));
const entriesOf = (settings) => (Array.isArray(settings.hooks?.PreToolUse) ? settings.hooks.PreToolUse : []);
const commandsOf = (settings) => entriesOf(settings).flatMap((entry) => (Array.isArray(entry?.hooks) ? entry.hooks : []).map((hook) => hook?.command)).filter((one) => typeof one === "string");

/** Adds our entry once; true when written */
function addEntry(file, command) {
  const settings = readSettings(file);
  if (commandsOf(settings).includes(command)) return false;
  settings.hooks = { ...settings.hooks, PreToolUse: [...entriesOf(settings), { matcher: "Bash", hooks: [{ type: "command", command, timeout: TIMEOUT }] }] };
  writeJson(file, settings);
  return true;
}

/** The settings without the hooks `drop(hook, entry)` names: an entry left empty goes, other hooks of an entry stay */
function withoutHooks(settings, drop) {
  const kept = entriesOf(settings).flatMap((entry) => {
    const all = Array.isArray(entry?.hooks) ? entry.hooks : [], rest = all.filter((hook) => !drop(hook, entry));
    return rest.length === all.length ? [entry] : rest.length ? [{ ...entry, hooks: rest }] : [];
  });
  const hooks = { ...settings.hooks, PreToolUse: kept };
  if (!kept.length) delete hooks.PreToolUse;
  if (Object.keys(hooks).length) settings.hooks = hooks; else delete settings.hooks;
  return settings;
}
/** Takes our entry out: "removed" | "gone" | "changed" (an entry still names the program: left). With `old` ({ command, timeout }, the rtk own hook
 * we replaced) the old command and timeout go back into the same hook instead: "restored" */
function takeEntry(file, command, program, old) {
  const settings = readSettings(file);
  if (!commandsOf(settings).includes(command)) return commandsOf(settings).some((one) => hookNames(one, program)) ? "changed" : "gone";
  if (old && ownHook(old.command)) { // only rtk's own hook is written back: a changed record puts nothing else into the settings
    for (const hook of entriesOf(settings).flatMap((entry) => (Array.isArray(entry?.hooks) ? entry.hooks : []))) {
      if (hook?.command !== command) continue;
      hook.command = old.command;
      if (old.timeout === null || old.timeout === undefined) delete hook.timeout; else hook.timeout = old.timeout;
    }
    writeJson(file, settings);
    return "restored";
  }
  writeJson(file, withoutHooks(settings, (hook) => hook?.command === command));
  return "removed";
}

const hasCommand = (file, command) => commandsOf(readSettings(file)).includes(command);
const ownHooks = (settings) => entriesOf(settings).filter((entry) => entry?.matcher === "Bash").flatMap((entry) => (Array.isArray(entry.hooks) ? entry.hooks : [])).filter((hook) => ownHook(hook?.command));
/** { command, timeout } of the first rtk own hook in a Bash entry of `file` (value 5, rule k); null when there is none */
function findOwn(file) {
  const hook = ownHooks(readSettings(file))[0];
  return hook ? { command: hook.command, timeout: hook.timeout ?? null } : null;
}
/** Replaces the first rtk own hook in place (only its command, and our timeout; other hooks of the entry stay); true when written */
function swapOwn(file, command) {
  const settings = readSettings(file), hook = ownHooks(settings)[0];
  if (!hook) return false;
  Object.assign(hook, { command, timeout: TIMEOUT });
  writeJson(file, withoutHooks(settings, (other, entry) => other !== hook && entry?.matcher === "Bash" && ownHook(other?.command))); // no second hook rewrites past the rules
  return true;
}
/** Takes every rtk own hook out (`rtk init` added it again beside ours); true when written */
function dropOwn(file) {
  const settings = readSettings(file);
  if (!ownHooks(settings).length) return false;
  writeJson(file, withoutHooks(settings, (hook, entry) => entry?.matcher === "Bash" && ownHook(hook?.command)));
  return true;
}

/** The Claude settings files that hold an rtk hook of someone else's: [{ file, command }]; in `swapFile` rtk's own hook of a Bash entry is ours to replace */
function foreignHooks(files, record, swapFile) {
  const found = [];
  for (const file of files) {
    let settings;
    try { settings = readSettings(file); } catch { continue; } // only the file we write must parse; the others are only read
    const swappable = file === swapFile ? new Set(ownHooks(settings)) : new Set(); // by hook, not by text: the same command under another matcher is not ours to replace
    for (const entry of entriesOf(settings)) {
      for (const hook of Array.isArray(entry?.hooks) ? entry.hooks : []) {
        const command = hook?.command;
        if (typeof command === "string" && namesRtk(command) && !swappable.has(hook) && !(record?.hooks || []).some((one) => one.file === file && one.command === command)) found.push({ file, command });
      }
    }
  }
  return found;
}

/** rtk's own config.toml (dirs::config_dir()/rtk): APPDATA, the home's Application Support, XDG_CONFIG_HOME or ~/.config */
function rtkConfigFile({ home, env = process.env, platform = process.platform }) {
  const base = platform === "win32" ? (env.APPDATA || path.join(home, "AppData", "Roaming"))
    : platform === "darwin" ? path.join(home, "Library", "Application Support") : (env.XDG_CONFIG_HOME || path.join(home, ".config"));
  return path.join(base, "rtk", "config.toml");
}
const configText = () => `[hooks]\nexclude_commands = [${EXCLUDED.map((name) => `"${name}"`).join(", ")}]\n`;

/** Writes rtk's config only when there is none; returns { config } for the record, or { missing } (the names a user's config lacks) */
function ensureConfig(file) {
  if (!fs.existsSync(file)) { const text = configText(); writeText(file, text); return { config: { file, sha256: sha256(text) } }; }
  const text = fs.readFileSync(file, "utf8");
  return { missing: EXCLUDED.filter((name) => !text.includes(`"${name}"`)) };
}
const fileSha = (file) => sha256(fs.readFileSync(file, "utf8"));

/** On an update: the step's copy is replaced by this version's when the record names it at the path computed here and the bytes differ;
 * never creates one. Throws on a failure (the caller prints one notice line). True when it copied */
function refreshStep({ home = require("node:os").homedir() } = {}) {
  const record = readRecord(home), dir = path.join(home, ".trickster", "bin"), copy = path.join(dir, "rtk-step.js");
  if (!record?.step || path.resolve(record.step).toLowerCase() !== path.resolve(copy).toLowerCase() || !fs.existsSync(copy)) return false;
  const before = fs.readFileSync(copy);
  copyStep(dir);
  return !before.equals(fs.readFileSync(copy));
}

const recordFile = (home) => path.join(home, ".trickster", "rtk.json");
/** The record of what trickster wrote; null when none; an unreadable one throws a line naming it */
function readRecord(home) {
  const file = recordFile(home);
  if (!fs.existsSync(file)) return null;
  try { return JSON.parse(fs.readFileSync(file, "utf8").replace(/^﻿/, "")); } catch { throw new Error(`${file} does not parse: remove it by hand, or restore it, then run again`); }
}
const saveRecord = (home, record) => writeJson(recordFile(home), record);

module.exports = { hookCommand, copyStep, refreshStep, ownHook, hasCommand, findOwn, swapOwn, dropOwn, hookNames, readSettings, addEntry, takeEntry, foreignHooks, rtkConfigFile, ensureConfig, fileSha, readRecord, saveRecord, recordFile, SAMPLE, forward };
