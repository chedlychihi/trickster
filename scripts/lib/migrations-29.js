// Format 29 (#1491, docs/specs/one-away-data.md, Rollout): one way to work unattended. A running night run goes on as
// Away; the switches nightRun and riskyMerge and Away's git config keys go. The removed config and clone keys are
// REPAIR_SHIP's (config-work.js), the deny rule of away.json the settings repair's (switch-rules.js).
// Tests: test/install/one-away-update.test.js.
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { withLock, writeJson } = require("./artifacts");

const KEYS = ["mode", "awayUntil", "awayStarted", "awayEndedAt", "awayEndedFrom", "awayCap", "work"].map((name) => `trickster.${name}`);
const AGAIN = 'type "auto merge on" again: it now covers risky PRs';

/** The switches part; away.json is written first, so a stop in between ends the same on the next run */
function switches(trust) {
  const file = path.join(trust, "switches.json");
  if (!fs.existsSync(file)) return [];
  return withLock(file, () => {
    let state;
    try { state = JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "")); } catch (error) { return [`switches.json: ${error.message}; left as it is`]; }
    const notes = [], night = state?.nightRun, risky = state?.riskyMerge;
    if (night && /^\d\d:\d\d$/.test(night.value) && Number.isFinite(Date.parse(night.at))) {
      // the old rule: the night run ended at the first HH:MM after it was set
      const end = new Date(night.at);
      end.setHours(...night.value.split(":").map(Number), 0, 0);
      if (end <= new Date(night.at)) end.setDate(end.getDate() + 1);
      const away = path.join(trust, "away.json");
      if (end > new Date() && !fs.existsSync(away)) writeJson(away, { at: night.at, until: end.toISOString() });
      if (end > new Date()) notes.push(`the running night run goes on as Away until ${night.value}; "back" ends it`);
    }
    if (!night && !risky && state?.autoMerge?.value !== "on") return notes;
    const next = { ...state };
    delete next.nightRun;
    delete next.riskyMerge;
    if (risky) notes.push("removed the switch riskyMerge: auto merge alone covers risky PRs");
    // `risky`: this entry was judged already, so a second run after a stop leaves it
    if (next.autoMerge?.value === "on" && !next.autoMerge.risky) {
      if (risky?.value === "on") next.autoMerge = { ...next.autoMerge, risky: true };
      else { delete next.autoMerge; notes.push(`auto merge is off now: ${AGAIN}`); }
    }
    writeJson(file, next);
    return notes;
  });
}

/** Away's old keys. A running `work --away` ends: an agent could have written it */
function keys(dir) {
  const git = (...args) => execFileSync("git", args, { cwd: dir, encoding: "utf8", windowsHide: true, stdio: ["ignore", "pipe", "pipe"] }).trim();
  const held = KEYS.filter((key) => { try { git("config", "--local", "--get", key); return true; } catch { return false; } });
  if (!held.length) return [];
  const value = (key) => (held.includes(key) ? git("config", "--local", "--get", key) : "");
  const running = /^(away|night)$/i.test(value("trickster.mode")) && !(Date.parse(value("trickster.awayUntil")) <= Date.now());
  for (const key of held) git("config", "--local", "--unset-all", key); // a locked config throws: the update says so and runs again
  return running ? ['the running work --away ended: send "away" again'] : [];
}

/** This clone's own weekly stop stays: an old night phrase may have left it */
function cap(dir, raw) {
  const own = require("./main-checkout").cloneSettings.readState(dir).entries?.["modes.usageCap"]?.value;
  if (own === undefined) return [];
  const show = (value) => (value === "off" ? "off" : `${value}%`);
  return [`weekly stop here is ${show(own)}, the project's is ${show(raw?.modes?.usageCap ?? 85)}: trickster set modes.usageCap --unset`];
}

const STEP = {
  to: 29,
  report: true, // the state lines are what `state` returns
  state: (dir, backup, raw) => {
    const trust = require("./main-checkout").trustDir(dir);
    return [...(trust ? switches(trust) : []), ...keys(dir), ...cap(dir, raw)].join("; ") || null;
  },
};

module.exports = { STEP };
