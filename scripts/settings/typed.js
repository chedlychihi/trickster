// #1417 (docs/specs/typed-setting-at-night.md): the one judge of the user's typed `set <key> <value>` and `work <profile>`, and
// the chat hook's answer to them. A line applies only when it loosens no safety check, day and night.
// Tests: test/unit/typed-setting-chat.test.js.
const Settings = require("../lib/settings");
const Work = require("../lib/config-work");
const WM = require("../lib/workflow-mode");

/** A `set` of another key is a plain message: the hook says nothing */
const silent = (key) => !/^(heavySlots$|work\.|modes\.)/.test(key);
const shown = (value) => (value === null || value === undefined ? "not set" : typeof value === "string" ? value : JSON.stringify(value));
const leaves = (schema, key) => (schema?.type === "object" ? Object.entries(schema.keys).flatMap(([name, child]) => leaves(child, `${key}.${name}`)) : [{ key, schema }]);
const KNOBS = Work.SCHEMA.keys.profiles.keys.normal;

function read(root, config, key) {
  const value = Settings.valueOf(config, key);
  // an old clone's git key still counts where no own value covers it (workflow-mode checksOf)
  const [, , name, knob] = key.split(".");
  if (knob === "builderCheckOn" && !config.work.builderCheckOnClone?.includes(name)) return WM.gitConfig(root, "trickster.builderCheckOn") || value;
  return value;
}

/** The write reaches the whole clone, so a line is judged against the worktree's config and the base's; unread: null */
function baseOf(root) {
  try { return require("../lib/config-base").loadBaseConfig(root); } catch { return null; }
}
const UNREAD = "the base's config cannot be read";

/** { verdict: "pass" | "looser" | "bad", … } for ["set", key, value] or ["work", profile] */
function weigh(root, [verb, ...words]) {
  const bad = (error) => ({ verdict: "bad", error });
  if (!(verb === "set" && words.length === 2) && !(verb === "work" && words.length === 1)) return bad("not a typed setting line");
  if (words.some((word) => /\s/.test(word))) return bad("the value is one word");
  const config = require("../lib/config").loadConfig(root);
  if (!config) return bad("not a trickster project");
  const active = WM.profileName(root, config), team = Settings.teamOf(root).config, own = Settings.inspect(Settings.readState(root).entries).good;
  const before = Settings.apply(team, own), base = baseOf(root);
  const sides = base ? [before, Settings.apply(base, own)] : [before];
  const differs = (from, to, schema) => Work.loosens(schema, from, to);
  const shipsFrom = (after, profile) => read(root, before, `work.profiles.${active}.builders`) === 0 && read(root, after, `work.profiles.${profile}.builders`) > 0;

  if (verb === "work") {
    const to = words[0].toLowerCase();
    if (!WM.PROFILES.includes(to)) return bad(`Profile: ${WM.PROFILES.join(" | ")}`);
    const loosened = new Set(base ? [] : [UNREAD]), passing = new Map();
    for (const side of sides) {
      const from = WM.profileName(root, side);
      for (const { key: knob, schema } of Object.entries(KNOBS.keys).flatMap(([name, child]) => leaves(child, name))) {
        const a = read(root, side, `work.profiles.${from}.${knob}`), b = read(root, side, `work.profiles.${to}.${knob}`);
        if (JSON.stringify(a) === JSON.stringify(b)) continue;
        if (differs(a, b, schema)) loosened.add(knob);
        else if (side === before && b !== null) passing.set(knob, `set work.${knob} ${shown(b)}`);
      }
    }
    const loose = [...loosened], lines = [...passing].filter(([knob]) => !loosened.has(knob)).map(([, line]) => line);
    return { verdict: loose.length ? "looser" : "pass", verb, profile: to, what: "work", from: active, to, ships: shipsFrom(before, to), loose, lines };
  }

  const [typed, text] = words;
  const found = Settings.resolve(typed, { profile: active });
  if (found.refusal) return bad(found.refusal);
  const value = Settings.parseValue(text), errors = Settings.errors(found.key, value);
  if (errors.length) return bad(errors.join("; "));
  const mine = { ...own, [found.key]: { value } }, after = Settings.apply(team, mine);
  const loosens = (old, next) => leaves(Settings.schemaOf(found.key), found.key).some(({ key, schema }) => differs(read(root, old, key), read(root, next, key), schema));
  const looser = !base || loosens(before, after) || loosens(sides[1], Settings.apply(base, mine));
  return { verdict: looser ? "looser" : "pass", verb, key: found.key, value, what: found.key, from: read(root, before, found.key), to: read(root, after, found.key), ships: shipsFrom(after, active), loose: [], lines: [] };
}

const judge = (root, words) => weigh(root, words).verdict;

/** Why a looser value waits: "away" (on), "ended" (its time ran out, unseen), "night", or null by day */
function held(root, config) {
  if (WM.awayHold(root, config, "switch")) return WM.currentMode(root, config) === "Away" ? "away" : "ended";
  return require("../lib/switches").nightOn(root) ? "night" : null;
}
const nightEnd = (root) => require("../lib/switches").get(root, "nightRun").value;

function refusal(root, why, found) {
  const what = found.verb === "work" ? `work ${found.to} (${found.loose.join(", ")})` : found.what;
  const pass = found.lines.length ? ` These pass: ${found.lines.join(", ")}.` : "";
  if (why === "away") return `Not set: ${what} loosens a check while you are Away.${pass} Type "back", then send it again.`;
  if (why === "ended") return `Not set: ${what} loosens a check and Away has just ended.${pass} Send the line again.`;
  return `Not set: ${what} loosens a check during a night run.${pass} Type "night run off", or send it again after ${nightEnd(root)}.`;
}

/** The hook's reply to the user's line, or null for silence; writes when it passes */
function reply(root, words) {
  if (words[0] === "set" && silent(words[1])) return null;
  try {
    const config = require("../lib/config").loadConfig(root);
    if (!config) return null;
    const found = weigh(root, words);
    if (found.verdict === "bad") return `Not set: ${found.error}`;
    if (found.verdict === "looser") {
      const why = held(root, config);
      return why ? refusal(root, why, found) : null; // by day the command asks, as before
    }
    if (found.verb === "work") WM.setProfileFromChat(root, found.profile);
    else Settings.changeFromChat(root, { key: found.key, value: found.value });
    return `${found.what}: ${shown(found.from)} -> ${shown(found.to)}. Done by the hook: run nothing.${found.ships ? " Trickster now also ships by itself." : ""}`;
  } catch (error) {
    return /is locked/.test(error.message) ? "Not set: busy. Say it again." : `Not set: ${require("../lib/error-line")(error)}`;
  }
}

module.exports = { silent, judge, held, nightEnd, reply };
