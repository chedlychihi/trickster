// Config and state migrations (spec Flow 7), run by `trickster update` of the newer version: every step whose `to` is
// past the config's `version` migrates the config, past the state's format (<state>/format.json) the state folder.
// A step: { to, notice (text, or notice(raw) → text | null), config(raw) → raw, state(stateDir) }; `to` counts up to config.js FORMAT, one step per format.
// Tests: test/install/update.test.js (its fixture ships a step).
// REPAIRS: { notice(raw, { root }) → text | null, config(raw, { root }) → raw } run by every update whatever the format (a second run
// changes nothing): a config the format allowed that a later check refuses. Tests: test/story/extensions-review.test.js.
// A step with state(stateDir) → notice | null repairs the state folder the same way (test/lib/story-migration.test.js).
// Optional keys with defaults (audit.longDocsExempt, #20) need no step or config rewrite.
// A step has config and notice, or settings(raw) → raw (or both): settings repairs .claude/settings.json, run wherever
// trickster writes it (setup, update); `trickster update` names the deny rules it removed.
const MIGRATIONS = [{
  // Story management (#22): steps that are notes, decisions or ideas leave the steps
  to: 2,
  notice: "stories sorted: each step that was not a to-do went to its story's log; nothing was deleted",
  state: (dir) => require("../story/migrate-steps").migrateState(dir),
}, {
  // The dev pin (#220): a dev-channel config pins "dev"; a release config keeps its exact pin
  to: 3,
  notice: (raw) => (raw.channel === "dev" ? 'the dev channel pins "dev"; the exact version is local (.trickster/pkg/current.json)' : null),
  config: (raw) => (raw.channel === "dev" ? { ...raw, trickster: "dev" } : raw),
}, {
  // Self-maintaining stories (#313 part 2): typed steps and log, 10 open steps
  to: 4,
  notice: "stories typed: every step and log entry has a type; stories over 10 open steps were split; nothing was deleted",
  state: (dir) => require("../story/migrate-types").migrateTypesState(dir),
}, {
  // The work router (#300 part 1 "Migration: config format 5"): the tiny route
  // replaces the light path; a custom light-path limit is not carried over (the default 20)
  to: 5,
  notice: (raw) => (!Object.hasOwn(raw.prGate || {}, "lightPath") ? null : raw.prGate.lightPath === false
    ? "prGate.lightPath false: nothing is tiny (prGate.router.tinyMaxLines 0, tinyPaths [])"
    : `prGate.lightPath ${JSON.stringify(raw.prGate.lightPath)} replaced by the tiny route: at most 20 changed lines (prGate.router.tinyMaxLines)`),
  config: (raw) => {
    if (!Object.hasOwn(raw.prGate || {}, "lightPath")) return raw;
    const { lightPath, ...prGate } = raw.prGate;
    return { ...raw, prGate: lightPath === false ? { ...prGate, router: { tinyMaxLines: 0, tinyPaths: [] } } : prGate };
  },
  state: (dir) => require("../story/route").migrateLightCards(dir),
}, {
  // The context warning (#384): a percent of the model's window replaces a token count
  to: 6,
  notice: (raw) => (Object.hasOwn(raw.handoff || {}, "warnTokens") ? "handoff.warnTokens removed: the context warning is now handoff.warnPercent of the model's window (default 40)" : null),
  config: (raw) => {
    if (!Object.hasOwn(raw.handoff || {}, "warnTokens")) return raw;
    const { warnTokens, ...handoff } = raw.handoff;
    return { ...raw, handoff };
  },
}, {
  // Switch part C (#377 Spec values 3): a suggested tool is { name, install }
  to: 7,
  notice: (raw) => ((raw.tools?.suggested || []).some((one) => typeof one === "string") ? "tools.suggested: each name became { name } (add install to print its install command)" : null),
  config: (raw) => (Array.isArray(raw.tools?.suggested)
    ? { ...raw, tools: { ...raw.tools, suggested: raw.tools.suggested.map((one) => (typeof one === "string" ? { name: one } : one)) } } : raw),
}, {
  // Workflow simplification (#438, workflow-simplify-part2.md): a lane listing one folder's
  // test files becomes a testGlob lane; the state parts (one story, one PR; typed steps; findings as ideas; derived stages) run in order
  to: 8,
  notice: (raw) => {
    const left = lanesOf(raw).filter((lane) => testFolders(lane).length > 1 || shared(lane, raw.lanes)).map((lane) => lane.name);
    return left.length ? `lanes ${left.join(", ")}: test files in more than one folder, or a folder another lane lists files of, stay a list (give each lane one folder, or a testGlob, by hand)` : null;
  },
  // heavySlots (#438 Fix 9a) lands beside the lanes it limits; a config with no lanes is left alone (the default fills it)
  // glob: false (an older file read before its update): the lanes stay lists, so an approved list lane keeps its test-path rule until `update` globs it
  config: (raw, { glob = true } = {}) => (Array.isArray(raw.lanes) ? { ...raw, lanes: glob ? raw.lanes.map((lane) => globLane(lane, raw.lanes)) : raw.lanes, heavySlots: raw.heavySlots ?? 2 } : raw),
  state: (dir) => require("../story/migrate-workflow").migrateWorkflow(dir),
}, {
  // Check profiles (#641 b1): existing projects select standard; the CI route stays as it was.
  to: 9,
  notice: (raw) => (Object.hasOwn(raw.prGate || {}, "profiles") ? null
    : 'check profile is now standard: local affected instead of full; set prGate.profiles.default to "strict" to restore the full run'),
  config: (raw) => (Object.hasOwn(raw.prGate || {}, "profiles") ? raw
    : { ...raw, prGate: { ...raw.prGate, profiles: formatNine() } }), // the format-9 shape: step 16 fills proof and ci.parallel (a custom check or screenshot lane stays serial)
}, {
  // Lint settings (#760): the step writes no key, so both are off until the project sets them
  to: 10,
  notice: (raw) => (Object.hasOwn(raw, "lint") ? null
    : "the 260-line limit and the spec marker check are now off: set lint.maxLines to 260 and lint.specMarker to true to keep them"),
  config: (raw) => raw,
}, {
  // Setup sweep (#754): project.goals is new and optional, so the step writes no key
  to: 11,
  notice: (raw) => (raw.project?.goals ? null : "project.goals is new: run /trickster:setup to add your goals"),
  config: (raw) => raw,
}, {
  // Test health (#704): tests.* and lanes[].junit are optional, so the step writes no key
  to: 12,
  notice: (raw) => (raw.tests ? null : 'check now files each slow and flaky test file as an idea: set tests.onFinding to "report" or "off" to change that'),
  config: (raw) => raw,
}, {
  // Lanes side by side (#706): runtime.parallelLanes and lanes[].alone are optional, so the step writes no key
  to: 13,
  notice: (raw) => (raw.runtime?.parallelLanes === undefined ? "runtime.parallelLanes is new and off: set it to true to run independent lanes side by side (lanes[].alone keeps one by itself)" : null),
  config: (raw) => raw,
}, {
  // Work profiles (#813): modes.default becomes work.default (never night), modes.awayPriority goes (the profile's priority knob)
  to: 14,
  notice: (raw) => (Object.hasOwn(raw.modes || {}, "default") || Object.hasOwn(raw.modes || {}, "awayPriority")
    ? "modes.default is now work.default and modes.awayPriority is gone (work.profiles.<name>.priority); trickster work <profile> chooses how much runs" : null),
  config: (raw) => {
    if (!Object.hasOwn(raw.modes || {}, "default") && !Object.hasOwn(raw.modes || {}, "awayPriority")) return raw;
    const { default: was, awayPriority, ...modes } = raw.modes;
    const name = String(was ?? "").toLowerCase();
    const next = { ...raw };
    if (was !== undefined && raw.work?.default === undefined) next.work = { ...raw.work, default: ["light", "normal", "turbo"].includes(name) ? name : "normal" }; // Away and Night were never defaults
    if (Object.keys(modes).length) next.modes = modes; else delete next.modes;
    return next;
  },
}, {
  // Updates without a chore PR (#846): channel and floor replace the exact pin, which
  // lives in each clone's <state>/pkg/current.json; the old channel name "release" is "stable"
  to: 15,
  notice: (raw) => (raw.channel === "dev" ? "the config holds channel dev and no minVersion now; a later update needs a PR only when it says which files to commit"
    : `the config holds channel and minVersion now (floor ${raw.minVersion ?? raw.trickster}); a later update needs a PR only when it says which files to commit`),
  config: ({ trickster, ...raw }) => (raw.channel === "dev" ? raw
    : { ...raw, channel: "stable", ...(raw.minVersion ?? trickster ? { minVersion: raw.minVersion ?? trickster } : {}) }),
}, require("./migrations-16").STEP, {
  // The code graph is gone (#314, value 8): graph.afterMerge is removed; a user's graphify and its folder stay
  to: 17,
  notice: (raw) => (Object.hasOwn(raw, "graph") ? "graph.afterMerge removed: no code graph is rebuilt after a merge any more (your own graphify and its graphify-out folder are untouched; 'trickster map' answers who uses a part)" : null),
  config: ({ graph, ...raw }) => raw,
}, {
  to: 18,
  notice: "open trackless stories placed by parent, map or General; overflow stays unfiled",
  state: (dir) => require("../story/placement-migration").migrate(dir),
}, { to: 19, notice: "the plan is the open batch of at most 3 features: a second one is refused while it is open", state: () => null }, { to: 20, notice: (raw) => (Object.hasOwn(raw.stories?.caps || {}, "mains") ? "stories.caps.mains removed: a story with parts is a main story, with no limit" : null), config: (raw) => { if (!Object.hasOwn(raw.stories?.caps || {}, "mains")) return raw; const { mains, ...caps } = raw.stories.caps; const { caps: old, ...stories } = raw.stories; return { ...raw, stories: Object.keys(caps).length ? { ...stories, caps } : stories }; } }, require("./config-work").UX_FINDINGS, { to: 22, report: true, state: (dir, backup) => require("../story/one-list-migration").migrate(dir, backup) }, { to: 23, report: true, state: (dir, backup) => require("../story/three-things-migration").migrate(dir, backup) }, { to: 24, notice: "a project can place its own agents after each build (extensions kind agent)", config: (raw) => raw }, require("./migrations-25").STEP]; // #1191, #1192; three-things-migration.js loads only when the state step runs, not for every config read (#1116)

const formatNine = () => { const table = structuredClone(require("./config-profiles").DEFAULTS); for (const one of Object.values(table)) if (one?.ci) { delete one.proof; delete one.ci.parallel; } return table; };
const lanesOf = (raw) => (Array.isArray(raw.lanes) ? raw.lanes.filter((lane) => typeof lane?.command === "string" && Array.isArray(lane.files) && !lane.testGlob) : []);
const testPaths = (lane) => lane.command.split(/\s+/).filter((token) => /^test\/[^*?]+\.js$/.test(token));
const testFolders = (lane) => [...new Set(testPaths(lane).map((file) => file.slice(0, file.lastIndexOf("/"))))];
/** Another lane lists a test file of this lane's folder that this lane does not: a glob would widen it over that lane */
function shared(lane, lanes) {
  const [folder] = testFolders(lane), mine = new Set(testPaths(lane));
  return lanes.some((other) => other !== lane && lanesOf({ lanes: [other] }).length && testPaths(other).some((file) => file.slice(0, file.lastIndexOf("/")) === folder && !mine.has(file)));
}
/** A lane whose command lists the test files of one folder: its testGlob is that folder's, its command the head only */
function globLane(lane, lanes = []) {
  if (!lanesOf({ lanes: [lane] }).length) return lane;
  const [folder, ...more] = testFolders(lane);
  if (!folder || more.length || shared(lane, lanes)) return lane;
  const listed = new Set(testPaths(lane));
  const glob = `${folder}/*.test.js`;
  return { ...lane, command: lane.command.split(/\s+/).filter((token) => !listed.has(token)).join(" "), testGlob: glob, files: [...lane.files.filter((file) => !listed.has(file) && file !== glob), glob] };
}

const { stageRepair } = require("./stage-repair");
const { repairPlaybooks } = require("./playbooks");
const { readJson, writeJson, withLock } = require("./artifacts");
const STALE_DENY = "Write(**/trickster/approvals.json)";
const TEXT_DENY = new Set(["git * --no-verify*", "git commit * -n", "git commit * -n *", "*approvals.json*"]
  .flatMap((rule) => [`Bash(${rule})`, `PowerShell(${rule})`]));

const { SWITCH_ASK, SWITCH_DENY } = require("./switch-rules"); // #749

function plans(raw) {
  const extensions = Array.isArray(raw.extensions) ? raw.extensions : [];
  const facts = new Set(extensions.filter((one) => one?.kind === "fact").map((one) => one.name));
  return extensions.map((one) => one?.kind === "stage" ? stageRepair(one, facts) : {});
}

const REPAIRS = [{
  // #647: a playbook path the format allowed is now refused (value 3)
  notice: (raw, { root } = {}) => repairPlaybooks(raw, root).notice,
  config: (raw, { root } = {}) => repairPlaybooks(raw, root).config,
}, {
  notice: (raw) => plans(raw).map((one) => one.problem || one.notice).filter(Boolean).join("; ") || null,
  config: (raw) => {
    const steps = plans(raw);
    const problems = steps.map((one) => one.problem).filter(Boolean);
    if (problems.length) throw new Error(`notice: cannot repair ${problems.join("; ")}`);
    const names = [...new Set(steps.map((one) => one.name).filter(Boolean))];
    if (!names.length) return raw;
    const extensions = raw.extensions.map((one, index) => steps[index].name ? { ...one, endsWith: steps[index].name } : one);
    const facts = new Set(extensions.filter((one) => one?.kind === "fact").map((one) => one.name));
    return { ...raw, extensions: [...extensions, ...names.filter((name) => !facts.has(name)).map((name) => ({ kind: "fact", name }))] };
  },
}, {
  // Night became Away (#22), which is time-boxed (awayUntil) and never a default: modes.default Night becomes Normal
  notice: (raw) => (raw.modes?.default === "Night" ? 'modes.default "Night" is now "Normal" (Away is a mode you start, never a default)' : null),
  config: (raw) => (raw.modes?.default === "Night" ? { ...raw, modes: { ...raw.modes, default: "Normal" } } : raw),
}, {
  // an earlier setup wrote Write(**/trickster/approvals.json): Claude Code never matches it (Edit(...) does the job)
  settings: (raw) => {
    const deny = raw.permissions?.deny;
    if (!Array.isArray(deny) || !deny.includes(STALE_DENY)) return raw;
    return { ...raw, permissions: { ...raw.permissions, deny: deny.filter((rule) => rule !== STALE_DENY) } };
  },
}, {
  // git-flags checks arguments and write targets; remove only the shipped text rules, never an owner's variant.
  settings: (raw) => {
    const deny = raw.permissions?.deny;
    if (!Array.isArray(deny) || !deny.some((rule) => TEXT_DENY.has(rule))) return raw;
    return { ...raw, permissions: { ...raw.permissions, deny: deny.filter((rule) => !TEXT_DENY.has(rule)) } };
  },
}, {
  // #749: an install from before `trickster switch` gets its ask and deny rules
  settings: (raw) => {
    if (!raw.permissions) return raw; // no permissions yet: setup and update write every rule
    const ask = raw.permissions.ask ?? [], deny = raw.permissions.deny ?? [];
    if (!Array.isArray(ask) || !Array.isArray(deny)) return raw;
    const need = [SWITCH_ASK.filter((rule) => !ask.includes(rule)), SWITCH_DENY.filter((rule) => !deny.includes(rule))];
    if (!need[0].length && !need[1].length) return raw;
    return { ...raw, permissions: { ...raw.permissions, ask: [...ask, ...need[0]], deny: [...deny, ...need[1]] } };
  },
}, {
  notice: (raw) => (raw.lanes || []).filter((lane) => Object.hasOwn(lane, "retry"))
    .map((lane) => `removed lanes[].retry from ${lane.name}: a flaky test is fixed, never re-run`).join("; ") || null,
  config: (raw) => {
    const drop = ({ retry, ...lane }) => lane;
    return { ...raw, ...(raw.lanes ? { lanes: raw.lanes.map(drop) } : {}),
      ...(raw.extensions ? { extensions: raw.extensions.map((one) => one.kind === "lane" ? drop(one) : one) } : {}) };
  },
}, {
  // #313 part 5: the caps count stories in flight, so the per-main open cap (planned stories included) goes
  notice: (raw) => (Object.hasOwn(raw.stories?.caps || {}, "openPerMain") ? "stories.caps.openPerMain removed: caps now count in-flight stories (stories.caps.inFlightPerMain)" : null),
  config: (raw) => {
    if (!Object.hasOwn(raw.stories?.caps || {}, "openPerMain")) return raw;
    const { openPerMain, ...caps } = raw.stories.caps;
    const { caps: old, ...stories } = raw.stories;
    return { ...raw, stories: Object.keys(caps).length ? { ...stories, caps } : stories };
  },
}, {
  // #217: lists migrated before parents became main kept their area stories at level "story"
  state: (dir) => {
    const file = require("node:path").join(dir, "stories.json");
    return withLock(file, () => {
      const list = readJson(file, null);
      if (!Array.isArray(list?.items)) return null;
      const parents = new Set(list.items.map((item) => item.parent).filter((id) => id != null));
      const promote = list.items.filter((item) => parents.has(item.id) && item.level !== "main");
      if (!promote.length) return null;
      writeJson(file, { ...list, items: list.items.map((item) => (promote.includes(item) ? { ...item, level: "main" } : item)) });
      require("../story/copies").baseline(dir);
      return `stories: ${promote.map((item) => `#${item.id}`).join(", ")} became main stories (they have sub-stories)`;
    });
  },
}, {
  // #347: the old step migration stored long steps cut at 120 characters with the whole text in details
  state: (dir) => {
    const file = require("node:path").join(dir, "stories.json");
    const cut = (step) => typeof step.details === "string" && typeof step.text === "string" && step.text.length >= 120
      && step.details.length > step.text.length && step.details.startsWith(step.text);
    return withLock(file, () => {
      const list = readJson(file, null);
      if (!Array.isArray(list?.items)) return null;
      const hit = list.items.filter((item) => (item.steps || []).some(cut));
      if (!hit.length) return null;
      const whole = ({ details, ...step }) => ({ ...step, text: details });
      writeJson(file, { ...list, items: list.items.map((item) => (hit.includes(item) ? { ...item, steps: item.steps.map((step) => (cut(step) ? whole(step) : step)) } : item)) });
      require("../story/copies").baseline(dir);
      return `stories: ${hit.map((item) => `#${item.id}`).join(", ")} got their cut steps' whole text back`;
    });
  },
}, {
  // #732: the `hidden` flag is gone; the ideas an open batch hid are plain Inbox ideas with no expiry
  state: (dir) => require("../story/migrate-hidden").freeHidden(dir),
}, require("./migrations-16").REPAIR, require("./config-work").REPAIR_ISOLATION];

const convert = (raw, to = Infinity) => MIGRATIONS.filter((one) => one.config && one.to > (raw.version ?? 1) && one.to <= to).reduce((next, step) => step.config(next), raw); // #1253: for a writer that raises the number itself
module.exports = { MIGRATIONS, REPAIRS, convert };
