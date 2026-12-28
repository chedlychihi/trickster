// Format 26 (#1078, docs/specs/light-one-builder.md, build item 2): Light and Turbo become numbers of normal, in the
// project's file and in this computer's own settings. A second run changes nothing.
const { isDeepStrictEqual } = require("node:util");

const START = { light: { builders: 1, heavy: 1, priority: "low" }, turbo: { builders: 3 } };
const OLD = Object.keys(START);
const NAMES = [...OLD, "normal"];
const OWN = /^work\.profiles\.(light|turbo)\.(.+)$/;
const named = (value) => NAMES.find((name) => name === String(value || "").trim().toLowerCase());
const fallback = (raw) => named(raw?.work?.default ?? raw?.modes?.default); // the profile an old file selects

const said = (pairs) => pairs.map(([key, value]) => `${key} ${JSON.stringify(value)}`).join(", ");

/** The project's old keys as [key, value], each one moved into normal or dropped */
function held(raw) {
  const keys = [];
  if (raw?.work?.default !== undefined) keys.push(["work.default", raw.work.default]);
  for (const name of OLD) if (raw?.work?.profiles?.[name] !== undefined) keys.push([`work.profiles.${name}`, raw.work.profiles[name]]);
  if (OLD.includes(named(raw?.modes?.default))) keys.push(["modes.default", raw.modes.default]);
  return keys;
}

function config(raw) {
  if (!held(raw).length) return raw;
  const next = structuredClone(raw), work = next.work || {}, from = fallback(raw), profiles = { ...work.profiles };
  const normal = { ...profiles.normal, ...START[from], ...profiles[from] };
  delete work.default;
  for (const name of OLD) delete profiles[name];
  if (Object.keys(normal).length) profiles.normal = normal;
  if (Object.keys(profiles).length) work.profiles = profiles; else delete work.profiles;
  if (Object.keys(work).length) next.work = work; else delete next.work;
  if (OLD.includes(named(next.modes?.default))) {
    delete next.modes.default;
    if (!Object.keys(next.modes).length) delete next.modes;
  }
  return next;
}

/** This clone: the own numbers of the profile in use move to normal. No catch around the write: a failed one fails the
 * update, which restores the backup */
function state(dir, backup, raw) {
  const Store = require("./main-checkout").cloneSettings;
  const Settings = require("./settings");
  const stored = Store.readState(dir);
  if (stored.why) return `${stored.why}: left as it is`;
  const read = require("./workflow-mode").gitConfig;
  const chosen = named(read(dir, "trickster.work")) || named(read(dir, "trickster.mode")); // night and away name no profile
  const from = chosen || fallback(raw);
  const after = config(raw)?.work?.profiles?.normal || {};
  const moved = [], dropped = [];
  const change = (entries) => {
    moved.length = dropped.length = 0;
    const old = Object.keys(entries).filter((key) => OWN.test(key));
    for (const key of old) {
      const [, name, knob] = OWN.exec(key);
      if (name === from) { entries[`work.profiles.normal.${knob}`] = entries[key]; moved.push([key, entries[key].value]); }
      else dropped.push([key, entries[key].value]);
      delete entries[key];
    }
    if (!OLD.includes(chosen)) return;
    for (const [knob, value] of Object.entries({ ...START[chosen], ...raw?.work?.profiles?.[chosen] })) {
      const key = `work.profiles.normal.${knob}`;
      if (Object.hasOwn(entries, key) || isDeepStrictEqual(value, after[knob]) || Settings.errors(key, value).length) continue; // a removed key is no setting
      entries[key] = { value, at: new Date().toISOString(), by: "owner" };
      moved.push([key, value]);
    }
  };
  const probe = structuredClone(stored.entries);
  change(probe);
  if (isDeepStrictEqual(probe, stored.entries)) return null; // nothing to write: no lock taken
  Store.update(dir, change);
  return [moved.length && `this clone's settings moved into work.profiles.normal: ${said(moved)}`, dropped.length && `removed: ${said(dropped)}`].filter(Boolean).join("; ");
}

const STEP = {
  to: 26,
  report: true, // the state line is what `state` returns
  notice: (raw) => {
    const keys = held(raw);
    if (!keys.length) return null;
    const normal = config(raw).work?.profiles?.normal;
    return `Light and Turbo are gone, work.profiles.normal is ${JSON.stringify(normal || {})}; moved or dropped: ${said(keys)}`;
  },
  config,
  state,
};

module.exports = { STEP };
