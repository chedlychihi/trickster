// trickster.config.json ("## Config file"): read from the project root (a Windows editor's BOM
// and CRLF line ends accepted), checked against the schema below (an unknown key, a bad type or a missing value is
// refused, naming the key path), then given every default. Tests: test/lib/phase2-config.test.js.
const fs = require("node:fs");
const path = require("node:path");

const CONFIG_FILE = "trickster.config.json";
const FORMAT = 25; // the newest config format this package reads; `trickster update` migrates older ones (lib/migrations.js)
const MODES = ["Light", "Normal", "Turbo", "Away"];
const { KINDS: STORY_KINDS, coreStage } = require("../story/stages");
const { KINDS: FACT_KINDS, STORYLESS } = require("../story/facts");
const { stageRepair } = require("./stage-repair");
const { isThemeToken, isThemeValue } = require("../dashboard/tokens"); const PLANNER = require("./config-planner");
const Router = require("./config-router"); const TOOLS = require("./config-tools"); const KnownErrors = require("./known-errors-config"); // prGate.router (#300); tools, graph (#377); knownErrors (#378)
const Workflow = require("./config-workflow"); const CI = require("./config-ci"); // prGate.ci (#644)
const Own = require("./own-agents"); const Profiles = require("./config-profiles"); const Work = require("./config-work"); // #813

class ConfigError extends Error {
  constructor(message, errors = [message]) {
    super(message);
    this.name = "ConfigError";
    this.errors = errors;
  }
}

// git check-ref-format's rules for a branch name, in short
const isBranch = (name) => typeof name === "string" && name.length > 0 && !/[\s~^:?*[\\\x00-\x1f\x7f]|\.\.|\/\/|@\{|^[-/]|\/$|\.$|\.lock$|(^|\/)\./.test(name);
/** A relative folder that stays inside the main checkout (no drive, no root, no `..`) */
const isInside = (dir) => typeof dir === "string" && dir.trim() !== "" && !path.win32.isAbsolute(dir) && !path.posix.isAbsolute(dir) && !/^[A-Za-z]:/.test(dir) && !dir.split(/[\\/]/).includes("..");
const isRegex = (text) => { try { new RegExp(text); return true; } catch { return false; } }; // the compile error is the answer

const str = { type: "string" };
const bool = { type: "boolean" };
const int = (min, max = Infinity) => ({ type: "integer", min, max });
const list = (items) => ({ type: "array", items });
const obj = (keys, required = []) => ({ type: "object", keys, required });
const oneOf = (values) => ({ type: "enum", values });
const rule = (base, test, says) => ({ ...base, test, says });
const date = rule(str, (value) => /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value, "must be YYYY-MM-DD");
const referenceName = rule(str, (value) => /^[a-z0-9-]{1,40}$/.test(value), "must be a slug of 1-40 lowercase letters, digits or -");
const rejectedName = rule(str, (value) => /^[a-z0-9-]{1,40}$/i.test(value), "must be a slug of 1-40 letters, digits or -");
const httpsLink = rule(str, (value) => /^https:\/\//.test(value) && URL.canParse(value) && new URL(value).hostname !== "", "must be an https:// URL");
const httpUrl = { ...rule(str, (value) => /^https?:\/\//.test(value) && URL.canParse(value) && new URL(value).hostname !== "", "must be an http:// or https:// URL"), showValue: false };
// A name some table is looked up by: never an Object.prototype key (constructor, toString, …)
const plain = (value) => !(value in Object.prototype);

const branch = rule(str, isBranch, "not a valid git branch name");
const prefix = rule(str, (value) => /^[A-Za-z0-9][A-Za-z0-9-]*$/.test(value) && plain(value), "must be a word like feature (letters, digits, -; no Object.prototype name)");
// A lane name is a key of the lane cache: a word, so never __proto__ or another prototype name
const laneName = rule(str, (value) => /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(value) && plain(value), "must be a word like unit (letters, digits, . _ -; not first _ or .; no Object.prototype name)");
const positive = rule({ type: "number" }, (value) => Number.isFinite(value) && value > 0, "must be a positive number");
const LANE = { name: laneName, command: str, files: list(str), testGlob: Workflow.testGlob, parts: Workflow.parts, junit: str, cache: bool, lock: bool, lockGroup: laneName, lockWaitSeconds: positive, timeoutMinutes: int(1, 1440), alone: bool,
  failCount: rule(str, isRegex, "not a valid regular expression") };
// #706: false (one lane at a time), true (by processor count) or the most lanes at once
const parallel = { type: "custom", check: (value, at) => (typeof value === "boolean" || (Number.isInteger(value) && value >= 1 && value <= 8) ? [] : [`${at}: must be true, false or an integer from 1 to 8 (${JSON.stringify(value)})`]) };
// A project's own story or fact kind: a lowercase word (shown on the story, may name a branch prefix)
const kindName = rule(str, (value) => /^[a-z][a-z0-9-]*$/.test(value) && plain(value), "must be a lowercase word like review (letters, digits, -; no Object.prototype name)");
const EXTENSION = {
  page: obj({ name: str, module: str }, ["name", "module"]),
  lane: obj(LANE, ["name", "command", "files"]),
  agents: obj({ dir: str }, ["dir"]),
  skills: obj({ dir: str }, ["dir"]),
  agent: Own.SCHEMA,
  stage: obj({ name: rule(str, plain, "must not be an Object.prototype name"), after: str, endsWith: str, line: str }, ["name", "after", "endsWith"]), // line: one plain-words line for the workflow map (#874)
  importer: obj({ name: str, module: str }, ["name", "module"]),
  kind: obj({ name: kindName, like: str }, ["name", "like"]), // a story kind behaving as `like` for the gates
  fact: obj({ name: kindName, requires: list(str) }, ["name"]), // a fact kind; requires: the data it can't do without
  // the schema only; loading it and refusing a safety gate come in phase 4 (spec, "Overrides")
  override: obj({
    replaces: rule(str, (value) => /^(agent|skill|rule):[A-Za-z0-9._-]+$/.test(value), "must be agent:<name>, skill:<name> or rule:<name>"),
    file: rule(str, isInside, "must be a relative file inside the main checkout"),
  }, ["replaces", "file"]),
};

const VERSION_NUMBER = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;
const SCHEMA = obj({
  version: rule(int(1), (value) => value <= FORMAT, `config format newer than this package knows (${FORMAT}): update trickster`),
  channel: oneOf(["stable", "release", "dev"]), // "release": the old name of stable, read as stable; dev: merge tags <next>-dev.<N> (setup-install)
  // the exact version lives in <state>/pkg/current.json; `trickster` is the format-13 pin until migrated
  trickster: rule(str, (value) => value === "dev" || VERSION_NUMBER.test(value), 'must be a version number like 1.0.0, or "dev"'),
  minVersion: rule(str, (value) => VERSION_NUMBER.test(value), "must be a version number like 1.0.0"),
  pin: rule(str, (value) => VERSION_NUMBER.test(value), "must be a version number like 1.0.0"),
  project: obj({ name: str, owner: str, brief: str, goals: str }),
  branches: obj({ base: branch, live: branch, protected: list(branch), prefixes: list(prefix) }),
  lanes: list(obj(LANE, ["name", "command", "files"])),
  fallbackLane: str,
  releaseRunsAll: bool,
  agentsBand: bool, // #937: the band above the message box (hooks/band), top level; not under ui, which turns the picture gates on
  heavySlots: { ...int(1, 8), direction: "any" }, // the most heavy jobs at once (1 total under load; Light limits its own session to 1)
  load: obj({ minUsablePercent: int(0, 100), maxBusyPercent: int(1, 100), timeoutFactor: int(1, 10) }), // #714: when the machine counts as loaded
  env: obj({ pass: list(rule(str, (value) => /^[A-Za-z_][A-Za-z0-9_]*$/.test(value), "must be an environment variable name")) }),
  ui: obj({ screenshotLane: obj({ command: str, url: str, pages: { type: "custom", check: require("./config-pages").errors } }, ["command", "url"]), lookStep: bool, uxReviewer: bool, browser: str,
    reference: obj({ url: httpUrl, pages: list(str) }, ["url"]), files: list(str), tokens: rule(str, (value) => isInside(value) && /\.(css|js|cjs)$/.test(value), "must be a .css, .js or .cjs file path inside the repository") }),
  runtime: obj({ shortTemp: bool, parallelLanes: parallel, paths: list(str), protected: list(str), docsMap: { type: "map", values: str }, scanRoots: list(str) }),
  state: obj({ dir: rule(str, isInside, "must be a relative folder inside the main checkout"), retentionDays: int(1) }),
  audit: obj({ longDocsExempt: list(str) }),
  check: obj({ replayRedOnBase: bool }), // #837, docs/specs/replay-red-lane.md
  lint: obj({ maxLines: int(0), specMarker: bool }), // #760, docs/specs/lint-settings.md
  docs: obj({ homes: list(rule(str, (value) => isInside(value), "must be a relative folder inside the repository")) }), // #910, docs/specs/docs-size-check.md
  tests: obj({ slowFileSeconds: int(1), onFinding: oneOf(["story", "report", "off"]) }), // #704, docs/specs/test-health.md
  prGate: obj({ localCheck: str, status: str, redLogBytes: int(1), testsFirst: list(prefix), prTemplate: str, requiredChecks: list(str), hotfixPaths: list(str), /* #1314: set, a hotfix's code file must match one */ router: Router.SCHEMA, profiles: Profiles.SCHEMA, ...CI.SCHEMA }),
  devEnv: obj({ start: str, perWorktree: str, worktreeRoot: str, linkDirs: list(str) }),
  dashboard: obj({ port: { type: "nullable", item: int(1, 65535) }, /* null: derived per clone (#1065) */ wip: { type: "map", values: int(1, 99) },
    stageHints: { type: "map", values: rule(str, (value) => value.length <= 120, "must be at most 120 characters") } }),
  stories: obj({ staleDays: int(1), doneDays: int(1), caps: obj({ mains: int(1), /* dropped in format 20, still read */ inFlightPerMain: int(1), inFlight: int(1), openPerMain: int(1) }), doneWhenMax: int(1, 5) }), knownErrors: KnownErrors.SCHEMA, traps: obj({ file: str }), sweep: obj({ quickWins: int(1), perSection: int(1) }),
  tracks: { type: "map", values: obj({ paths: list(str), words: list(str) }) },
  codex: obj({ enabled: oneOf(["auto", true, false]), worktreeRoot: str, timeoutMinutes: rule({ type: "number" }, (value) => Number.isFinite(value) && value > 0 && value <= 1440, "must be minutes above 0, at most 1440") }),
  modes: obj({ default: oneOf([...MODES, "Night"]), awayLengths: rule(list({ type: "number" }), (value) => value.length > 0 && value.every((hours) => hours > 0), "must be a list of hours above 0"),
    morning: rule(str, (value) => /^([01]\d|2[0-3]):[0-5]\d$/.test(value), "must be a time like 08:00"),
    usageCap: int(50, 100) }), // percent of the weekly plan limit: no new build, test-writer or Codex job at or over it (#449)
  playbook: obj({ team: str, owner: str }), work: Work.SCHEMA,
  ...TOOLS.SCHEMA,
  ...Workflow.SCHEMA,
  references: list(obj({ name: referenceName, link: httpsLink,
    areas: rule(list(str), (value) => value.length > 0, "must have one or more areas"),
    researched: { type: "nullable", item: date } }, ["name", "link", "areas", "researched"])),
  referencesRejected: list(obj({ name: rejectedName,
    reason: rule(str, (value) => value.length <= 200 && !/[\r\n\u2028\u2029]/.test(value), "must be one line, at most 200 characters"),
    date }, ["name", "reason", "date"])),
  referenceMaxAgeDays: int(1), ...require("./config-merge").SCHEMA, learn: require("./config-learn").SCHEMA, handoff: require("./config-handoff").SCHEMA, ...PLANNER.SCHEMA, // merge --train (docs/specs/merge-train.md); learn, handoff: config-learn.js, config-handoff.js; planner: lib/config-planner.js
  changelog: obj({ fragments: { type: "disabled", item: rule(str, isInside, "must be a relative folder inside the repository") } }), // #668: false = direct CHANGELOG.md edits
  extensions: list({ type: "extension" }),
});
// Optional theme entries share their name and value rules with the dashboard's style output.
SCHEMA.keys.dashboard.keys.theme = { type: "map", keys: rule(str, isThemeToken, "unknown theme token"),
  values: rule(str, isThemeValue, "must be a safe CSS token value of up to 200 characters") };

const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);

const check = require("./config-check")(EXTENSION);

/** Every problem of a parsed config, as "<key path>: <problem>"; [] when it is valid */
function validateConfig(raw) {
  raw = Work.dropIsolation(raw);
  const errors = [];
  check(SCHEMA, raw, "", errors);
  if (raw.trickster === "dev" && raw.channel !== "dev") errors.push('trickster: "trickster": "dev" needs "channel": "dev"');
  if (errors.length) return errors;
  errors.push(...CI.errors(raw.prGate));
  errors.push(...Profiles.errors(raw.prGate));
  const columns = require("../story/stages").stagesOf(raw.extensions || []).stages.filter((one) => !["inbox", "done", "hold"].includes(one.id) && !(one.extension && one.after === "merge")).map((one) => one.id);
  for (const key of ["wip", "stageHints"]) for (const stage of Object.keys(raw.dashboard?.[key] || {})) {
    if (!columns.includes(stage)) errors.push(`dashboard.${key}.${stage}: must name a Board column`);
  }
  errors.push(...Workflow.partsErrors(raw.lanes, "lanes"), ...Workflow.partsErrors((raw.extensions || []).filter((one) => one.kind === "lane"), "extensions"));
  // Across keys: lane names unique (the extensions' lanes too), the fallback lane one of them
  const seen = new Set();
  (raw.lanes || []).forEach((lane, index) => { if (seen.has(lane.name)) errors.push(`lanes[${index}].name: lane ${lane.name} twice`); seen.add(lane.name); });
  (raw.extensions || []).forEach((item, index) => { if (item.kind === "lane") { if (seen.has(item.name)) errors.push(`extensions[${index}].name: lane ${item.name} twice`); seen.add(item.name); } });
  if (raw.fallbackLane !== undefined && !seen.has(raw.fallbackLane)) errors.push(`fallbackLane: no lane ${raw.fallbackLane}`);
  // a worktree inside the state folder: its links would make every update's backup of the state fail
  const folder = (dir) => path.posix.normalize(String(dir).replace(/\\/g, "/")).replace(/\/+$/, "").toLowerCase();
  const stateFolder = folder(raw.state?.dir ?? DEFAULTS.state.dir);
  if (raw.devEnv?.worktreeRoot !== undefined && `${folder(raw.devEnv.worktreeRoot)}/`.startsWith(`${stateFolder}/`)) errors.push(`devEnv.worktreeRoot: ${raw.devEnv.worktreeRoot} is inside the state folder ${raw.state?.dir ?? DEFAULTS.state.dir}: choose a folder outside it`);
  // A kind, fact or agent extension: never a core one, never twice; a kind's like a core kind or a branch prefix; a stage
  // ends with a core fact kind or a fact extension
  const core = { kind: STORY_KINDS, fact: [...FACT_KINDS, ...STORYLESS], get agent() { return Own.takenNames(); } };
  const named = { kind: new Set(), fact: new Set(), agent: new Set() };
  const likes = [...STORY_KINDS, ...(raw.branches?.prefixes || DEFAULTS.branches.prefixes)];
  (raw.extensions || []).forEach((item, index) => {
    if (!Object.hasOwn(core, item.kind)) return;
    const at = `extensions[${index}]`;
    if (core[item.kind].includes(item.name)) errors.push(`${at}.name: ${item.name} is a core ${{ kind: "story kind", fact: "fact kind", agent: "agent" }[item.kind]}`);
    else if (named[item.kind].has(item.name)) errors.push(`${at}.name: ${item.kind} extension ${item.name} twice`);
    named[item.kind].add(item.name);
    if (item.kind === "kind" && !likes.includes(item.like)) errors.push(`${at}.like: must be a core kind or a branch prefix (${likes.join(", ")})`);
  });
  (raw.extensions || []).forEach((item, index) => {
    if (item.kind !== "stage") return;
    const after = coreStage(item.after);
    const repair = stageRepair(item, named.fact);
    if (after && ["done", "hold"].includes(after.id)) errors.push(`extensions[${index}].after: ${repair.problem}`);
    if (!FACT_KINDS.includes(item.endsWith) && !named.fact.has(item.endsWith)) {
      const fix = repair.problem || `add { "kind": "fact", "name": ${JSON.stringify(repair.name)} }; trickster update adds it${repair.name !== item.endsWith ? ` and rewrites endsWith to ${JSON.stringify(repair.name)}` : ""}`;
      errors.push(`extensions[${index}].endsWith: ${item.endsWith} is no core fact kind and no fact extension (${fix})`);
    }
  });
  return errors;
}

const DEFAULTS = {
  version: 1,
  channel: "stable",
  project: {},
  branches: { base: "dev", live: "main", prefixes: ["feature", "fix", "chore", "docs"] }, // protected: live + base
  lanes: [],
  fallbackLane: null,
  releaseRunsAll: true,
  agentsBand: true,
  heavySlots: 2,
  load: { minUsablePercent: 50, maxBusyPercent: 50, timeoutFactor: 3 },
  env: { pass: [] },
  ui: null, // no UI: no screenshot lane, no look step
  runtime: { shortTemp: false, parallelLanes: false, paths: [], protected: [], docsMap: {}, scanRoots: [] },
  state: { dir: ".trickster", retentionDays: 30 },
  audit: { longDocsExempt: ["CHANGELOG.md"] },
  check: { replayRedOnBase: true },
  lint: { maxLines: 0, specMarker: false }, // 0: no line limit
  tests: { slowFileSeconds: 100, onFinding: "story" },
  prGate: { localCheck: "trickster check", status: "local checks", redLogBytes: 65536, testsFirst: ["feature", "fix"], prTemplate: ".github/pull_request_template.md", requiredChecks: [], router: Router.DEFAULTS, profiles: Profiles.DEFAULTS, ...CI.DEFAULTS },
  devEnv: { start: null, perWorktree: null, worktreeRoot: ".claude/worktrees", linkDirs: [] },
  dashboard: { port: null },
  stories: { staleDays: 14, caps: { inFlightPerMain: 2 }, doneWhenMax: 5 }, sweep: { quickWins: 3, perSection: 4 },
  codex: { enabled: "auto", worktreeRoot: null },
  modes: { awayLengths: [1, 3, 5], morning: "08:00", usageCap: 85 }, work: Work.DEFAULTS,
  playbook: { team: "docs/rules/team-playbook.md", owner: "docs/rules/owner-playbook.md" },
  ...structuredClone(TOOLS.DEFAULTS),
  ...structuredClone(Workflow.DEFAULTS),
  references: [],
  referencesRejected: [],
  referenceMaxAgeDays: 180, ...structuredClone(require("./config-merge").DEFAULTS), learn: require("./config-learn").DEFAULTS, handoff: require("./config-handoff").DEFAULTS, ...structuredClone(PLANNER.DEFAULTS),
  changelog: { fragments: "docs/changes" },
  extensions: [],
};

/** A valid parsed config with every default filled in (an object key's own keys merged, a list replaced whole) */
function withDefaults(raw) {
  const config = structuredClone(DEFAULTS);
  for (const [key, value] of Object.entries(structuredClone(raw))) config[key] = isObject(value) && isObject(config[key]) ? { ...config[key], ...value } : value;
  config.stories.caps = { ...DEFAULTS.stories.caps, ...config.stories.caps };
  config.prGate.router = Router.withDefaults(config.prGate.router);
  config.prGate.profiles = Profiles.withDefaults(raw.prGate?.profiles, config);
  const old = String(raw.modes?.default ?? "").toLowerCase(); // a format-13 file read as it is: modes.default is work.default
  config.work = Work.withDefaults({ ...(raw.work || {}), default: raw.work?.default ?? (Work.NAMES.includes(old) && old !== "night" ? old : undefined) });
  config.branches.protected ??= [...new Set([config.branches.live, config.branches.base])];
  config.lanes = config.lanes.map((lane) => ({ lock: true, lockWaitSeconds: 1800, ...lane }));
  // Glob lanes opt into file caching; an explicit releaseRunsAll still forces every test on --all.
  if (raw.releaseRunsAll === undefined && [...config.lanes, ...config.extensions.filter((one) => one.kind === "lane")].some((lane) => lane.testGlob)) config.releaseRunsAll = false;
  return Workflow.defaults(config);
}

/** The config of the project at `root` with its defaults; null without a config file; a ConfigError when invalid */
function loadConfig(root) {
  const file = path.join(root, CONFIG_FILE);
  let text;
  try { text = fs.readFileSync(file, "utf8"); } catch (error) {
    if (error.code === "ENOENT") return null;
    throw new ConfigError(`${CONFIG_FILE} is unreadable (${error.code || error.message})`);
  }
  const config = parseConfig(text);
  const real = (p) => { try { return fs.realpathSync.native(p); } catch { return path.join(real(path.dirname(p)), path.basename(p)); } }; // nearest existing ancestor by real path
  const folder = config.changelog.fragments && real(path.join(root, config.changelog.fragments)), top = real(root);
  const relative = folder && path.relative(top, folder);
  if (folder && (path.isAbsolute(relative) || relative.split(path.sep)[0] === "..")) throw new ConfigError(`${CONFIG_FILE}: changelog.fragments: leads outside the repository`); // a link out
  const entries = require("./main-checkout").cloneSettings.readState(root).entries;
  return Object.keys(entries).length ? require("./settings").apply(config, entries) : config;
}

/** A config file's text, validated, with its defaults; a ConfigError naming `where` when invalid */
function parseConfig(text, where = CONFIG_FILE) {
  let raw;
  try { raw = JSON.parse(text.replace(/^\uFEFF/, "")); } catch (error) { throw new ConfigError(`${where} is not valid JSON (${error.message})`); }
  if (isObject(raw)) for (const step of require("./migrations").MIGRATIONS.filter((one) => one.to >= 5 && one.to > (raw.version ?? 1) && one.config).sort((a, b) => a.to - b.to)) raw = step.config(raw, { glob: false }); // an older file before its update (#300 on)
  const errors = validateConfig(raw);
  if (errors.length) throw new ConfigError(`${where}: ${errors.join("; ")}`, errors);
  return withDefaults(Work.dropIsolation(raw));
}

module.exports = { CONFIG_FILE, FORMAT, MODES, SCHEMA, ConfigError, validateConfig, withDefaults, loadConfig, parseConfig, isInside };
