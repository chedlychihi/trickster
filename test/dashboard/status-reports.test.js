// The Status band's reports (docs/specs/dashboard-status-band.md, #873, Test plan 3, 4, 5 and 10). Contract the tests pin:
//  - `scripts/dashboard/reports.js`: `listReports(root, config)` -> groups [{ id: "handoff"|"root"|"session", label, files:
//    [{ name, at, size }] }] (hand-off folder, repo root plan-*.md, session-reports/; top-level .md files only, newest
//    first, empty groups left out), `readReport(root, config, group, name)` -> { status: 200, name, at, size, text, truncated }
//    or { status: 404 } (a name of the listed set only; no link; real path inside its folder; first 200 KB);
//  - `scripts/dashboard/markdown.js`: `renderMarkdown(text)` -> escaped html of headings, tables, lists, code, paragraphs;
//  - `GET /api/reports/<group>/<name>` -> 200 { name, at, html, truncated } or 404.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { statusProject, serve, ask, put, writeReports, byAttr, oneByAttr, text, lib } = require("../helpers/status-band");

const T = { timeout: 120000 };
const KB = 1024;
const reports = () => lib("dashboard", "reports.js");
const names = (groups, id) => (groups.find((group) => group.id === id)?.files || []).map((file) => file.name);
const read = async (dashboard, group, name) => {
  const answer = await ask(dashboard, `/api/reports/${group}/${name}`);
  return { ...answer, json: answer.status === 200 ? JSON.parse(answer.body) : null };
};

test("reports: the three sources are listed in groups, newest first, and other files are not", T, async (t) => {
  const where = statusProject(t);
  writeReports(where.main);
  const groups = reports().listReports(where.main, where.store.config);
  assert.deepEqual(groups.map((group) => group.id), ["handoff", "root", "session"]);
  assert.deepEqual(names(groups, "handoff"), ["870-security-reviewer.md", "839-card-reviewer.md"], "the hand-off folder, newest first, no .json");
  assert.deepEqual(names(groups, "root"), ["plan-status-06-12.md", "plan-05-12.md"], "plan-*.md at the root only, newest first");
  assert.deepEqual(names(groups, "session"), ["night-run.md", "older-run.md"], "session-reports/ top level .md only, newest first");
  const file = groups[0].files[0];
  assert.ok(Date.parse(file.at) > Date.now() - 31 * 60000 && Date.parse(file.at) < Date.now(), "each file carries the time it changed");
});

test("reports: the Board's band lists them, one clickable row per file", T, async (t) => {
  const where = statusProject(t);
  writeReports(where.main);
  const dashboard = await serve(t, where.main);
  const page = (await ask(dashboard, "/old")).body;
  const list = oneByAttr(page, "data-status-reports");
  const rows = byAttr(list, "data-report-open");
  assert.deepEqual(rows.map((row) => `${/data-report-group="([^"]*)"/.exec(row)?.[1]}/${/data-report-name="([^"]*)"/.exec(row)?.[1]}`),
    ["handoff/870-security-reviewer.md", "handoff/839-card-reviewer.md", "root/plan-status-06-12.md", "root/plan-05-12.md", "session/night-run.md", "session/older-run.md"]);
  assert.doesNotMatch(text(list), /notes\.md|test-audit|inner\.md|notes\.txt|session\.json/, "unlisted files are not shown");
});

test("reports: a report holding <script> renders as escaped text, in the renderer and through the route", T, async (t) => {
  const hostile = "# Title <img src=x onerror=alert(1)>\n\n<script>alert(1)</script>\n\n| a | b |\n|---|---|\n| <b>x</b> | 2 |\n\n- <i>item</i>\n\n```\n<script>code</script>\n```\n";
  const html = lib("dashboard", "markdown.js").renderMarkdown(hostile);
  for (const tag of ["<h1", "<table", "<li", "<pre", "<p"]) assert.ok(html.includes(tag), `${tag} is drawn`);
  assert.doesNotMatch(html, /<script|<img|<b>|<i>/, "no hostile tag survives");
  assert.ok(html.includes("&lt;script&gt;alert(1)&lt;/script&gt;"), "the text shows escaped");
  const where = statusProject(t);
  put(where.main, "session-reports/evil.md", hostile, 1);
  const answer = await read(await serve(t, where.main), "session", "evil.md");
  assert.equal(answer.status, 200, answer.body);
  assert.doesNotMatch(answer.json.html, /<script|<img/, "the route's html is escaped too");
  assert.ok(answer.json.html.includes("&lt;script&gt;"));
});

test("reports: a name outside the listed set is refused with 404 (path segments, .., absolute path, unlisted name, link)", T, async (t) => {
  const where = statusProject(t);
  writeReports(where.main);
  const dashboard = await serve(t, where.main);
  const ok = await read(dashboard, "session", "night-run.md");
  assert.equal(ok.status, 200, `a listed name reads (the route exists): ${ok.body}`);
  const outside = put(where.main, "outside.md", "# Secret\n", 1);
  const link = path.join(where.main, "session-reports", "linked.md");
  try { fs.symlinkSync(outside, link, "file"); } catch { fs.symlinkSync(path.dirname(outside), link, "junction"); } // no file link right: a junction
  assert.ok(fs.lstatSync(link).isSymbolicLink(), "fixture: a link sits in the folder");
  const refused = [
    ["session", "..%2Fplan-05-12.md"], ["session", "..%5Cplan-05-12.md"], ["session", "%2E%2E%2Fplan-05-12.md"], ["session", "deep%2Finner.md"],
    ["root", encodeURIComponent(path.join(where.main, "plan-05-12.md"))], ["root", encodeURIComponent(outside)],
    ["root", "notes.md"], ["session", "notes.txt"], ["handoff", "session.json"], ["session", "linked.md"], ["nogroup", "night-run.md"],
  ];
  for (const [group, name] of refused) assert.equal((await read(dashboard, group, name)).status, 404, `${group}/${name}`);
  assert.deepEqual(names(reports().listReports(where.main, where.store.config), "session"), ["night-run.md", "older-run.md"], "a link is never listed");
});

test("reports: at most 200 KB of a report is read, and the answer says it was cut", T, async (t) => {
  const where = statusProject(t);
  put(where.main, "session-reports/big.md", `${"x".repeat(300 * KB)}\n`, 1);
  put(where.main, "session-reports/small.md", "# Small\n", 1);
  const direct = reports().readReport(where.main, where.store.config, "session", "big.md");
  assert.equal(direct.status, 200);
  assert.equal(direct.truncated, true);
  assert.ok(Buffer.byteLength(direct.text) <= 200 * KB, "no more than 200 KB");
  assert.equal(reports().readReport(where.main, where.store.config, "session", "small.md").truncated, false);
  const answer = await read(await serve(t, where.main), "session", "big.md");
  assert.equal(answer.status, 200);
  assert.equal(answer.json.truncated, true);
  assert.ok(answer.json.html.length < 300 * KB, "the page gets the cut text");
});
