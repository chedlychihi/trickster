// Findings keep their expiry; untouched ideas wait for owner triage unless the profile switches it off (#713).
// A finding idea (`from`) at its `expiresAt` (#438); any other idea once untouched (no edit, log or fact: `touchedAt`)
// for findings.inboxDays days, its `expiresAt` (the format-8 grace) kept as a floor (#449). Never: filed in a batch (until Batch done), freed by the #732 migration (expiresAt null), snoozed.
const path = require("node:path");
const { readJson, writeJson, withLock } = require("../lib/artifacts");
const { triage } = require("./inbox");
const { applyFacts } = require("./sync");
const { readFacts } = require("./facts");

const DAY = 86400000;

/** The decline reason of an Inbox idea due at `now`, or null */
function dueReason(item, days, now) {
  if (!(item.inbox || item.stage === "inbox") || item.filedInBatch || item.snoozeUntil || item.snoozeOn) return null;
  if (item.probe) return null; // a design-probe follow-up never expires (docs/specs/design-probe.md, value 10)
  const expired = Date.parse(item.expiresAt) <= now;
  if (item.from !== undefined && item.from !== null) return expired ? `expired after ${days} days` : null;
  const touched = Date.parse(item.touchedAt ?? item.updatedAt ?? item.addedAt);
  return Number.isFinite(touched) && touched + days * DAY <= now && (item.expiresAt === undefined || expired) ? `untouched for ${days} days` : null;
}

function expireIdeas(store) {
  const marker = path.join(store.dir, "findings-expiry.json");
  return withLock(marker, () => {
    const now = store.now();
    const previous = Date.parse(readJson(marker, {})?.at);
    if (Number.isFinite(previous) && now - previous < 3600000) return { status: 200, expired: 0 };
    let expired = 0;
    const silent = require("../lib/workflow-mode").profileOf(store.root, store.config).triage === "off";
    const done = store.change((list) => {
      // an idea that work not reconciled yet takes out of the Inbox never expires (#805); the list itself stays as read
      const ahead = new Map(applyFacts(list, readFacts(store.factsFile).facts, { now, clone: store.clone(), view: list.view }).list.items.map((item) => [item.id, item]));
      const facts = [];
      for (const item of list.items) {
        const reason = dueReason(item, store.config.findings.inboxDays, now);
        if (!reason || (!silent && (item.from === undefined || item.from === null)) || !ahead.get(item.id).inbox) continue;
        const result = triage(list, item.id, "decline", { reason }, { by: "trickster", now });
        if (result.error) return result;
        facts.push(...result.facts);
        expired++;
      }
      return facts.length ? { status: 200, list, facts } : { status: 200 };
    });
    if (done.error) return done;
    writeJson(marker, { at: new Date(now).toISOString() });
    return { status: 200, expired };
  });
}

const counts = (facts, since, until = Infinity) => {
  const relevant = facts.filter((fact) => fact.kind === "triaged" && Date.parse(fact.ts) >= Date.parse(since) && Date.parse(fact.ts) <= until);
  return { expired: relevant.filter((fact) => fact.data?.exit === "decline" && /^(expired after|untouched for) \d+ days$/.test(fact.data.reason)).length,
    promoted: relevant.filter((fact) => fact.data?.exit === "accept").length };
};

module.exports = { expireIdeas, counts, dueReason };
