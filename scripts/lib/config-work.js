// Work profiles (#813, docs/specs/work-profiles.md): the knobs of light, normal, turbo and night, `work.default` and
// `work.awayMerge`. Optional keys, merged down to each profile's four knobs. Tests: test/unit/work-profiles*.test.js.
const NAMES = ["light", "normal", "turbo", "night"];
const DEFAULTS = {
  default: "normal", awayMerge: "any",
  profiles: {
    light: { builders: 1, heavy: 1, priority: "low", stories: 2, builderCheck: "related" },
    normal: { builders: 2, heavy: "heavySlots", priority: "normal", stories: 6, builderCheck: "touched" },
    turbo: { builders: 3, heavy: "heavySlots", priority: "normal", stories: 8, builderCheck: "touched" },
    night: { builders: 2, heavy: "heavySlots", priority: "normal", stories: 8, builderCheck: "touched" },
  },
};
const heavy = { type: "custom", check: (value, at) => (value === "heavySlots" || (Number.isInteger(value) && value >= 1 && value <= 8) ? [] : [`${at}: must be "heavySlots" or an integer from 1 to 8 (${JSON.stringify(value)})`]) };
const knobs = { type: "object", required: [], keys: { builders: { type: "integer", min: 0, max: 8 }, heavy, priority: { type: "enum", values: ["low", "normal"] }, stories: { type: "integer", min: 1, max: 20 }, builderCheck: { type: "enum", values: ["related", "touched", "all"] },
  codexNever: { type: "array", items: { type: "enum", values: ["screen", "prompts", "risky"] } }, codexPromptPaths: { type: "array", items: { type: "string" } }, // #889
  handoffDir: { type: "string", test: (value) => require("../story/handoff-folder").validFolder(value), says: "must be a relative path inside the repository" },
} }; // #863, #873
const SCHEMA = { type: "object", required: [], keys: {
  default: { type: "enum", values: ["light", "normal", "turbo"] }, // night is away: never a default
  awayMerge: { type: "string" }, // any | train | none; an unknown value holds as none (read where merges decide)
  profiles: { type: "object", required: [], keys: Object.fromEntries(NAMES.map((name) => [name, knobs])) },
} };

/** The table with every default; `storiesSet` names the profiles whose `stories` the file sets (the cap's precedence, value 13) */
function withDefaults(raw = {}) {
  const work = structuredClone(DEFAULTS);
  work.default = raw.default ?? work.default;
  work.awayMerge = raw.awayMerge ?? work.awayMerge;
  for (const name of NAMES) work.profiles[name] = { ...work.profiles[name], ...structuredClone(raw.profiles?.[name]) };
  work.storiesSet = NAMES.filter((name) => raw.profiles?.[name]?.stories !== undefined);
  return work;
}

module.exports = { NAMES, DEFAULTS, SCHEMA, withDefaults };
