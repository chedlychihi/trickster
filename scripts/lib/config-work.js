// Work profiles (#813): the knobs of normal and night. Optional keys, merged down to each profile's four knobs. Tests: test/unit/work-profiles*.test.js.
// #1101 (docs/specs/agents-per-profile.md): the kinds of trickster's agents with their shipped model and effort (equal to
// the agents' files, a test) and the setting `agents.<kind>`; here, not a file of its own, for the hooks' module budget
const MODELS = ["haiku", "sonnet", "opus", "fable"];
const EFFORTS = ["low", "medium"];
const SHIPPED = Object.fromEntries([
  ["sonnet", "medium", ["builder", "test-writer", "card-reviewer", "ci-fixer", "pr-shipper", "module-reviewer", "spec-writer"]],
  ["opus", "medium", ["security-reviewer", "spec-reviewer", "ux-reviewer"]],
  ["sonnet", "low", ["docs-checker", "researcher", "retro"]],
  ["haiku", "low", ["explore-cheap", "prompt-reader", "qa-runner"]],
].flatMap(([model, effort, kinds]) => kinds.map((kind) => [kind, { model, effort }])));

// #1417: a knob's `direction` says which change loosens no safety check (loosens below)
const most = (kind) => (kind === "builder"
  ? { type: "custom", check: (_, at) => [`${at}: the builders' number is work.profiles.<name>.builders`] }
  : { type: "integer", min: 1, max: 8, direction: "any" });
const one = (kind) => ({ type: "object", required: [], keys: { model: { type: "enum", values: MODELS }, effort: { type: "enum", values: EFFORTS }, most: most(kind) } });
const AGENTS = { type: "object", required: [], keys: Object.fromEntries(Object.keys(SHIPPED).map((kind) => [kind, one(kind)])),
  test: (value) => Object.keys(value).every((kind) => Object.hasOwn(SHIPPED, kind)), says: `the kinds are ${Object.keys(SHIPPED).join(", ")}` };

/** The lines that say what to start with, so the first start is right: one per set kind (`only`: that kind's alone) */
function startLines(agents, only) {
  return Object.entries(agents || {}).filter(([kind, set]) => (!only || kind === only) && (set?.model || set?.effort))
    .map(([kind, set]) => `start ${kind} with ${[set.model && `model: ${set.model}`, set.effort && `effort: ${set.effort}`].filter(Boolean).join(", ")}`);
}

const NAMES = ["normal", "night"];
const PLAN_DEFAULTS = { cleanup: "on", waitDays: 7, messageLines: 6, chatTitles: "off", partItems: 4, partLines: 150, quietMinutes: 10, collectQuietMinutes: 30, archiveDays: 14, pointsDays: 14, recap: "auto", maxMemory: 40 };
const DEFAULTS = {
  profiles: {
    normal: { shortLines: 150, builders: 2, heavy: "heavySlots", priority: "normal", stories: 6, builderCheck: "new", specCases: "block", specReady: "block", staleSpecs: "block", refinement: "ask", uxFindings: { proposals: 3, rounds: 1 } },
    night: { shortLines: 0, builders: 2, heavy: "heavySlots", priority: "normal", stories: 8, builderCheck: "related", specCases: "block", specReady: "block", staleSpecs: "block", refinement: "never", uxFindings: { proposals: 3, rounds: 1 }, until: "12:00" },
  },
};
for (const name of NAMES) Object.assign(DEFAULTS.profiles[name], PLAN_DEFAULTS, { codexReviews: [], wideRun: "refuse" });
// #910, #906: `docs: { growth, sizes, fold }` (sizes in KB); read through docsOf, so no profile table changes
const DOC_SIZES = { spec: 15, rule: 6, skill: 6, agent: 6, doc: 15 };
const DOC_KINDS = Object.keys(DOC_SIZES);
const heavy = { type: "custom", direction: "any", check: (value, at) => (value === "heavySlots" || (Number.isInteger(value) && value >= 1 && value <= 8) ? [] : [`${at}: must be "heavySlots" or an integer from 1 to 8 (${JSON.stringify(value)})`]) };
const lessonMin = { type: "custom", check: (value, at) => (value === 0 || (Number.isInteger(value) && value >= 2 && value <= 20) ? [] : [`${at}: lessonMin must be 0 (off) or an integer from 2 to 20 (${JSON.stringify(value)})`]) }; // #891
const chatTitles = { type: "custom", direction: "any", check: (value, at) => (value === "on" || value === "off" ? [] : [`${at}: must be "on" or "off" (${JSON.stringify(value)})`]) }; // #988
const until = { type: "custom", direction: "any", check: (value, at) => (typeof value === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(value) ? [] : [`${at}: must be HH:MM, 24 h (${JSON.stringify(value)})`]) }; // #1072: a night's end
const archiveDays = { type: "custom", check: (value, at) => (value === 0 || (Number.isInteger(value) && value >= 7 && value <= 365) ? [] : [`${at}: archiveDays must be 0 (off) or an integer from 7 to 365 (${JSON.stringify(value)})`]) }; // #1175
const pointsDays = { type: "custom", check: (value, at) => (value === 0 || (Number.isInteger(value) && value >= 7 && value <= 90) ? [] : [`${at}: pointsDays must be 0 (off) or an integer from 7 to 90 (${JSON.stringify(value)})`]) }; // #689
const knobs = { type: "object", required: [], keys: { builders: { type: "integer", min: 0, max: 8, direction: "any" }, heavy, priority: { type: "enum", values: ["low", "normal"], direction: "any" }, stories: { type: "integer", min: 1, max: 20, direction: "any" }, builderCheck: { type: "enum", values: ["new", "none", "related", "touched", "all"], direction: { none: ["new", "touched", "all"], new: ["touched", "all"], related: ["touched", "all"], touched: ["all"] } }, specCases: { type: "enum", values: ["block", "warn"], direction: "down" }, // #896
  builderCheckOn: { type: "enum", values: ["pc", "github"] },
  wideRun: { type: "enum", values: ["refuse", "allow"], direction: "down" }, // #1208: a whole test run on this PC where GitHub checks (hooks/wide-run.js)
  shortLines: { type: "integer", min: 0, direction: "down" }, // #973: a text change of at most this many lines takes the short path; 0: off
  until, // #1072: the night profile's end (HH:MM)
  messageLines: { type: "integer", min: 0, max: 30, direction: "any" }, // #339: the lines of a message to the user (rule chat-messages); 0: no limit, no reminder
  maxMemory: { type: "integer", min: 1, max: 100, direction: "down" }, // #1260: the agents' test runs on this PC, percent of its memory together; 100: off
  partItems: { type: "integer", min: 0 }, // #987: build items a spec part may have; 0: no parts check
  partLines: { type: "integer", min: 0 }, // #1427: estimated code lines over which a spec proposes parts; 0: off
  quietMinutes: { type: "integer", min: 0, max: 240, direction: "any" }, // #983: minutes an agent or background command is quiet before the orchestrator asks; 0: off
  collectQuietMinutes: { type: "integer", min: 1, max: 240 }, // #1283: an agent quiet this long no longer blocks a Codex collect
  recap: { type: "enum", values: ["auto", "ask"], direction: "any" }, // #1010: ask: the recap only on request
  archiveDays, // #1175: a story done this many days keeps only its row in stories.json; 0: nothing more is archived
  pointsDays, // #689: an open point unchecked this many days is checked before its story starts; 0: off
  chatTitles, // #988: the titles line under a reply that names a story or PR bare
  runTokens: { type: "enum", values: ["off", "on"], direction: "any" },
  waitDays: { type: "integer", min: 0, max: 90, direction: "any" }, // #931: a hold in words is asked again after this many days (7, 14, 28); 0 asks never
  cleanup: { type: "enum", values: ["on", "local", "off"] }, // #877: a merge removes the story's folder, local branch and GitHub branch (on), not the GitHub branch (local), nothing (off)
  specReady: { type: "enum", values: ["block", "warn"], direction: "down" }, refinement: { type: "enum", values: ["always", "ask", "never"], direction: "down" }, // #857
  staleSpecs: { type: "enum", values: ["block", "warn"], direction: "down" }, // #894
  lessonMin, uxFindings: { type: "object", required: [], keys: { proposals: { type: "integer", min: 1, max: 10 }, rounds: { type: "integer", min: 0, max: 3 } } }, // #892, #1181
  docs: { type: "object", required: [], keys: { growth: { type: "enum", values: ["block", "warn", "off"] }, // #910
    fold: { type: "enum", values: ["on", "ask", "off"] }, // #906
    sizes: { type: "object", required: [], keys: Object.fromEntries(DOC_KINDS.map((kind) => [kind, { type: "integer", min: 1, max: 1000 }])) } } },
  codexNever: { type: "array", items: { type: "enum", values: ["screen", "prompts", "risky"] } }, codexPromptPaths: { type: "array", items: { type: "string" } }, // #889
  codexReviews: { type: "array", items: { type: "enum", values: ["card", "security"] } }, // #1025: local, off by default
  agents: AGENTS, // #1101: model, effort and number per kind of agent
  handoffDir: { type: "string", test: (value) => require("../story/handoff-folder").validFolder(value), says: "must be a relative path inside the repository" },
} }; // #863, #873
const SCHEMA = { type: "object", required: [], keys: {
  profiles: { type: "object", required: [], keys: Object.fromEntries(NAMES.map((name) => [name, knobs])) },
} };

/** Does `to` loosen a safety check against `from`? "any": never; "down": later or bigger does; a map: only its moves do not;
 * a knob without a direction: every change does (#1417) */
function loosens(schema, from, to) {
  const direction = schema?.direction;
  if (direction === "any" || JSON.stringify(from) === JSON.stringify(to)) return false;
  if (direction === "down") return schema.values ? !(schema.values.indexOf(to) < schema.values.indexOf(from)) : !(to < from);
  return !direction?.[from]?.includes(to);
}

/** #1092: the removed `isolation` Codex kind is dropped wherever an old list is read; an emptied list stays empty */
const dropKind = (list) => (Array.isArray(list) && list.includes("isolation") ? list.filter((one) => one !== "isolation") : list);
/** A config's raw value without it, the same object when there is nothing to drop */
function dropIsolation(raw) {
  const profiles = raw?.work?.profiles;
  if (!Object.values(profiles || {}).some((one) => dropKind(one?.codexReviews) !== one?.codexReviews)) return raw;
  const next = structuredClone(raw);
  for (const one of Object.values(next.work.profiles)) if (one?.codexReviews) one.codexReviews = dropKind(one.codexReviews);
  return next;
}

/** REPAIRS step (migrations.js): the Codex kind goes from the config and the clone's settings; facts are never rewritten */
const REPAIR_ISOLATION = {
  notice: (raw) => (dropIsolation(raw) === raw ? null : "removed isolation from codexReviews: the security-reviewer makes the isolation checks now"),
  config: (raw) => dropIsolation(raw),
  state: (dir) => {
    const Store = require("./main-checkout").cloneSettings;
    const listed = (entries) => Object.entries(entries).filter(([key, entry]) => key.endsWith(".codexReviews") && dropKind(entry?.value) !== entry?.value);
    const state = Store.readState(dir);
    if (state.why) return `${state.why}: left as it is (isolation in codexReviews is ignored)`;
    if (!listed(state.entries).length) return null;
    try {
      Store.update(dir, (entries) => { for (const [, entry] of listed(entries)) entry.value = dropKind(entry.value); });
    } catch (error) { return `settings.json not repaired (${error.message}): isolation in codexReviews is ignored`; }
    return "removed isolation from this clone's codexReviews settings (settings.json)";
  },
};

/** A config's raw value without the parts removed in #1438 and #1228, the same object when there is nothing to drop */
const GONE_AGENTS = ["tracker", "screens-checker"];
/** An agents object without them, the same value when it holds none */
const dropAgents = (agents) => (GONE_AGENTS.some((kind) => agents?.[kind] !== undefined) ? Object.fromEntries(Object.entries(agents).filter(([kind]) => !GONE_AGENTS.includes(kind))) : agents);
function dropGone(raw) {
  if (raw?.traps === undefined && !Object.values(raw?.work?.profiles || {}).some((one) => GONE_AGENTS.some((kind) => one?.agents?.[kind] !== undefined))) return raw;
  const { traps, ...next } = structuredClone(raw);
  for (const one of Object.values(next.work?.profiles || {})) for (const kind of GONE_AGENTS) delete one?.agents?.[kind];
  return next;
}

// #1483 (docs/specs/ship-simpler.md): the merge choices that went, as [config key, the value that goes (unset: any), what changes]
const SHIP_GONE = [
  ...["trainMax", "trainWaitMinutes", "trainRebuilds"].map((name) => [`merge.${name}`, undefined, "the merge train is gone"]),
  ...["syncMax", "syncScope", "syncTimeoutSeconds"].map((name) => [`merge.${name}`, undefined, "the catch-up after a merge is gone"]),
  ["merge.behindOk", undefined, "a behind PR with no shared file now merges (also where it was off)"],
  ["work.awayMerge", undefined, "away merging follows autoMerge alone (also where it was none or train)"],
  ...["quick", "standard", "strict"].map((name) => [`prGate.profiles.${name}.proof`, undefined, "the proof follows prGate.ci alone"]),
];
const at = (raw, parts) => parts.reduce((node, part) => node?.[part], raw);
// an empty `merge` block goes too: the format allowed it
const heldShip = (raw) => [...SHIP_GONE, ...(raw?.merge && !Object.keys(raw.merge).length ? [["merge", undefined, "the merge settings are gone"]] : [])]
  .filter(([key, value]) => { const held = at(raw, key.split(".")); return held !== undefined && (value === undefined || held === value); });
/** A config's raw value without them, the same object when there is nothing to drop; an emptied `merge` goes */
function dropShip(raw) {
  const held = heldShip(raw);
  if (!held.length) return raw;
  const next = structuredClone(raw);
  for (const [key] of held) { const parts = key.split("."), last = parts.pop(); delete at(next, parts)[last]; }
  if (next.merge && !Object.keys(next.merge).length) delete next.merge;
  return next;
}
/** A clone setting of a removed key: skipped when read, deleted by update */
const goneShip = (key) => SHIP_GONE.some(([gone, value]) => gone === key && value === undefined);

/** Keys of removed parts, dropped at every read: a branch or worktree keeps its old config until the update's PR merges */
const dropOld = (raw) => dropShip(dropGone(dropIsolation(raw)));

/** REPAIRS step (migrations.js): the removed merge choices go from the config and the clone's settings, a notice per key */
const REPAIR_SHIP = {
  notice: (raw) => heldShip(raw).map(([key, , why]) => `removed ${key}: ${why}`).join("; ") || null,
  config: (raw) => dropShip(raw),
  state: (dir) => {
    const Store = require("./main-checkout").cloneSettings;
    const state = Store.readState(dir);
    if (state.why) return `${state.why}: left as it is`;
    const keys = Object.keys(state.entries).filter(goneShip);
    if (!keys.length) return null;
    try { Store.update(dir, (entries) => { for (const key of keys) delete entries[key]; }); } catch (error) { return `settings.json not repaired (${error.message})`; }
    return `removed from this clone's settings.json: ${keys.join(", ")}`;
  },
};

/** REPAIRS step (migrations.js): the deny rules of the story branches, which would still refuse such a push */
const REPAIR_STORY_DENY = {
  settings: (raw) => {
    const deny = raw.permissions?.deny, kept = deny?.filter((rule) => !/^(?:Bash|PowerShell)\(git push \*[Ss]tory\/\*\)$/.test(rule));
    return !deny || kept.length === deny.length ? raw : { ...raw, permissions: { ...raw.permissions, deny: kept } };
  },
};

/** REPAIRS step (migrations.js): the trap queue's key and the gone agents go from the config and the clone's settings */
const REPAIR_GONE = {
  notice: (raw) => (dropGone(raw) === raw ? null : "removed traps, agents.tracker and agents.screens-checker: those parts are gone"),
  config: (raw) => dropGone(raw),
  state: (dir) => {
    const Store = require("./main-checkout").cloneSettings;
    const gone = (key) => /^(traps|work\.profiles\.\w+\.agents\.(tracker|screens-checker))(\.|$)/.test(key);
    const state = Store.readState(dir);
    if (state.why) return `${state.why}: left as it is`;
    const whole = (entries) => Object.entries(entries).filter(([key, entry]) => key.endsWith(".agents") && dropAgents(entry?.value) !== entry?.value);
    if (!Object.keys(state.entries).some(gone) && !whole(state.entries).length) return null;
    try {
      Store.update(dir, (entries) => {
        for (const key of Object.keys(entries).filter(gone)) delete entries[key];
        for (const [, entry] of whole(entries)) entry.value = dropAgents(entry.value);
      });
    } catch (error) { return `settings.json not repaired (${error.message})`; }
    return "removed the same keys from this clone's settings (settings.json)";
  },
};

/** Format 21 (#1181): { big, small } counted faults, { proposals, rounds } replaces them; both 0 stays off. The same object when nothing to do */
function uxKnob(value) {
  if (value?.big === undefined && value?.small === undefined) return value;
  const { big = 3, small = 3, ...rest } = value;
  const most = Math.max(big, small);
  return most ? { ...rest, proposals: Math.min(most, 3), rounds: 1 } : { ...rest, rounds: 0 };
}
const oldProfiles = (raw) => Object.entries(raw?.work?.profiles || {}).filter(([, one]) => uxKnob(one?.uxFindings) !== one?.uxFindings);
const UX_FINDINGS = {
  to: 21,
  notice: (raw) => oldProfiles(raw).map(([name, one]) => { const next = uxKnob(one.uxFindings); return `work.profiles.${name}.uxFindings is now { proposals: ${next.proposals ?? 3}, rounds: ${next.rounds} }`; }).join("; ") || null,
  config: (raw) => {
    if (!oldProfiles(raw).length) return raw;
    const next = structuredClone(raw);
    for (const [name] of oldProfiles(raw)) next.work.profiles[name].uxFindings = uxKnob(next.work.profiles[name].uxFindings);
    return next;
  },
  state: (dir) => { // this clone's own values (settings.json)
    const Store = require("./main-checkout").cloneSettings;
    const old = (entries) => Object.entries(entries).filter(([key, entry]) => key.endsWith(".uxFindings") && uxKnob(entry?.value) !== entry?.value);
    const state = Store.readState(dir);
    if (state.why) return `${state.why}: left as it is (check uxFindings in settings.json)`;
    if (!old(state.entries).length) return null;
    try { Store.update(dir, (entries) => { for (const [, entry] of old(entries)) entry.value = uxKnob(entry.value); }); } catch (error) { return `settings.json not migrated (${error.message})`; }
    return "this clone's uxFindings settings are now proposals and rounds";
  },
};

/** Format 27 (#1228): rounds 0 limited the whole design check until now; a notice only, nothing is rewritten */
const ROUNDS_NOTICE = "uxFindings.rounds 0 now only means no suggestions: screen changes are checked again; ui.uxReviewer: false turns the check off";
const ROUNDS_ZERO = {
  to: 27,
  report: true,
  notice: (raw) => (raw.ui && raw.ui.uxReviewer !== false && Object.values(raw.work?.profiles || {}).some((one) => one?.uxFindings?.rounds === 0) ? ROUNDS_NOTICE : null),
  config: (raw) => raw,
  state: (dir) => { // this clone's own values (settings.json)
    const { entries } = require("./main-checkout").cloneSettings.readState(dir);
    const zero = ([key, entry]) => (key.endsWith(".uxFindings") && entry?.value?.rounds === 0) || (key.endsWith(".uxFindings.rounds") && entry?.value === 0);
    return Object.entries(entries || {}).some(zero) ? ROUNDS_NOTICE : null;
  },
};

/** The table with every default; `storiesSet` names the profiles whose `stories` the file sets (the cap's precedence, value 13) */
function withDefaults(raw = {}) {
  const work = structuredClone(DEFAULTS);
  for (const name of NAMES) work.profiles[name] = { ...work.profiles[name], ...structuredClone(raw.profiles?.[name]), uxFindings: { ...work.profiles[name].uxFindings, ...raw.profiles?.[name]?.uxFindings } };
  work.storiesSet = NAMES.filter((name) => raw.profiles?.[name]?.stories !== undefined);
  work.builderCheckOnSet = NAMES.filter((name) => raw.profiles?.[name]?.builderCheckOn !== undefined);
  return work;
}

/** The spec-use-case strictness of the committed `normal` profile (the cheap gates: a local green is a CI green, #896) */
const specCasesOf = (work) => work?.profiles?.normal?.specCases ?? DEFAULTS.profiles.normal.specCases;

/** The docs settings of the committed `normal` profile, defaults filled in (#910, #906) */
const docsOf = (work) => {
  const own = work?.profiles?.normal?.docs;
  return { growth: own?.growth ?? "block", sizes: { ...DOC_SIZES, ...own?.sizes }, fold: own?.fold ?? "on" };
};

module.exports = { loosens, MODELS, SHIPPED, startLines, NAMES, DEFAULTS, SCHEMA, withDefaults, specCasesOf, docsOf, dropKind, dropOld, goneShip, REPAIR_ISOLATION, REPAIR_GONE, REPAIR_SHIP, REPAIR_STORY_DENY, UX_FINDINGS, ROUNDS_ZERO, dropAgents };
