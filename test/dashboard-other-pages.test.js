// #406 standing check (docs/specs/dashboard-components.md, Test plan "Standing", Decision 4): parts 4-10 change the Board only.
// On one fixture the <main> HTML of Checks, Runs, a Run, Changes, Codex, To-do and Sweep equals its saved copy in
// test/fixtures/dashboard-other-pages (one assert per page; the shell is left out). Times, ids of time and the project's
// folder are normalised, so the copy is the same on every run. Save again, on purpose, with SAVE_OTHER_PAGES=1.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { board3, serve, ask, ROOT } = require("./helpers/board3");

const SAVED = path.join(ROOT, "test", "fixtures", "dashboard-other-pages");
const PAGES = [["checks", "/checks"], ["runs", "/runs"], ["run", "/runs/3000-red"], ["changes", "/changes"], ["codex", "/codex"], ["todo", "/todo"], ["sweep", "/sweep"]];

/** What varies between runs: the temp folder, ISO times, relative ages, clock times, durations, the pid, the release */
const VERSION = /\b\d+\.\d+\.\d+(?:-[a-z]+\.\d+)?\b/g;
const normal = (html, where) => html.replace(VERSION, "<version>")
  .split(where.main).join("<project>").split(where.dir).join("<store>")
  .replace(/\d{4}-\d\d-\d\dT[\d:.]+Z/g, "<iso>")
  .replace(/\b\d+ ?(?:s|sec|min|h|d|w) ago\b|\bjust now\b|\b\d{1,2}:\d{2}(?::\d{2})?\b|\b\d+ min\b|\b\d{1,2} [A-Z][a-z]{2}\b/g, "<time>")
  .replace(/\b\d{4}-\d\d-\d\d (?=<time>)/g, "<date> ") // a date with its clock time is relative to now (a hand-off a day ago)
  .replace(/\bpid[^<"]{0,6}\d+/gi, "<pid>");

let drawn;
async function pages(t) {
  if (drawn) return drawn;
  const where = board3(t, { config: { codex: { enabled: true } } });
  const dashboard = await serve(t, where.main);
  drawn = {};
  for (const [name, route] of PAGES) {
    const answer = await ask(dashboard, `/api/part/main?path=${encodeURIComponent(route)}`);
    assert.equal(answer.status, 200, route);
    drawn[name] = normal(answer.body, where);
  }
  return drawn;
}

for (const [name] of PAGES) {
  test(`the ${name} page's main HTML equals its saved copy (the Board-only parts leave it alone)`, async (t) => {
    const file = path.join(SAVED, `${name}.html`);
    const html = (await pages(t))[name];
    if (process.env.SAVE_OTHER_PAGES) { fs.mkdirSync(SAVED, { recursive: true }); fs.writeFileSync(file, html); }
    assert.ok(fs.existsSync(file), `no saved copy ${file}: run with SAVE_OTHER_PAGES=1 once`);
    assert.equal(html, fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n").replace(VERSION, "<version>")); // a checkout may turn LF into CRLF
  });
}
