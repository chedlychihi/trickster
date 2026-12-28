// Draft way (docs/features/screen-work.md, Test plan "Journey draft-way-texts", story #938): the drawing of a screen is agent work, so these
// tests hold what a missing word or a wrong order can break. Each check is a stable word or label, never a whole sentence. Read-only
// tests of this checkout's files. The old line "Commit nothing; the picture list stays uncommitted" must be gone (Contract: the pictures
// are committed before a read); the old tests that held it stay as they are.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT } = require("../helpers/project");

const read = (...parts) => fs.readFileSync(path.join(ROOT, ...parts), "utf8").replace(/\r\n/g, "\n");
const flat = (text) => text.replace(/\s+/g, " ");
const lineCount = (...parts) => read(...parts).trimEnd().split("\n").length;
/** the body of the `## <name>` section of a file, or "" */
const section = (text, name) => new RegExp(`^## ${name}[^\\n]*\\n([\\s\\S]*?)(?=^## |(?![\\s\\S]))`, "m").exec(text)?.[1] ?? "";
/** every marker found one after the other (case kept): → the failing marker, or null */
const outOfOrder = (text, markers) => { let at = 0; for (const marker of markers) { const found = text.indexOf(marker, at); if (found < 0) return marker; at = found + marker.length; } return null; };

test("ux-reviewer.md has the run Problems and every read by a new agent (#1181 value 18), and the labels Sections, Keeps and Needs for the build (#1187: Sections replaces Parts)", { timeout: 120000 }, () => {
  const text = read("agents", "ux-reviewer.md");
  for (const label of ["Problems:", "Sections:", "Keeps:", "Needs for the build:"]) assert.ok(text.includes(label), label);
  const problems = flat(text.split("\n").filter((line) => line.includes("Problems:")).join(" "));
  assert.match(problems, /exist/i, "the Problems run knows a screen that exists (it opens it, read only)");
  assert.match(problems, /new/i, "and something new");
  assert.match(problems, /proof/i, "each problem has its proof");
  assert.match(problems, /nothing (is )?(drawn|draw)|draws? nothing|no drawing/i, "nothing is drawn in that run");
  const whole = flat(text);
  assert.doesNotMatch(whole, /did not improve|not the run that improved/i, "the known critic no longer reads again");
  assert.match(whole, /neither drew|new agent/i, "every read is by a new agent");
  assert.match(whole, /own list/i, "its own list first, then the older critique");
  assert.match(whole, /solved/i);
});

test("ux-reviewer.md commits the pictures before a read: the old 'commit nothing' line is gone; the file stays at 40 lines", { timeout: 120000 }, () => {
  const text = flat(read("agents", "ux-reviewer.md"));
  assert.doesNotMatch(text, /Commit nothing/);
  assert.doesNotMatch(text, /stays uncommitted/);
  assert.match(text, /commit[^.]{0,80}picture|picture[^.]{0,80}commit/i);
  assert.match(text, /trickster verdict APPROVED/, "the verdict command stays");
  assert.ok(lineCount("agents", "ux-reviewer.md") <= 40, "ux-reviewer stays at 40 lines");
});

test("ux-round.md: the way runs problems, research, looks, sections, improve, in that order (#1187); palettes between looks and sections (#1278)", { timeout: 120000 }, () => {
  const whole = read("skills", "orchestrate", "ux-round.md");
  assert.equal(section(whole, "A draft"), "", "A draft is replaced by the design way");
  assert.equal(outOfOrder(whole, ["Problems:", "Research:", "Looks:", "Sections:", "Improve:"]), null, "order of the runs");
  assert.equal(outOfOrder(section(whole, "The runs before the build"), ["Problems:", "Looks:", "Palettes:", "Sections:"]), null, "palettes come after the pick of a look, before the sections");
  const text = flat(whole);
  assert.match(text, /word for word/i, "the owner's answers go on the story word for word");
  assert.match(text, /at most one read/i, "one read a drawing (#1187)");
  assert.match(text, /Draft read:/, "the spec's proof line");
  assert.match(text, /commit[^.]{0,120}before[^.]{0,80}(draft read|last read)/i, "the pictures are committed before a read");
  assert.match(read("skills", "orchestrate", "ux-draw.md"), /Keeps:/);
});

test("ux-round.md away: the problems, the parts and the drawing are made; nothing is confirmed, both wait in the return report", { timeout: 120000 }, () => {
  const away = flat(section(read("skills", "orchestrate", "ux-round.md"), "Away"));
  assert.match(away, /problems/i);
  assert.match(away, /parts/i);
  assert.match(away, /draw/i);
  assert.match(away, /nothing[^.]{0,40}confirm|never confirm|not confirm/i);
  assert.match(away, /return report/i);
});

test("feature-build names when the long way runs (a page, a section or a flow) and when the short way stays", { timeout: 120000 }, () => {
  const text = flat(read("skills", "feature-build", "SKILL.md"));
  assert.match(text, /long way/i);
  assert.match(text, /short way/i);
  assert.match(text, /page[^.]{0,40}section[^.]{0,40}flow/i);
  assert.match(text, /Problems/, "the first step of the long way");
  assert.match(text, /spec's head|head of the spec/i, "the spec's head says which ran");
});

test("rules/feature-spec.md forbids mock-up code as product code only; the clickable drawing is the reviewer's own file", { timeout: 120000 }, () => {
  const text = flat(read("rules", "feature-spec.md"));
  assert.doesNotMatch(text, /Never generate mock-up code\./);
  assert.match(text, /never[^.]{0,60}mock-up[^.]{0,60}as product code|mock-up[^.]{0,60}never as product code/i);
});

test("the size limits of the changed files hold", { timeout: 120000 }, () => {
  for (const [file, limit] of [["agents/ux-reviewer.md", 40], ["skills/orchestrate/ux-round.md", 90], ["skills/orchestrate/ux-draw.md", 90], ["skills/orchestrate/ux-read.md", 90], ["skills/orchestrate/ux-built.md", 90], ["skills/feature-build/SKILL.md", 90], ["rules/feature-spec.md", 200]]) {
    assert.ok(lineCount(...file.split("/")) <= limit, `${file} is over ${limit} lines`);
  }
});
