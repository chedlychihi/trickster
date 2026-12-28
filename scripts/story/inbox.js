// Ideas leave the Inbox by exactly one recorded exit. Proposals never decide an agent's decline.
const { refused } = require("./text");
const M = require("./management");

function idea(list, text, { from, probe, gap, ask, files, short, by = "you", now, config } = {}) {
  const result = require("./stories").addStory(list, { text, stage: "inbox", ...(short !== undefined ? { short } : {}) }, { by, now, config });
  if (!result.error && from !== undefined) result.item.from = Number(from);
  if (!result.error && probe) result.item.probe = true;
  if (!result.error && gap) result.item.gap = true; // #1192: a workflow gap, named at "Line reached"
  if (!result.error && files?.length) result.item.files = files;
  if (!result.error && ask) result.item.needs = ask; // #1190: a gap that asks stands in Needs you
  return result;
}

/** A `proposal` entry (an agent's or Away's exit, decided by the user): options.exit names it, else its text's first word */
function proposal(list, item, text, { exit, ...options } = {}) {
  const proposed = exit || String(text).split(/[\s:]/)[0].toLowerCase();
  const logged = M.logEntry(item, "proposal", text, { ...options, fields: { exit: proposed } });
  return logged.error ? logged : { status: 200, list: { ...list, items: list.items.map((one) => one.id === item.id ? logged.item : one) }, item: logged.item };
}

/** `story accept`: the idea is a story of its own, below the line (#1192) */
function triage(list, id, exit, fields = {}, { by = "you", now } = {}) {
  const found = require("./stories").find(list, id);
  if (found.error) return found;
  if (found.item.stage !== "inbox") return refused(400, `#${found.item.id} is not in the Inbox`);
  return M.event(list, found.item, "triaged", { exit }, { by, now });
}

module.exports = { idea, proposal, triage };
