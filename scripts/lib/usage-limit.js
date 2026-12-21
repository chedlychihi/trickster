// Usage-limit detection: "You've hit your limit · resets 12:40am (Europe/Berlin)" says when the agents can continue.
// The orchestrator schedules one wake-up at that time; a message without a reset time is reported only.
// Tests: test/lib/phase2-config.test.js.

const partsIn = (date, timeZone) => Object.fromEntries(
  new Intl.DateTimeFormat("en-US", { timeZone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" })
    .formatToParts(date).map((part) => [part.type, Number(part.value)]));

/** The instant at which `timeZone`'s wall clock shows y-m-d h:min */
function zonedInstant(y, m, d, h, min, timeZone) {
  const guess = Date.UTC(y, m - 1, d, h, min);
  const seen = partsIn(new Date(guess), timeZone);
  const offset = Date.UTC(seen.year, seen.month - 1, seen.day, seen.hour, seen.minute) - guess;
  return new Date(guess - offset);
}

/** The next time the message's reset clock shows, as a Date, or null without one */
function resetTime(message, now = new Date(), { timeZone } = {}) {
  const match = /resets\s+(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b(?:\s*\(([^)]+)\))?/i.exec(String(message));
  if (!match) return null;
  const zone = match[4] || timeZone || Intl.DateTimeFormat().resolvedOptions().timeZone;
  let hour = Number(match[1]) % 12;
  if (match[3].toLowerCase() === "pm") hour += 12;
  const min = Number(match[2] || 0);
  const today = partsIn(now, zone);
  for (let add = 0; add <= 2; add += 1) {
    const day = new Date(Date.UTC(today.year, today.month - 1, today.day + add));
    const at = zonedInstant(day.getUTCFullYear(), day.getUTCMonth() + 1, day.getUTCDate(), hour, min, zone);
    if (at > now) return at;
  }
  return null;
}

module.exports = { resetTime };
