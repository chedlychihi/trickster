// #1101 (docs/specs/agents-per-profile.md values 3 and 4): an agent's start holds the profile's model, effort and number of
// its kind. The count and the new entry are one change under the list's lock. When in doubt the start passes and is told;
// a resumed agent never comes here. Tests: test/story/agents-per-profile.test.js.
const lib = require("./agents-status-lib");
const { SHIPPED, MODELS } = require("../lib/config-work");

const MINUTE = 60000;
const SIGN_MS = 30 * MINUTE; // no sign for this long: the agent is gone
const CLAIM_MS = 5 * MINUTE; // no agent ever claimed the start
const PER_LENS = ["card-reviewer", "security-reviewer", "ux-reviewer"]; // counted per story and lens
const PER_STORY = [...PER_LENS, "pr-shipper", "ci-fixer"]; // #1256 value 6: a place per story
const SEVERAL = { "test-writer": 2, "spec-reviewer": 2, "spec-writer": 3, "explore-cheap": 3, researcher: 3 }; // every other kind: 1

/** Refused for every start, whatever the kind and whether or not the list can be read */
function tooHigh(effort) {
  const said = String(effort || "").toLowerCase();
  return ["high", "xhigh", "max"].includes(said) ? `Effort ${said} is above medium: no agent runs above it.` : null;
}

/** What is wrong with the model and effort the start asks for */
function asked(args, role, set, profile) {
  const wrong = [], notes = [];
  const where = `work.profiles.${profile}.agents.${role}`;
  const effort = String(args.effort || "").toLowerCase();
  if (tooHigh(effort)) wrong.push(tooHigh(effort));
  else if (set.effort && effort && effort !== set.effort) wrong.push(`A ${role} starts with effort: ${set.effort} here (${where}.effort), not ${effort}.`);
  else if (set.effort && !effort) notes.push(`no effort given for this ${role}: it runs on its file's, the ${profile} profile says ${set.effort}`);
  // a resume that names no model keeps the one it has
  if (set.model && !(args.resume && !args.model) && !/^(Route:[ \t]*tiny\b|Stronger:[ \t]*\S)/m.test(args.prompt || "")) {
    // a model this list does not know (a later one) is let through
    const model = args.model ? MODELS.find((name) => String(args.model).toLowerCase().includes(name)) : SHIPPED[role].model;
    if (model && model !== set.model) wrong.push(`A ${role} starts with model: ${set.model} here (${where}.model), not ${model}${args.model ? "" : " (its file's, none was given)"}.`);
  }
  return { wrong, notes };
}

/** The entries that hold a place beside `entry` (a reviewer on no known story: none) */
function running(ctx, entries, entry, now) {
  const gone = require("../story/agent-pulse").goneBy(ctx.root, ctx.store.config); // #1256 value 6
  return entries.filter((one) => one.role === entry.role && !one.cloud && !one.other && !gone(one, ctx.now)
    && now - Date.parse(one.doingAt || one.since) < (one.agentId ? SIGN_MS : CLAIM_MS)
    // a reviewer on no known story holds no place; a pr-shipper or ci-fixer on none shares one
    && (!PER_STORY.includes(entry.role) || ((lib.jobId(entry.job) !== null || !PER_LENS.includes(entry.role)) && lib.jobId(one.job) === lib.jobId(entry.job) && (one.lens || "") === (entry.lens || ""))));
}

function full(others, entry, profile, most, now) {
  const { role } = entry;
  if (others.length < most) return null;
  if (!most) return `The ${profile} profile starts no ${role} agent (work.profiles.${profile}.builders is 0): the main conversation builds.`;
  const who = others.map((one) => `${one.job} (${Math.max(0, Math.round((now - Date.parse(one.since)) / MINUTE))} min)`).join(", ");
  const on = PER_STORY.includes(role) ? ` on this story${entry.lens ? ` with lens ${entry.lens}` : ""}` : "";
  return `${others.length} ${role}${others.length === 1 ? " runs" : "s run"}${on}: ${who}. Start it when one is done.`;
}

const foreign = (entry) => !Object.hasOwn(SHIPPED, entry.role) || entry.other; // not trickster's agent
const foreignRefusal = (ctx, args, entry) => tooHigh(args.effort) || (entry.other ? null : require("../lib/own-gates").effortRefusal(ctx.root, ctx.store.config, entry.role)); // #1198

/** The profile's rules for this start: { profile, most, wrong, notes } */
function rulesOf(ctx, args, role) {
  // which profile is on costs a git call: asked only when the profiles can differ for this role (the hooks' program budget)
  const { work } = ctx.store.config;
  const differs = role === "builder" || Object.values(work.profiles).some((one) => one.agents?.[role]);
  const profile = differs ? require("../lib/workflow-mode").profileOf(ctx.root, ctx.store.config) : { name: work.default };
  const set = profile.agents?.[role] || {};
  return { profile: profile.name, most: role === "builder" ? profile.builders : set.most ?? SEVERAL[role] ?? 1, ...asked(args, role, set, profile.name) };
}

/** The place count's refusal alone for `entry`, else null (the call lines, #1256 value 5) */
function placeFor(ctx, entry) {
  const rules = rulesOf(ctx, {}, entry.role);
  const read = require("../lib/artifacts").readJson(ctx.agentsFile, [], { warn: () => {} });
  return full(running(ctx, Array.isArray(read) ? read : [], entry, ctx.now), entry, rules.profile, rules.most, ctx.now);
}

/** What `take` would refuse with, read without a lock and writing nothing → { reasons, notes } */
function wouldTake(ctx, args, entry) {
  try {
    if (foreign(entry)) return { reasons: [foreignRefusal(ctx, args, entry)].filter(Boolean), notes: [] };
    const rules = rulesOf(ctx, args, entry.role), now = Date.now();
    const read = require("../lib/artifacts").readJson(ctx.agentsFile, [], { warn: () => {} });
    const count = args.resume ? null : full(running(ctx, Array.isArray(read) ? read : [], entry, now), entry, rules.profile, rules.most, now);
    return { reasons: [count, ...rules.wrong].filter(Boolean), notes: rules.notes };
  } catch (error) { // as take: an unreadable setting passes and is told
    return { reasons: [tooHigh(args.effort)].filter(Boolean), notes: [`this start was not checked against the profile (${lib.clip(require("../checks/secrets").errorLine(error), 120)})`] };
  }
}

/** Adds the start's entry, unless the profile refuses it → { why, reasons } | { notes } */
function take(ctx, args, entry) {
  let reasons = [], added = false, notes = [];
  const model = args.model || (!args.resume && Object.hasOwn(SHIPPED, entry.role) ? SHIPPED[entry.role].model : null);
  if (model) entry.model = model; // the board shows it (#965); unknown: left out
  const add = (entries) => { added = true; return [...entries, entry]; };
  const high = tooHigh(args.effort);
  try {
    if (foreign(entry)) {
      const refused = foreignRefusal(ctx, args, entry);
      if (refused) return { why: refused, reasons: [refused] };
      lib.edit(ctx, add);
      return { notes };
    }
    const rules = rulesOf(ctx, args, entry.role);
    notes = rules.notes;
    lib.edit(ctx, (entries, broken) => {
      if (broken) notes.push("the list of running agents could not be read: the number running was not checked");
      // the wall clock, not the start's: ctx.now only dates the entry (a test sets it back)
      const now = Date.now();
      // a date in the future counts as now and is saved so, else its place never frees
      let dated = false;
      for (const one of entries) for (const key of ["since", "doingAt"]) if (Date.parse(one[key]) > now) { one[key] = new Date(now).toISOString(); dated = true; }
      const count = broken || args.resume ? null : full(running(ctx, entries, entry, now), entry, rules.profile, rules.most, now);
      const wrong = [count, ...rules.wrong].filter(Boolean);
      if (wrong.length) { reasons = wrong; return dated ? entries : null; }
      return add(entries);
    });
  } catch (error) { // a locked or unwritable list, an unreadable setting: the start passes and is told
    lib.failed(ctx, error);
    if (!reasons.length && high) reasons = [high];
    notes.push(`this start was not checked against the profile (${lib.clip(require("../checks/secrets").errorLine(error), 120)})`);
    if (!added && !reasons.length) try { lib.edit(ctx, add); } catch (again) { lib.failed(ctx, again); }
  }
  return reasons.length ? { why: reasons.join(" "), reasons } : { notes };
}

module.exports = { take, wouldTake, placeFor, tooHigh, SEVERAL };
