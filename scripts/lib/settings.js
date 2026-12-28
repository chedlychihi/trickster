// #631: one registry of non-gate clone settings. The config schema owns validation; only loadConfig applies this layer.
const fs = require("node:fs");
const path = require("node:path");
const Work = require("./config-work");
const Store = require("./main-checkout").cloneSettings;
const check = require("./config-check")({});
const registry = new Map();
function register(key, schema) {
  registry.set(key, schema);
  if (schema.type === "object") for (const [name, child] of Object.entries(schema.keys)) register(`${key}.${name}`, child);
}
for (const name of Work.NAMES) for (const [knob, schema] of Object.entries(Work.SCHEMA.keys.profiles.keys[name].keys)) register(`work.profiles.${name}.${knob}`, schema);
// #1003: the weekly stop. A clone may also turn it off; the committed key may not.
register("modes.usageCap", { type: "custom", direction: "any", check: (value, at) => (value === "off" || (Number.isInteger(value) && value >= 50 && value <= 100) ? [] : [`${at}: a whole number from 50 to 100, or off`]) });
// Reuse the team's schema, including the heavySlots ceiling.
const schemaOf = (key) => key === "heavySlots" ? require("./config").SCHEMA.keys.heavySlots : registry.get(key);
const keys = () => [...registry.keys(), "heavySlots"];
const get = (config, key) => key.split(".").reduce((value, part) => value?.[part], config);

function parseValue(text) {
  try { return JSON.parse(text); } catch { return text; }
}

function resolve(key, { profile = "normal" } = {}) {
  const full = /^work\.(?!profiles\.)/.test(key) ? `work.profiles.${profile}.${key.slice(5)}` : key;
  if (schemaOf(full)) return { key: full };
  const kind = /^work\.profiles\.[a-z]+\.agents\.([^.]+)/.exec(full)?.[1];
  const reason = kind && !Object.hasOwn(Work.SHIPPED, kind) ? `unknown agent kind; the kinds are ${Object.keys(Work.SHIPPED).join(", ")}`
    : /^(version|trickster|minVersion|pin|channel)(\.|$)/.test(key) ? "format key"
    : /^(branches|runtime|state|env)(\.|$)/.test(key) ? "safety key"
      : /^(prGate|lanes|fallbackLane|releaseRunsAll)(\.|$)/.test(key) ? "gate reads it" : "unknown key";
  return { refusal: `${key}: not tunable: ${reason}` };
}

function errors(key, value) {
  const bad = [], schema = schemaOf(key);
  if (!schema) return [resolve(key).refusal];
  check(schema, value, key, bad);
  return bad;
}

function inspect(entries) {
  const good = {}, bad = [];
  for (let [key, entry] of Object.entries(Store.object(entries) ? entries : {})) {
    if (Work.goneShip(key)) continue; // #1483: a removed key is skipped, never a bad one
    const found = resolve(key);
    if (key.endsWith(".codexReviews") && Store.object(entry) && Object.hasOwn(entry, "value")) entry = { ...entry, value: Work.dropKind(entry.value) };
    if (key.endsWith(".agents") && Store.object(entry) && Object.hasOwn(entry, "value")) entry = { ...entry, value: Work.dropAgents(entry.value) };
    // Files always hold full keys, never aliases whose meaning could change with the active profile.
    const problems = found.refusal ? [found.refusal] : found.key !== key ? [`${key}: must name the full profile key`]
      : !Store.object(entry) || !Object.hasOwn(entry, "value") ? [`${key}: missing value`] : errors(key, entry.value);
    if (problems.length) bad.push(...problems);
    else good[key] = entry;
  }
  return { good, bad };
}

function replace(config, key, value) {
  const parts = key.split("."), last = parts.pop();
  let target = config;
  for (const part of parts) target = target[part] ??= {};
  if (Store.object(value)) {
    target[last] = Store.object(target[last]) ? target[last] : {};
    for (const [child, item] of Object.entries(value)) replace(target[last], child, item);
  } else target[last] = structuredClone(value); // lists replace whole
}

function apply(config, entries) {
  const next = structuredClone(config), { good } = inspect(entries);
  for (const [key, entry] of Object.entries(good).sort(([a], [b]) => a.split(".").length - b.split(".").length)) {
    replace(next, key, entry.value);
    const [, , name, knob] = key.split(".");
    const marker = knob === "builderCheckOn" ? "builderCheckOnSet" : knob === "stories" ? "storiesSet" : null;
    if (marker) next.work[marker] = Work.NAMES.filter((one) => one === name || next.work[marker]?.includes(one));
    if (knob === "builderCheckOn") next.work.builderCheckOnClone = Work.NAMES.filter((one) => one === name || next.work.builderCheckOnClone?.includes(one));
  }
  return next;
}

function change(root, { key, value, clear = false, reset = false, agent, args = ["clone-set"] }) {
  require("./switches").requireOwner(root, { agent, args, refusal: "only the owner changes clone settings: an agent may only print them" });
  if (!reset) {
    const config = require("./config").loadConfig(root) || require("./config").withDefaults({});
    const found = resolve(key, { profile: require("./workflow-mode").profileName(root, config) });
    if (found.refusal) throw new Error(found.refusal);
    key = found.key;
    if (!clear) { const bad = errors(key, value); if (bad.length) throw new Error(bad.join("; ")); }
  }
  Store.update(root, (entries) => {
    if (reset) return;
    if (clear) delete entries[key];
    else entries[key] = { value, at: new Date().toISOString(), by: "owner" };
  }, { reset });
  return { key, value };
}

/** The owner's chat message (#1417): no agent call log, at most 3 s for the lock; only scripts/hooks/switch-chat.js may call it */
function changeFromChat(root, { key, value }) {
  require("./chat-hook").fromChat("sets a setting");
  const bad = errors(key, value); // a full key, as scripts/settings/typed.js resolved it
  if (bad.length) throw new Error(bad.join("; "));
  Store.update(root, (entries) => { entries[key] = { value, at: new Date().toISOString(), by: "owner" }; }, { timeoutMs: 3000 });
}

function teamOf(root) {
  const { CONFIG_FILE, parseConfig } = require("./config");
  const file = path.join(root, CONFIG_FILE);
  if (!fs.existsSync(file)) throw new Error(`no ${CONFIG_FILE} on this branch: switch to ${require("../install/repo-state").defaultBase(root)}, or run /trickster:setup`);
  const raw = JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
  return { raw, config: parseConfig(JSON.stringify(raw)) };
}

// Defaults used by readers of optional knobs, which are deliberately absent from config-work's serialized table.
function valueOf(config, key) {
  let value = get(config, key);
  if (value !== undefined) return value;
  const [, , , ...parts] = key.split("."), knob = parts.join(".");
  if (knob === "codexNever" || knob === "codexPromptPaths") {
    const kinds = require("../codex/kinds");
    return knob === "codexNever" ? kinds.DEFAULT_NEVER : kinds.DEFAULT_PROMPTS;
  }
  if (knob === "builderCheckOn") return "pc"; // #1260: not set is this PC
  if (knob === "runTokens") return "off";
  if (knob === "lessonMin") return 2;
  if (knob === "handoffDir") return ".trickster/handoffs";
  if (knob.startsWith("docs")) return get({ docs: Work.docsOf(config.work) }, knob);
  return null;
}

function details(root) {
  const state = Store.readState(root), { good, bad } = inspect(state.entries), team = teamOf(root);
  const effective = apply(team.config, good);
  // #1101: of the agent keys only a set value is a row (each kind has three)
  const shown = (key) => !/\.agents(\.|$)/.test(key) || (/\.agents\.[^.]+\.[^.]+$/.test(key) && valueOf(effective, key) !== null);
  const rows = keys().filter(shown).map((key) => {
    // An object setting also supplies its descendants.
    const parent = Object.keys(good).filter((own) => key === own || key.startsWith(`${own}.`) && get(good[own].value, key.slice(own.length + 1)) !== undefined)
      .sort((a, b) => b.length - a.length)[0];
    const entry = good[parent];
    return { key, value: valueOf(effective, key), team: valueOf(team.config, key), source: entry ? "clone" : get(team.raw, key) !== undefined ? "config" : "default",
      ...(entry ? { at: entry.at, handEdited: entry.by === undefined } : {}) };
  });
  return { rows, bad: [...(state.why ? [state.why] : []), ...bad], good };
}

const stamp = (row) => row.source === "clone" ? ` set ${String(row.at || "unknown").replace(/[\x00-\x1f\x7f-\x9f]/g, " ")}${row.handEdited ? " hand-edited" : ""}` : "";
function lines(root) {
  const { rows, bad } = details(root);
  return [...rows.map((row) => `${row.key} ${JSON.stringify(row.value)} (${row.source})${stamp(row)}`), ...bad.map((why) => `ignored: ${why}`)];
}
function notes(root) {
  try {
    const state = Store.readState(root);
    if (!state.why && !Object.keys(state.entries).length) return [];
    const { rows, bad, good } = details(root);
    return [...rows.filter((row) => Object.hasOwn(good, row.key)).map((row) => `${row.key} ${JSON.stringify(row.value)} (clone; team ${JSON.stringify(row.team)})${stamp(row)}`),
      ...bad.map((why) => `ignored: ${why}`)];
  } catch { return []; } // advisory: an invalid team config is reported by the normal config reader
}

module.exports = { schemaOf, errors, changeFromChat, parseValue, valueOf, resolve, apply, change, teamOf, inspect, details, lines, notes, readState: Store.readState };
