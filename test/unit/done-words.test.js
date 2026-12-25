// Rules of the Done section's words (docs/specs/done-section.md, "Test plan", #1194): day and time words, as many names as fit.
// THE HOOKS, dashboard-src/board/done/words.js (no markup):
//   timeWords(at, now)        at: ms; "today, 05:37" | "yesterday 23:00" | "Wednesday 16-12"
//   dayName(day, now)         day: "YYYY-MM-DD" | "none"; "Today 23-12" | "Monday 21-12" | "No date"
//   namesThatFit(names, fits) → how many of the first names are shown: the most, at most 3, for which fits(those names) is true
process.env.TZ = "Europe/Berlin";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const FILE = path.join(__dirname, "..", "..", "dashboard-src", "board", "done", "words.js");
const load = async () => {
  assert.ok(fs.existsSync(FILE), "not built: dashboard-src/board/done/words.js, the section's day and time words");
  return import(pathToFileURL(FILE).href);
};
const at = (month, date, hours = 12, minutes = 0) => new Date(2026, month - 1, date, hours, minutes).getTime();

test("part A: a time is today, yesterday, or the week day and date, by this PC's calendar", { timeout: 120000 }, async () => {
  const { timeWords } = await load();
  const now = at(12, 23, 8, 0);
  assert.equal(timeWords(at(12, 23, 5, 37), now), "today, 05:37");
  assert.equal(timeWords(at(12, 22, 23, 0), now), "yesterday 23:00");
  assert.equal(timeWords(at(12, 16, 9, 0), now), "Wednesday 16-12");
  assert.equal(timeWords(at(3, 28, 23, 30), at(3, 29, 3, 30)), "yesterday 23:30", "the night summer time starts");
});

test("part B: a day row is Today, else its week day and date, yesterday too; no date says so", { timeout: 120000 }, async () => {
  const { dayName } = await load();
  const now = at(12, 23, 8, 0);
  assert.equal(dayName("2026-12-23", now), "Today 23-12");
  assert.equal(dayName("2026-12-22", now), "Tuesday 22-12");
  assert.equal(dayName("2026-12-21", now), "Monday 21-12");
  assert.equal(dayName("none", now), "No date");
});

test("part B: as many names as fit whole, at most three", { timeout: 120000 }, async () => {
  const { namesThatFit } = await load();
  const upTo = (room) => (shown) => shown.join(" · ").length <= room;
  const names = ["aaaa", "bbbb", "cccc", "dddd", "eeee"];
  assert.equal(namesThatFit(names, upTo(1000)), 3);
  assert.equal(namesThatFit(names, upTo(12)), 2);
  assert.equal(namesThatFit(names, upTo(4)), 1);
  assert.equal(namesThatFit(names, upTo(3)), 0, "no name is cut");
  assert.equal(namesThatFit(["only"], upTo(1000)), 1);
});

test("part B: the footers say what is still to come, a count of 0 left out", { timeout: 120000 }, async () => {
  const { countWords, daysWords } = await load();
  assert.equal(countWords([[1, "new"], [13, "better"], [0, "fixed"], [12, "closed"]]), "1 more new, 13 better, 12 closed");
  assert.equal(countWords([[0, "today"], [12, "closed"]]), "12 more closed");
  assert.equal(countWords([[0, "new"]]), "");
  assert.equal(daysWords(16, "on Wednesday", 29), "16 more on Wednesday, then 29 days");
  assert.equal(daysWords(16, "on Wednesday", 0), "16 more on Wednesday");
  assert.equal(daysWords(0, "", 23), "23 more days");
  assert.equal(daysWords(0, "", 1), "1 more day");
  assert.equal(daysWords(0, "", 0), "");
});
