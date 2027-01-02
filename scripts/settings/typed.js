// #1417 (docs/features/night-and-away.md): the one judge of the user's typed `set <key> <value>`, and the chat hook's
// answer to it. A line applies only when it loosens no safety check, at the PC and while away.
// Tests: test/unit/typed-setting-chat.test.js.
const Settings = require("../lib/settings");
const Work = require("../lib/config-work");
const WM = require("../lib/workflow-mode");

/** A `set` of another key is a plain message: the hook says nothing */
const silent = (key) => !/^(heavySlots$|work\.|modes\.)/.test(key);
const shown = (value) => (value === null || value === undefined ? "not set" : typeof value === "string" ? value : JSON.stringify(value));
const leaves = (schema, key) => (schema?.type === "object" ? Object.entries(schema.keys).flatMap(([name, child]) => leaves(child, `${key}.${name}`)) : [{ key, schema }]);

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

/** { verdict: "pass" | "looser" | "bad", … } for ["set", key, value] */
function weigh(root, [verb, ...words]) {
  const bad = (error) => ({ verdict: "bad", error });
  if (!(verb === "set" && words.length === 2)) return bad("not a typed setting line");
  if (words.some((word) => /\s/.test(word))) return bad("the value is one word");
  const config = require("../lib/config").loadConfig(root);
  if (!config) return bad("not a trickster project");
  const active = WM.profileName(), team = Settings.teamOf(root).config, own = Settings.inspect(Settings.readState(root).entries).good;
  const before = Settings.apply(team, own), base = baseOf(root);
  const sides = base ? [before, Settings.apply(base, own)] : [before];
  const differs = (from, to, schema) => Work.loosens(schema, from, to);
  const shipsFrom = (after) => read(root, before, `work.profiles.${active}.builders`) === 0 && read(root, after, `work.profiles.${active}.builders`) > 0;

  const [typed, text] = words;
  const found = Settings.resolve(typed, { profile: active });
  if (found.refusal) return bad(found.refusal);
  const value = Settings.parseValue(text), errors = Settings.errors(found.key, value);
  if (errors.length) return bad(errors.join("; "));
  const mine = { ...own, [found.key]: { value } }, after = Settings.apply(team, mine);
  const loosens = (old, next) => leaves(Settings.schemaOf(found.key), found.key).some(({ key, schema }) => differs(read(root, old, key), read(root, next, key), schema));
  const looser = !base || loosens(before, after) || loosens(sides[1], Settings.apply(base, mine));
  return { verdict: looser ? "looser" : "pass", verb, key: found.key, value, what: found.key, from: read(root, before, found.key), to: read(root, after, found.key), ships: shipsFrom(after) };
}

const judge = (root, words) => weigh(root, words).verdict;

/** Why a looser value waits: "away", or null at the PC */
const held = (root) => (WM.currentMode(root) === "Away" ? "away" : null);

/** The hook's reply to the user's line, or null for silence; writes when it passes */
function reply(root, words) {
  if (words[0] !== "set" || silent(words[1])) return null;
  try {
    const config = require("../lib/config").loadConfig(root);
    if (!config) return null;
    const found = weigh(root, words);
    if (found.verdict === "bad") return `Not set: ${found.error}`;
    if (found.verdict === "looser") {
      const why = held(root, config);
      return why ? `Not set: ${found.what} loosens a check while you are Away. Type "back", then send it again.` : null; // at the PC the command asks
    }
    Settings.changeFromChat(root, { key: found.key, value: found.value });
    return `${found.what}: ${shown(found.from)} -> ${shown(found.to)}. Done by the hook: run nothing.${found.ships ? " Trickster now also ships by itself." : ""}`;
  } catch (error) {
    return /is locked/.test(error.message) ? "Not set: busy. Say it again." : `Not set: ${require("../lib/error-line")(error)}`;
  }
}

module.exports = { silent, judge, held, reply };
