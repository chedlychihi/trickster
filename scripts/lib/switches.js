// Per-clone owner switches (#749): one table, one state file in the trust folder
// (<git dir>/trickster/switches.json = { <name>: { value, at, by } }), written only by `trickster switch`. The CLI, the ask
// rules, the guards, the doctor and every reader's printed line come from this file. Tests: test/*/local-gate-switch-*.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { withLock, writeJson } = require("./artifacts");
const { trustDir } = require("./main-checkout");

const ROOT = path.join(__dirname, "..", "..");
const isNightCap = (cap) => Number.isInteger(cap) && cap >= 1 && cap <= 100;
const DAY_WARN_HOURS = 24;
/** A row (awayOk: the typed word passes in Away, #1072; every other loosening is held; silent: why its reader prints nothing; doctor prints it): name, type (onoff | number with min, max), default (the safe value), owner (always true), reader (files that print the line), line(value), looser, stricter (true: turning it off adds rules, the notice says so) */
const SWITCHES = [{
  name: "localGate", type: "onoff", default: "on", owner: true,
  reader: ["scripts/ship/merge.js", "scripts/ship/ci-merge.js"],
  line: (value) => `local gate: ${value}`,
  looser: "the local merge gate no longer runs for config, workflow and risky-path PRs",
}, {
  name: "approvalCarry", type: "onoff", default: "on", owner: true,
  reader: ["scripts/ship/approval-carry.js"],
  line: (value) => `approval carry: ${value}`,
  looser: "an approval no longer carries over a clean merge of the base, so every new head needs fresh reviews", stricter: true,
}, {
  name: "behindOk", type: "onoff", default: "on", owner: true,
  reader: ["scripts/ship/ci-merge.js"],
  line: (value) => `behind ok: ${value}`,
  looser: "a PR behind its base is no longer merged when the merge is clean and shares no file: the base is merged into it first, CI runs again", stricter: true,
}, {
  name: "dashboardStart", type: "onoff", default: "on", owner: true,
  reader: ["scripts/hooks/setup-check.js"], silent: "a session start says nothing when it is off; trickster doctor prints the switch",
  line: (value) => `dashboard start: ${value}`,
  looser: "a session start no longer starts the dashboard",
}, {
  name: "autoMerge", type: "onoff", default: "off", owner: true, awayOk: true,
  reader: ["scripts/ship/auto-merge.js"],
  line: (value) => `auto merge: ${value}`,
  looser: "the session merges a green, approved PR by itself with trickster merge <pr> --auto; a risky PR still waits by day",
}, {
  name: "riskyMerge", type: "onoff", default: "off", owner: true,
  reader: ["scripts/ship/auto-merge.js"],
  line: (value) => `risky merge: ${value}`,
  looser: "with auto merge on, --auto also merges a green, approved risky PR by day, never in Away",
}, {
  name: "autoLook", type: "onoff", default: "off", owner: true,
  reader: ["scripts/ship/look-gate.js"],
  line: (value) => `auto look: ${value}`,
  looser: "a screen story merges without your Look OK when the picture check approved that exact version against its drawing",
}, {
  name: "nightRun", type: "time", default: "off", owner: true, awayOk: true,
  reader: ["scripts/ship/auto-merge.js"],
  line: (value, entry) => `night run: ${value === "off" ? "off" : `until ${value}${isNightCap(entry?.cap) ? `, night cap ${entry.cap}%` : ""}`}`, // #1003
  looser: "until that time, --auto also merges a green, approved risky PR; it changes no mode",
}];
/** Gates no row may take (the secret scan, protected branches, --no-verify and hook bypass, the pinned-copy SHA, tests first) */
const NOT_SWITCHABLE = ["secretScan", "protectedBranches", "noVerify", "hookBypass", "pinSha", "testsFirst"];

const valueText = (row) => (row.type === "number" ? `a number from ${row.min} to ${row.max}` : row.type === "time" ? "HH:MM (24 h, local) or off" : "on|off");
const valid = (row, value) => (row.type === "number" ? Number.isInteger(value) && value >= row.min && value <= row.max
  : row.type === "time" ? value === "off" || /^([01]\d|2[0-3]):[0-5]\d$/.test(String(value)) : value === "on" || value === "off");

/** The typed text as a value, or a throw with the value 13 text */
function parseValue(row, text) {
  const value = row.type === "number" && /^\d+$/.test(String(text)) ? Number(text) : text;
  if (!valid(row, value)) throw new Error(`${row.name} takes ${valueText(row)}`);
  return value;
}

/** The problems of a table (an empty list: fine): not-switchable names, owner, type, default, readers that print the line, a test row */
function auditTable(rows) {
  const problems = [];
  const walk = (dir) => { try { return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)])); } catch { return []; } };
  const tests = walk(path.join(ROOT, "test")).filter((file) => /switch.*\.test\.js$/.test(path.basename(file))); // the lane folders, any depth
  const testText = tests.map((file) => fs.readFileSync(file, "utf8")).join("\n");
  for (const row of rows) {
    const bad = (why) => problems.push(`switch ${row.name}: ${why}`);
    if (NOT_SWITCHABLE.includes(row.name)) { bad("a gate that is never switchable"); continue; }
    if (row.owner !== true) bad("owner must be true");
    if (!["onoff", "number", "time"].includes(row.type)) bad(`unknown type ${JSON.stringify(row.type)}`);
    else if (row.type === "number" && !(Number.isInteger(row.min) && Number.isInteger(row.max) && row.min <= row.max)) bad("a number needs min and max");
    else if (!valid(row, row.default)) bad(`default ${JSON.stringify(row.default)} is not a ${valueText(row)} value`);
    if (typeof row.line !== "function" || !row.looser) bad("needs a line and a looser text");
    const readers = row.silent ? ["scripts/checks/doctor.js"] : [].concat(row.reader || []); // a silent row is printed by doctor alone
    if (!readers.length) bad("needs a reader");
    for (const reader of readers) {
      let text = "";
      try { text = fs.readFileSync(path.join(ROOT, reader), "utf8"); } catch { bad(`reader ${reader} is not a file`); continue; }
      if (!/lib\/switches/.test(text) || !/switchLine\(/.test(text)) bad(`reader ${reader} does not print the line through switchLine`);
    }
    if (tests.length && !testText.includes(row.name)) bad("has no test row");
  }
  return problems;
}

const stateOf = (root) => require("./main-checkout").stateDir(root, { config: require("./config-base").loadBaseConfig(root) }); // never a caller's folder
const clean = (text) => String(text).replace(/[\u0000-\u001f\u007f-\u009f\s]+/g, " ").trim();
const fileOf = (root) => { const trust = trustDir(root); return trust ? path.join(trust, "switches.json") : null; };

/** Reads the state; never throws. → { entries: { name: { value, at, by } }, why: file-level problem | null, bad: { name: problem } } */
function readState(root) {
  const none = { entries: {}, why: null, bad: {} };
  let file;
  try { file = fileOf(root); } catch (error) { return { ...none, why: clean(error.message) }; } // git timed out: defaults, and why
  if (!file) return none;
  let raw;
  try {
    if (fs.lstatSync(file).isSymbolicLink()) return { ...none, why: "a link" };
    raw = JSON.parse(fs.readFileSync(file, "utf8").replace(/^﻿/, ""));
  } catch (error) { return error.code === "ENOENT" ? none : { ...none, why: clean(error.message) }; }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { ...none, why: "it must hold an object" };
  const state = { ...none, entries: {}, bad: {}, unknown: Object.keys(raw).find((key) => !SWITCHES.some((row) => row.name === key)) };
  for (const row of SWITCHES) {
    if (!Object.hasOwn(raw, row.name)) continue;
    const entry = raw[row.name];
    if (entry && typeof entry === "object" && valid(row, entry.value)) { if (entry.until === undefined || Date.parse(entry.until) > Date.now()) state.entries[row.name] = entry; } // an answer past its `until`, or with an unreadable one, reads as the default (#1072)
    else state.bad[row.name] = `${row.name} holds a wrong value`;
  }
  return state;
}

/** One switch: { value (the default when unread or equal), entry, why } */
function get(root, name) {
  const row = SWITCHES.find((one) => one.name === name);
  const state = readState(root);
  const entry = state.entries[name];
  return { row, value: entry ? entry.value : row.default, entry, why: state.why || state.bad[name] || (state.unknown === undefined ? null : `unknown switch ${JSON.stringify(state.unknown)}`) };
}

/** The one line every reader prints, with the unreadable note when the state could not be read */
function switchLine(root, name) {
  const { row, value, entry, why } = get(root, name);
  if (name === "nightRun" && value !== "off" && !nightOn(root)) return `night run: off (lapsed at ${value})${why ? ` (unreadable: ${clean(why)})` : ""}`;
  return `${row.line(value, entry)}${why ? ` (switches.json unreadable: ${clean(why)})` : ""}`;
}

/** The list rows of `trickster switch`: the table's switches, then the config keys that stay config keys (read-only) */
function list(root, config) {
  const rows = SWITCHES.map((row) => {
    const { value, why } = get(root, row.name);
    return `${row.name}: ${value} (default ${row.default})${value === row.default ? "" : " *"}${why ? ` (switches.json unreadable: ${clean(why)})` : ""}`;
  });
  return [...rows,`heavySlots: config key, ${config.heavySlots ?? "default"}`];
}

const REFUSED = "only the owner sets a switch: an agent may only print it (the check reads the project's hook call log, its last 200 calls, and inside Claude Code refuses while an agent call is in it; a plain terminal is the owner). Owner: type \"auto merge on\" in chat, or run trickster switch in your own terminal";

/** Sets or clears one switch under the lock; refused for an agent. Writes the switch-set fact. → { from, to, row } */
function requireOwner(root, { agent, args = ["switch"], refusal = REFUSED } = {}) {
  const dir = stateOf(root);
  agent = agent || process.env.TRICKSTER_AGENT || require("../story/call-log").callerAgent(dir, Date.now(), args, Infinity, true);
  if (agent) throw new Error(refusal);
  return dir;
}
function change(root, { name, value, clear = false, agent, now = Date.now, args = ["switch", name, clear ? "--clear" : String(value)] }) { // args: the typed words, as the hook logged them (#756)
  const dir = requireOwner(root, { agent, args }); // shared with clone settings; module callers are checked too
  return write(root, dir, { name, value, clear, now });
}

/** The owner's chat message, { name, value | clear, cap? }; only scripts/hooks/switch-chat.js may call it (#998) */
function changeFromChat(root, { name, value, clear, cap }) {
  const real = (file) => { try { return fs.realpathSync.native(file); } catch { return null; } };
  if (!require.main || real(require.main.filename) !== real(path.join(ROOT, "scripts", "hooks", "switch-chat.js"))) throw new Error("only the owner's chat message sets a switch from chat");
  return write(root, stateOf(root), { name, value, clear, cap, via: "chat", wait: 3000 });
}

function write(root, dir, { name, value, clear, cap, now = Date.now, via, wait }) {
  const row = SWITCHES.find((one) => one.name === name);
  const file = fileOf(root);
  if (!file) throw new Error("not in a git checkout");
  return withLock(file, () => {
    let state = {};
    try { state = JSON.parse(fs.readFileSync(file, "utf8").replace(/^﻿/, "")); } catch (error) {
      if (error.code !== "ENOENT") throw new Error(`switches.json: ${clean(error.message)}`);
    }
    if (!state || typeof state !== "object" || Array.isArray(state)) throw new Error("switches.json must hold an object");
    const from = valid(row, state[name]?.value) ? state[name].value : row.default;
    const to = clear ? row.default : value;
    if (from === to && row.type !== "time" && !state[name]?.until) return { from, to, row }; // a time is set again to start a new night run
    const at = typeof now === "function" ? now() : now;
    const next = { ...state };
    if (to === row.default) delete next[name];
    else next[name] = { value: to, at: new Date(at).toISOString(), by: "owner", ...(cap === undefined ? {} : { cap }) };
    writeJson(file, next);
    require("../story/facts").appendFact(path.join(dir, "facts.jsonl"), { kind: "switch-set", story: null, by: "owner", data: { by: "owner", name, from, to, ...(cap === undefined ? {} : { cap }), ...(via ? { via } : {}) } }, at);
    return { from, to, row };
  }, wait ? { timeoutMs: wait } : undefined);
}

/** Away ended: every entry an older version bound to its end goes (a typed one has no `until` and stays) */
function dropUntil(root) {
  const file = fileOf(root);
  if (!file || !fs.existsSync(file)) return;
  withLock(file, () => {
    let state; try { state = JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "")); } catch { return; }
    const next = Object.fromEntries(Object.entries(state).filter(([, entry]) => !entry?.until));
    if (Object.keys(next).length !== Object.keys(state).length) writeJson(file, next);
  });
}

/** Is the night run on at `now`? It ends at the first HH:MM after the moment it was set (the entry's `at`) */
function nightOn(root, now = Date.now()) {
  const entry = get(root, "nightRun").entry;
  if (!entry || entry.value === "off") return false;
  const end = new Date(Date.parse(entry.at));
  const [h, m] = entry.value.split(":").map(Number);
  end.setHours(h, m, 0, 0);
  if (end.getTime() <= Date.parse(entry.at)) end.setDate(end.getDate() + 1);
  return now < end.getTime();
}

/** doctor's warnings: a switch not at its default for more than 24 h (never fails doctor) */
function notes(root, now = Date.now()) {
  const { entries } = readState(root);
  return SWITCHES.flatMap((row) => {
    const entry = entries[row.name];
    const hours = entry ? (now - Date.parse(entry.at)) / 36e5 : 0;
    return entry && entry.value !== row.default && hours > DAY_WARN_HOURS
      ? [`warning: switch ${row.name} is ${entry.value} since ${clean(entry.at)} (${Math.floor(hours)} h; default ${row.default}): trickster switch ${row.name} --clear`] : [];
  });
}

/** The last switch-set fact as one line, for merge and status; null when none (never throws) */
function lastChange(dir) {
  try {
    const fact = require("../story/facts").readFacts(path.join(dir, "facts.jsonl")).facts.findLast((one) => one.kind === "switch-set");
    return fact ? clean(`last switch change: ${fact.data.name} ${fact.data.from} -> ${fact.data.to} at ${fact.ts} by ${fact.data.by}`) : null;
  } catch { return null; }
}

module.exports = { isNightCap, requireOwner, dropUntil, nightOn, lastChange, SWITCHES, NOT_SWITCHABLE, auditTable, parseValue, readState, get, switchLine, list, change, changeFromChat, notes };
