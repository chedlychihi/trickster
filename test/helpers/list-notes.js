// Shared by the punch-list tests (docs/specs/triage-pass.md values 9 to 11, story #917, part 2 of #713): the triage pass
// project of test/helpers/triage-pass.js (reused whole: pile, answer, check, apply, undo) plus punch lists with notes and
// specs whose `## Touches` names files. The shapes below are the choices of these tests (the spec fixes the commands, not
// the files); change them here, in one place:
//   a note = a log entry { at, by, type: "note", kind: "report", text: "<file>: <what is wrong>", from?: <story id>,
//            files?: [path | { path, proposed: true }], closed?: { at, by: "taken by #<id>" | "outdated" | "owner" } }
//   the note's number = its 1-based place among the `note` entries of the punch list's log (closed ones keep theirs).
//   `files` is stored when the text starts with `<file>: `; an agent's added file is { path, proposed: true }.
const fs = require("node:fs");
const path = require("node:path");
const { pile, track, fresh, due, open, main, listed, ids, ago } = require("./triage-pass");

/** One note entry; `days` old; `closed`: the text of its closing, e.g. "taken by #30" */
const note = (text, { days = 5, from, closed, files, by = "claude" } = {}) => ({
  at: ago(days), by, type: "note", kind: "report", text, ...(from ? { from } : {}), ...(files ? { files } : {}),
  ...(closed ? { closed: { at: ago(1), by: closed } } : {}) });
/** The punch list the test-health check files (title "Punch list: tests"), size S so a quick win would take it */
const punch = (id, notes, fields = {}) => open(id, { title: "Punch list: tests", kind: "chore", size: "S", details: "Slow and flaky test files.", log: notes, ...fields });

/** A project with the stories and `batch` (days ago the batch began; none: no batch) */
function notesProject(t, items, { batch = 3, ...options } = {}) {
  const list = batch ? { batch: { name: "b1", goal: null, ids: [], at: ago(batch) } } : {};
  return pile(t, items, { ...options, config: { branches: { base: "main" }, ...options.config }, list: { ...list, ...(options.list || {}) }, files: options.files || ["src/cart.js", "src/badge.js", "src/total.js"] });
}

/** The spec of story `id`, committed on the base branch, whose `## Touches` names `files` */
function specOf(p, id, files) {
  const name = `docs/specs/story-${id}.md`;
  fs.mkdirSync(path.join(p.main, "docs", "specs"), { recursive: true });
  fs.writeFileSync(path.join(p.main, name), ["<!-- template: spec v4 -->", `# Fix the cart (story #${id})`, "", "Feature: fix it", "", "## Touches", "",
    `**Files and callers**: ${files.map((file) => `\`${file}\``).join(", ")}.`, ""].join("\n"));
  p.git("add", name);
  p.git("commit", "-q", "-m", `spec ${id}`);
}

/** The notes of a punch list as stored: [{ n, text, closed }] */
const notesOf = (p, id) => (p.item(id).log || []).filter((entry) => entry.type === "note").map((entry, at) => ({ n: at + 1, text: entry.text, closed: entry.closed?.by, from: entry.from, files: entry.files }));
const openOf = (p, id) => notesOf(p, id).filter((one) => !one.closed).map((one) => one.n);
/** The lines `story notes --for` prints: [{ k, list, n, text }] (`<k>. #<list> note <n>: <text>`) */
const offered = (text) => [...String(text).matchAll(/^\s*(\d+)\.\s+.*?\(#(\d+)\)\s+note\s+(\d+):\s*(.*)$/gm)].map((one) => ({ k: Number(one[1]), list: Number(one[2]), n: Number(one[3]), text: one[4] }));
/** A punch list's notes shaped as the agent's fix group: { id, exit: "fix", notes: [n...], title, doneWhen } */
const group = (id, notes, extra = {}) => ({ id, exit: "fix", notes, title: `Fix the ${notes.length} leftovers`, doneWhen: ["the leftovers are gone"], ...extra });

module.exports = { pile, track, fresh, due, open, main, listed, ids, ago, note, punch, notesProject, specOf, notesOf, openOf, offered, group };
