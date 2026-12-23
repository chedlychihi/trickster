// Ideas leave the Inbox by exactly one recorded exit. Proposals never decide an agent's decline.
const { refused } = require("./text");
const M = require("./management");
const { findMain, theme } = require("./mains");

function idea(list, text, { main, from, probe, short, by = "you", now, config } = {}) {
  if (main !== undefined) {
    const target = findMain(list, main);
    if (target.error) return target;
  }
  const result = require("./stories").addStory(list, { text, stage: "inbox", ...(short !== undefined ? { short } : {}), ...(main !== undefined ? { parent: main, forceSplit: true } : {}) }, { by, now, config });
  if (!result.error && from !== undefined) result.item.from = Number(from);
  if (!result.error && probe) result.item.probe = true;
  // filed while a batch is open: no expiry until the batch ends, Batch done starts its days (cli-cards.js)
  if (!result.error && list.batch) result.item.filedInBatch = true;
  else if (!result.error && !probe) result.item.expiresAt = new Date(Date.parse(result.item.addedAt) + (config?.findings?.inboxDays ?? 14) * 86400000).toISOString();
  return result;
}

/** A `proposal` entry (an agent's or Away's exit, decided by the user): options.exit names it, else its text's first word */
function proposal(list, item, text, { exit, ...options } = {}) {
  const proposed = exit || String(text).split(/[\s:]/)[0].toLowerCase();
  const logged = M.logEntry(item, "proposal", text, { ...options, fields: { exit: proposed } });
  return logged.error ? logged : { status: 200, list: { ...list, items: list.items.map((one) => one.id === item.id ? logged.item : one) }, item: logged.item };
}

function triage(list, id, exit, fields = {}, { by = "you", now, agent = false, away = false } = {}) {
  const S = require("./stories");
  const found = S.find(list, id);
  if (found.error) return found;
  const item = found.item;
  if (item.stage !== "inbox") return refused(400, `#${item.id} is not in the Inbox`);
  if (!["accept", "duplicate", "decline", "snooze"].includes(exit)) return refused(400, "An Inbox exit is accept, duplicate, decline or snooze");
  if (fields.route !== undefined) { // the owner's route pick (#300): main conversation only, on accept
    if (agent) return refused(403, `#${item.id}: only the main conversation picks a route (--route)`);
    if (exit !== "accept" || !require("./route").ROUTES.includes(fields.route)) return refused(400, "--route tiny|normal|risky goes with accept");
    list = { ...list, items: list.items.map((one) => (one.id === item.id ? { ...one, route: { path: fields.route, by: "owner", why: "owner: triage" } } : one)) };
  }
  if (away || (agent && exit === "decline")) return proposal(list, item, `${exit}: ${fields.reason || item.title}`, { by, now, exit });
  const data = { exit };
  if (exit === "accept") {
    const next = { ...list.items.find((one) => one.id === item.id) };
    const criteria = Object.fromEntries(Object.keys(require("./criteria").FIELDS).filter((key) => fields[key] !== undefined).map((key) => [key, fields[key]]));
    const bad = require("./criteria").applyFields(next, criteria);
    if (bad) return bad;
    list = { ...list, items: list.items.map((one) => one.id === item.id ? next : one) };
    if ((fields.main === undefined) === (fields.story === undefined)) return refused(400, "Accept needs --main <id> or --story <id>");
    if (fields.main !== undefined) {
      const target = findMain(list, fields.main);
      if (target.error) return target;
      data.main = target.item.id;
      if (fields.moves !== undefined) { // the main's "Done when" line this story moves (1-based)
        const lines = target.item.doneWhen?.length || 0;
        if (!Number.isInteger(fields.moves) || fields.moves < 1 || fields.moves > lines) return refused(400, `--moves is a line of #${target.item.id}'s Done when (1-${lines || "none"})`);
        data.moves = fields.moves;
      }
    } else {
      if (fields.moves !== undefined) return refused(400, "--moves goes with --main");
      const target = S.find(list, fields.story);
      if (target.error) return target;
      if (target.item.id === item.id || target.item.stage === "done" || theme(target.item)) return refused(400, "Accept as a step needs another open story");
      const step = require("./steps").changeStep(target.item, { add: String(item.details || item.title).split("\n\nWhy: ")[0], // the step is the idea itself; its why stays on the idea (#1118)
           type: "task", from: item.id, serves: fields.serves || 1 }, { by, now, lines: target.item.doneWhen?.length ? target.item.doneWhen : list.items.find((one) => one.id === target.item.parent)?.doneWhen || [] });
      if (step.error) return step;
      data.serves = step.item.steps.at(-1).serves;
      data.story = target.item.id;
      data.folded = true;
    }
  }
  if (exit === "duplicate") {
    const target = S.find(list, fields.to);
    if (target.error) return target;
    if (target.item.id === item.id) return refused(400, "An idea can't duplicate itself");
    data.to = target.item.id;
    if (require("./steps").canFold(target.item, item)) data.folded = true;
  }
  if (exit === "decline") {
    if (!String(fields.reason || "").trim() || fields.reason.length > 200) return refused(400, "Decline needs a reason, at most 200 characters");
    data.reason = fields.reason;
  }
  if (exit === "snooze") {
    if ((fields.until === undefined) === (fields.on === undefined)) return refused(400, "Snooze needs --until <date> or --on <id>");
    if (fields.until !== undefined) {
      if (!M.validDate(fields.until)) return refused(400, "Snooze date must be YYYY-MM-DD");
      data.until = fields.until;
    } else {
      const target = S.find(list, fields.on);
      if (target.error) return target;
      if (target.item.id === item.id) return refused(400, "An idea can't snooze on itself");
      data.on = target.item.id;
    }
  }
  return M.event(list, list.items.find((one) => one.id === item.id), "triaged", data, { by, now });
}

module.exports = { idea, proposal, triage };
