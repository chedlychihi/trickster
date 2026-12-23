// #1101 (docs/specs/agents-per-profile.md values 3 and 4): an agent's start holds the profile's model, effort and number of
// its kind. The count and the new entry are one change under the list's lock. When in doubt the start passes and is told;
// a resumed agent never comes here. Tests: test/story/agents-per-profile.test.js.
const lib = require("./agents-status-lib");
const { SHIPPED, MODELS } = require("../lib/config-work");

const MINUTE = 60000;
const SIGN_MS = 30 * MINUTE; // no sign for this long: the agent is gone
const CLAIM_MS = 5 * MINUTE; // no agent ever claimed the start
const PER_LENS = ["card-reviewer", "security-reviewer", "ux-reviewer"]; // counted per story and lens
const SEVERAL = { "test-writer": 2, "spec-reviewer": 2, "explore-cheap": 3, researcher: 3 }; // every other kind: 1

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
function running(entries, entry, now) {
  return entries.filter((one) => one.role === entry.role && !one.cloud && !one.other
    && now - Date.parse(one.doingAt || one.since) < (one.agentId ? SIGN_MS : CLAIM_MS)
    && (!PER_LENS.includes(entry.role) || (lib.jobId(entry.job) !== null && lib.jobId(one.job) === lib.jobId(entry.job) && (one.lens || "") === (entry.lens || ""))));
}

function full(others, entry, profile, most, now) {
  const { role } = entry;
  if (others.length < most) return null;
  if (!most) return `The ${profile} profile starts no ${role} agent (work.profiles.${profile}.builders is 0): the main conversation builds.`;
  const who = others.map((one) => `${one.job} (${Math.max(0, Math.round((now - Date.parse(one.since)) / MINUTE))} min)`).join(", ");
  const on = PER_LENS.includes(role) ? ` on this story${entry.lens ? ` with lens ${entry.lens}` : ""}` : "";
  return `${others.length} ${role}${others.length === 1 ? " runs" : "s run"}${on}: ${who}. Start it when one is done.`;
}

/** Adds the start's entry, unless the profile refuses it → { why } | { notes } */
function take(ctx, args, entry) {
  const { role } = entry;
  let why = null, added = false, notes = [];
  const add = (entries) => { added = true; return [...entries, entry]; };
  const high = tooHigh(args.effort);
  try {
    if (!Object.hasOwn(SHIPPED, role) || entry.other) { // not trickster's agent
      const refused = high || (entry.other ? null : require("../lib/own-agents").effortRefusal(ctx.root, ctx.store.config, role)); // #1198
      if (refused) return { why: refused };
      lib.edit(ctx, add);
      return { notes };
    }
    // which profile is on costs a git call: asked only when the profiles can differ for this role (the hooks' program budget)
    const { work } = ctx.store.config;
    const differs = role === "builder" || Object.values(work.profiles).some((one) => one.agents?.[role]);
    const profile = differs ? require("../lib/workflow-mode").profileOf(ctx.root, ctx.store.config) : { name: work.default };
    const set = profile.agents?.[role] || {};
    const judged = asked(args, role, set, profile.name);
    notes = judged.notes;
    const most = role === "builder" ? profile.builders : set.most ?? SEVERAL[role] ?? 1;
    lib.edit(ctx, (entries, broken) => {
      if (broken) notes.push("the list of running agents could not be read: the number running was not checked");
      // the wall clock, not the start's: ctx.now only dates the entry (a test sets it back)
      const now = Date.now();
      // a date in the future counts as now and is saved so, else its place never frees
      let dated = false;
      for (const one of entries) for (const key of ["since", "doingAt"]) if (Date.parse(one[key]) > now) { one[key] = new Date(now).toISOString(); dated = true; }
      const count = broken || args.resume ? null : full(running(entries, entry, now), entry, profile.name, most, now);
      const wrong = [count, ...judged.wrong].filter(Boolean);
      if (wrong.length) { why = wrong.join(" "); return dated ? entries : null; }
      return add(entries);
    });
  } catch (error) { // a locked or unwritable list, an unreadable setting: the start passes and is told
    lib.failed(ctx, error);
    why ||= high;
    notes.push(`this start was not checked against the profile (${lib.clip(error.message, 120)})`);
    if (!added && !why) try { lib.edit(ctx, add); } catch (again) { lib.failed(ctx, again); }
  }
  return why ? { why } : { notes };
}

module.exports = { take, tooHigh, SEVERAL };
