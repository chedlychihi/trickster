// The documents of the Plan's tests (docs/specs/dashboard-complete.md, Part C, #980), over planSample: four hand-off folder files (one of a
// reviewer), two session reports and one spec, each with its own age, so the newest-first order is known.
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { planSample, openPlan } = require("./new-plan-sample");
const { ask, json, words, board, serve } = require("./new-board-sample");
const { put } = require("./status-band");

const NIGHT_BODY = "## Merged\n\n+ One helper for every git call\n\n<script>alert(1)</script> <img src=x onerror=alert(2)>\n";

/** The seven documents, newest first: rel, heading, subject (the heading without a chip word), kind, minutes old, story */
function documentsOf(s) {
  const hand = (name) => `.trickster/handoffs/${name}.md`;
  return [
    { rel: hand(`${s.building}-builder`), heading: "Hand-off: Builder stopped at the last tests", subject: "Builder stopped at the last tests", kind: "handoff", age: 10, story: s.building },
    { rel: hand(`${s.done[0]}-builder`), heading: "First build, picture check next", kind: "handoff", age: 30, story: s.done[0] },
    { rel: hand(`${s.done[0]}-security-reviewer`), heading: "Round 1, two fixes asked", kind: "review", age: 50, story: s.done[0] },
    { rel: hand(`${s.many[1]}-builder`), heading: "Filler notes", kind: "handoff", age: 70, story: s.many[1] },
    { rel: "session-reports/night-report-run.md", heading: "Night report: 7 stories merged", subject: "7 stories merged", kind: "night", age: 200, story: null },
    { rel: "docs/specs/dashboard-complete.md", heading: "Dashboard complete", kind: "spec", age: 1500, story: null },
    { rel: "session-reports/night-report-older.md", heading: "An older night", kind: "night", age: 5000, story: null },
  ].map((one) => ({ ...one, subject: one.subject || one.heading }));
}

function docsSample(t) {
  const s = planSample(t);
  const docs = documentsOf(s);
  for (const one of docs) put(s.where.main, one.rel, `# ${one.heading}\n\n${one.kind === "night" ? NIGHT_BODY : "Text.\n"}`, one.age);
  return { ...s, docs };
}

/** `n` more hand-offs of no story, older than the sample's, each "Note <i>" */
function manyNotes(main, n, from = 6000) {
  for (let i = 0; i < n; i += 1) put(main, `.trickster/handoffs/note-${String(i).padStart(3, "0")}.md`, `# Note ${i}\n`, from + i);
}

/** GET /api/reports (the listing): { total, rows: [{ dir, name, kind, title, at, story: { id, short } | null }] } */
async function listing(dashboard, query = "") {
  const answer = await ask(dashboard, `/api/reports${query}`);
  assert.equal(answer.status, 200, `GET /api/reports${query} (the document listing)`);
  return json(answer);
}
const open = (dashboard, row) => ask(dashboard, `/api/reports/${row.dir}/${encodeURIComponent(row.name)}`);

/** The Board with the Plan opened and the document table drawn */
async function openDocs(t, where) {
  const page = await board(t, await serve(t, where.main));
  openPlan(page);
  const agents=page.$('[data-section="agents"]');
  if(!agents.hasAttribute("open")) agents.querySelector("summary").click();
  await page.until(() => page.$('[data-docs="all"] [data-doc]'), 6000, "the All reports table's rows [data-docs=all] [data-doc]");
  return page;
}
const rows = (page, place) => [...page.$$(`${place} [data-doc]`)];
const titles = (list) => list.map((el) => words(el.querySelector("[data-doc-title]")));

module.exports = { docsSample, manyNotes, listing, open, openDocs, rows, titles, put, fs, path };
