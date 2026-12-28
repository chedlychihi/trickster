// The saved state of the version before "One list with a line" (#1191), written by hand: a list of format 3 and plan.json.
// Used by test/install/list-update.test.js and test/dashboard/one-list-dashboard.test.js. A made-up project.
const fs = require("node:fs");
const path = require("node:path");

const at = (day, hour = 9) => `2026-01-${String(day).padStart(2, "0")}T${String(hour).padStart(2, "0")}:00:00.000Z`;

/** A stored story; `done`: finished on that day (null: done with no doneAt); `idea`: in the Inbox */
function story(id, title, { done, idea, ...more } = {}) {
  const end = done === undefined ? {} : { resolution: { kind: "done", by: "you", ...(done === null ? {} : { at: at(done) }) } };
  return { id, title, details: `Why ${title}.`, kind: "docs", level: "story", milestone: null, doneWhen: [], log: [], needs: null, agent: null, link: null, linkedAt: null,
    steps: [], nextStep: 1, order: id, by: "you", addedAt: at(1), updatedAt: at(1), touchedAt: at(1), doneAt: done ? at(done) : null, ...(idea ? { inbox: true } : {}), ...end, ...more };
}

const track = (id, name, stories, retiredAt = null) => ({ id, name, direction: `Where ${name} goes`, stories, retiredAt });
const batch = (ids, more = {}) => ({ name: "Night one", goal: "Safe carts", ids, at: at(3), ...more });

/** <main>/.trickster: stories.json (format 3), plan.json (unless none; a string is written as it is), facts.jsonl, format.json */
function writeOld(main, { items, batch: open, plan, facts = [], format, version }) {
  const dir = path.join(main, ".trickster");
  fs.mkdirSync(dir, { recursive: true });
  const list = { version: 3, next: Math.max(...items.map((item) => item.id)) + 1, items, foreign: [], inboxRepaired: true, ...(open ? { batch: open } : {}) };
  fs.writeFileSync(path.join(dir, "stories.json"), `${JSON.stringify(list, null, 2)}\n`);
  if (plan !== null && plan !== undefined) fs.writeFileSync(path.join(dir, "plan.json"), typeof plan === "string" ? plan : `${JSON.stringify(plan, null, 2)}\n`);
  if (facts.length) fs.writeFileSync(path.join(dir, "facts.jsonl"), facts.map((fact) => `${JSON.stringify(fact)}\n`).join(""));
  if (format) fs.writeFileSync(path.join(dir, "format.json"), JSON.stringify({ format, version }));
  return dir;
}

module.exports = { at, story, track, batch, writeOld };
