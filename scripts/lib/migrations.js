// Config and state migrations (spec Flow 7), run by `trickster update` of the newer version: every step whose `to` is
// past the config's `version` migrates the config, past the state's format (<state>/format.json) the state folder.
// A step: { to, notice, config(raw) → raw, state(stateDir) }; `to` counts up to config.js FORMAT, one step per format.
// Tests: test/journeys/update.test.js (its fixture ships a step).
// REPAIRS: { notice(raw) → text | null, config(raw) → raw } run by every update whatever the format (a second run
// changes nothing): a config the format allowed that a later check refuses. Tests: test/extensions-review.test.js.
// An optional key with a default (audit.longDocsExempt, #20) needs no step: the default applies to an older config.
// A step has config and notice, or settings(raw) → raw (or both): settings repairs .claude/settings.json, run wherever
// trickster writes it (setup, update); `trickster update` names the deny rules it removed.
const MIGRATIONS = [{
  // Story management (#22): steps that are notes, decisions or ideas leave the steps (docs/specs/story-management.md)
  to: 2,
  notice: "stories sorted: each step that was a note or decision went to its story's log, each idea to the Inbox; nothing was deleted",
  state: (dir) => require("../story/migrate-steps").migrateState(dir),
}];

const { stageRepair } = require("./stage-repair");
const STALE_DENY = "Write(**/trickster/approvals.json)";
const TEXT_DENY = new Set(["git * --no-verify*", "git commit * -n", "git commit * -n *", "*approvals.json*"]
  .flatMap((rule) => [`Bash(${rule})`, `PowerShell(${rule})`]));

function plans(raw) {
  const extensions = Array.isArray(raw.extensions) ? raw.extensions : [];
  const facts = new Set(extensions.filter((one) => one?.kind === "fact").map((one) => one.name));
  return extensions.map((one) => one?.kind === "stage" ? stageRepair(one, facts) : {});
}

const REPAIRS = [{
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
  notice: (raw) => (raw.lanes || []).filter((lane) => Object.hasOwn(lane, "retry"))
    .map((lane) => `removed lanes[].retry from ${lane.name}: a flaky test is fixed, never re-run`).join("; ") || null,
  config: (raw) => {
    const drop = ({ retry, ...lane }) => lane;
    return { ...raw, ...(raw.lanes ? { lanes: raw.lanes.map(drop) } : {}),
      ...(raw.extensions ? { extensions: raw.extensions.map((one) => one.kind === "lane" ? drop(one) : one) } : {}) };
  },
}];

module.exports = { MIGRATIONS, REPAIRS };
