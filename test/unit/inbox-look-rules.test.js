// Rules of docs/specs/inbox-look.md (#1017, values 2 and 3): the kind-to-icon map and the age rule of dashboard-src/inbox/data.js.
// THE SHAPE the builder follows: ideaKind(row) → { icon, word } (icon: a name of shared/Icon.jsx); ageOf(row, now) → { text, tone },
// nothing for a time that cannot be read or lies ahead.
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { ROOT } = require("../helpers/project");

const data = () => import(pathToFileURL(path.join(ROOT, "dashboard-src", "inbox", "data.js")).href);
const HOUR = 3600000, DAY = 24 * HOUR, NOW = Date.UTC(2026, 11, 19, 12);

test("ideaKind gives each kind its own icon and word", { timeout: 60000 }, async () => {
  const { ideaKind } = await data();
  const of = (kind, title = "An idea") => ideaKind({ kind, title });
  assert.equal(of("fix").icon, "wrench");
  assert.equal(of("docs").icon, "file");
  assert.equal(new Set(["other", "feature", "fix", "docs", "chore"].map((kind) => of(kind).icon)).size, 5);
  assert.deepEqual(["other", "feature", "fix", "docs", "chore"].map((kind) => of(kind).word), ["Idea", "Feature", "Fix", "Docs", "Chore"]);
});

test("ideaKind draws the idea icon for a kind it does not know, or none", { timeout: 60000 }, async () => {
  const { ideaKind } = await data();
  const bulb = ideaKind({ kind: "other", title: "An idea" }).icon;
  for (const kind of ["list", "session-problems", "spike", "", undefined]) assert.equal(ideaKind({ kind, title: "An idea" }).icon, bulb, String(kind));
  assert.equal(ideaKind({ kind: "spike", title: "An idea" }).word, "spike", "a project's own kind as written");
});

test("ideaKind tells a retro by either title, whatever its kind", { timeout: 60000 }, async () => {
  const { ideaKind } = await data();
  const retro = ideaKind({ kind: "chore", title: "[Retro] week 50" });
  assert.equal(retro.word, "Retro");
  assert.notEqual(retro.icon, ideaKind({ kind: "chore", title: "An idea" }).icon);
  assert.deepEqual(ideaKind({ kind: "docs", title: "Weekly retro 19-12" }), retro);
});

test("ageOf says today, days, then weeks, amber from 7 days", { timeout: 60000 }, async () => {
  const { ageOf } = await data();
  const at = (gone) => new Date(NOW - gone).toISOString();
  const cases = [[0, "today", "muted"], [23 * HOUR, "today", "muted"], [6 * DAY, "6d", "muted"], [7 * DAY, "7d", "amber"], [13 * DAY, "13d", "amber"], [14 * DAY, "2w", "amber"]];
  for (const [gone, text, tone] of cases) assert.deepEqual(ageOf({ addedAt: at(gone) }, NOW), { text, tone }, text);
  assert.deepEqual(ageOf({ touchedAt: at(3 * DAY) }, NOW), { text: "3d", tone: "muted" }, "touchedAt when addedAt is missing");
});

test("ageOf says nothing for a time that cannot be read or lies ahead", { timeout: 60000 }, async () => {
  const { ageOf } = await data();
  assert.ok(!ageOf({ addedAt: "not a date" }, NOW));
  assert.ok(!ageOf({ addedAt: new Date(NOW + DAY).toISOString() }, NOW));
});
