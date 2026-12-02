// Finding ideas expire through the normal, decided Inbox decline exit. The hourly marker is clone-local.
const path = require("node:path");
const { readJson, writeJson, withLock } = require("../lib/artifacts");
const { triage } = require("./inbox");

function expireIdeas(store) {
  const marker = path.join(store.dir, "findings-expiry.json");
  return withLock(marker, () => {
    const now = store.now();
    const previous = Date.parse(readJson(marker, {})?.at);
    if (Number.isFinite(previous) && now - previous < 3600000) return { status: 200, expired: 0 };
    let expired = 0;
    const done = store.change((list) => {
      const facts = [];
      for (const item of list.items) {
        if (!(item.inbox || item.stage === "inbox") || item.hidden || item.snoozeUntil || item.snoozeOn || !(Date.parse(item.expiresAt) <= now)) continue;
        const result = triage(list, item.id, "decline", { reason: `expired after ${store.config.findings.inboxDays} days` }, { by: "trickster", now });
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
  return { expired: relevant.filter((fact) => fact.data?.exit === "decline" && /^expired after \d+ days$/.test(fact.data.reason)).length,
    promoted: relevant.filter((fact) => fact.data?.exit === "accept").length };
};

module.exports = { expireIdeas, counts };
