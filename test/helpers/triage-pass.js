// Shared by the triage pass tests (docs/specs/triage-pass.md, story #713 part 1). The spec fixes the commands, not their
// files, so the choices of these tests live here, in one place:
//   `story triage pack` writes one pass file under <state>/triage/ and prints its path as the FIRST line of stdout.
//   The answer file is one JSON object per line: { id, exit, reason?, ... } with exit one of
//     home { track | parent }, accept { main }, step { story }, duplicate { to },
//     close { proof: "built", pr } or { proof: "outdated", story | pr }, keep.
//   `story triage check <answer>` prints the numbered list (`<n>. #<id> ...`); `apply <answer> [--except 3,7] | --none`;
//   `undo`. A merged PR is what the fake gh lists: { number, title, state: "MERGED", files: [{ path }] }.
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { inbox, idea, PAST } = require("./inbox-work");
const { story, main } = require("./simplify");

const DAY = 86400000;
const ago = (days) => new Date(Date.now() - days * DAY).toISOString();
const track = (id, fields = {}) => ({ id, name: id[0].toUpperCase() + id.slice(1), direction: `${id} direction é`, stories: [], retiredAt: null, ...fields });
/** A fresh Inbox idea; a lower id is older, nothing is due */
const fresh = (id, fields = {}) => idea(id, { title: `Pile Ω ${id}`, details: "", addedAt: new Date(Date.now() - 5 * DAY + id * 1000).toISOString(), updatedAt: ago(1), touchedAt: ago(1), ...fields });
/** An Inbox idea untouched for `days` days: due for the owner's look */
const due = (id, days, fields = {}) => fresh(id, { addedAt: ago(days), updatedAt: ago(days), touchedAt: ago(days), expiresAt: PAST, ...fields });
/** An open story, not in the Inbox */
const open = (id, fields = {}) => story(id, { title: `Pile Ω ${id}`, addedAt: ago(5), updatedAt: ago(1), touchedAt: ago(1), ...fields });

/** A project with `items` and the plan's `tracks`; the pass commands as p.tri / p.pack / p.check / p.apply */
function pile(t, items, { tracks = [track("alpha")], files = ["src/cart.js", "src/badge.js"], ...options } = {}) {
  const p = inbox(t, items, options);
  // the list as the update leaves it (#1191): one order, the tracks on the list
  const { convert } = require("../../scripts/story/one-list");
  fs.writeFileSync(p.file, JSON.stringify(convert(p.saved(), { tracks, needs: [] }), null, 2));
  // a name in a story is a file only when the repository tracks it (spec value 7)
  for (const name of files) { fs.mkdirSync(path.dirname(path.join(p.wt, name)), { recursive: true }); fs.writeFileSync(path.join(p.wt, name), ""); }
  if (files.length) execFileSync("git", ["-C", p.wt, "add", ...files], { windowsHide: true });
  const planFile = path.join(p.state, "plan.json");
  fs.writeFileSync(planFile, JSON.stringify({ version: 1, tracks, needs: [] }));
  p.planFile = planFile;
  p.plan = () => require("../../scripts/story/tracks").readPlan(p.state); // the tracks live on the list once it is written (#1191)
  p.homeOf = (id) => p.plan().tracks.find((one) => one.stories.includes(id))?.id;
  p.passDir = path.join(p.state, "triage");
  p.passFiles = () => (fs.existsSync(p.passDir) ? fs.readdirSync(p.passDir) : []);
  p.tri = (...args) => p.cli(["triage", ...args]);
  p.pack = () => {
    const done = p.tri("pack");
    assert.equal(done.status, 0, `triage pack: ${done.stdout}${done.stderr}`);
    const file = done.stdout.split(/\r?\n/)[0].trim();
    assert.equal(fs.realpathSync.native(path.dirname(file)), fs.realpathSync.native(p.passDir), `the pass file is under <state>/triage: ${file}`);
    return { ...done, file, text: `${done.stdout}\n${fs.readFileSync(file, "utf8")}` };
  };
  p.answer = (lines) => {
    const file = path.join(p.dir, "answer Ω é.jsonl");
    fs.writeFileSync(file, `${lines.map((one) => JSON.stringify({ reason: "because é", ...one })).join("\n")}\n`);
    return file;
  };
  p.check = (lines) => p.tri("check", p.answer(lines));
  p.apply = (lines, ...flags) => p.tri("apply", p.answer(lines), ...flags);
  p.prs = (list) => fs.writeFileSync(p.ghFile, JSON.stringify(list.map((one) => ({ state: "MERGED", mergedAt: ago(2), closedAt: ago(2), headRefName: `fix/pr-${one.number}`, baseRefName: "main", headRefOid: "abc", ...one }))));
  p.ghCalls = () => (fs.existsSync(`${p.ghFile}.calls`) ? fs.readFileSync(`${p.ghFile}.calls`, "utf8").split("\n").filter(Boolean).map((one) => JSON.parse(one)) : []);
  /** Away as `trickster work night` leaves it, in the project's own git config */
  p.away = () => {
    p.git("config", "--local", "trickster.mode", "away");
    p.git("config", "--local", "trickster.awayStarted", new Date(Date.now() - 3600000).toISOString());
    p.git("config", "--local", "trickster.awayUntil", new Date(Date.now() + 8 * 3600000).toISOString());
  };
  p.bytes = () => [p.raw(), p.facts(), fs.readFileSync(planFile, "utf8")];
  return p;
}

/** The numbered list of a printed text: [{ n, id, text }] */
const listed = (text) => [...String(text).matchAll(/^\s*(\d+)\.\s+.*?\(#(\d+)\)(.*)$/gm)].map((one) => ({ n: Number(one[1]), id: Number(one[2]), text: one[3] }));
const ids = (text) => listed(text).map((one) => one.id);

module.exports = { pile, track, fresh, due, open, main, listed, ids, ago, DAY, PAST };
