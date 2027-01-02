// #1491 (docs/specs/one-away.md, Test plan and part F): one way to work unattended is also one name in the texts. Skills,
// rules and feature pages name no "Night run" mode and no removed switch or command; typed phrases (`night run until 7`,
// "night run off") stay, so code spans and quotes are left out of the name check.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { ROOT } = require("../helpers/project");

const T = { timeout: 120000 };
const read = (file) => fs.readFileSync(path.join(ROOT, file), "utf8");
const files = execFileSync("git", ["ls-files", "--", "skills/*.md", "rules/*.md", "docs/features/*.md"], { cwd: ROOT, encoding: "utf8", windowsHide: true }).split("\n").filter(Boolean);
const found = (pattern, clean = (text) => text) => files.flatMap((file) => clean(read(file)).split(/\r?\n/).filter((line) => pattern.test(line)).map((line) => `${file}: ${line.trim().slice(0, 80)}`));
const unquoted = (text) => text.replace(/`[^`\n]*`/g, "").replace(/"[^"\n]*"/g, "");

test("no skill, rule or feature page names Night run as a mode", T, () => {
  assert.deepEqual(found(/night[ -]run/i, unquoted), []);
});

test("no skill, rule or feature page names the removed switches, commands and settings", T, () => {
  assert.deepEqual(found(/\bnightRun\b|\briskyMerge\b|risky merge (on|off)|work --away|trickster work (night|light)|work\.profiles\.night|modes\.awayLengths/), []);
});

test("modes.md holds the rules of Away: its phrases, its length, the run limit and what ends it", T, () => {
  const modes = read("skills/orchestrate/modes.md");
  for (const rule of [/away until/, /awayHours/, /12\.5/, /cap \d+|, cap N/, /night run off/, /end the session and away/]) assert.match(modes, rule);
  assert.match(read("skills/orchestrate/preparation.md"), /--ready/, "the steps stay in preparation.md");
});

test("the parity row of the unattended guard names the state that holds it now", T, () => {
  const row = read("docs/parity.md").split(/\r?\n/).find((line) => line.startsWith("| Night guard")) || "";
  assert.match(row, /away\.json/);
  assert.doesNotMatch(row, /awayEndedAt/);
});
