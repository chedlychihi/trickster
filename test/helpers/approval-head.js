// #730: what both approval-head test files share (spec approval-head): the commits that keep an approval or end it
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { gitIn } = require("./project");
const { put } = require("./ship");

const say = (r) => `${r.stdout}\n${r.stderr}`;
const said = (p, story, sha, verdict = "APPROVED", role = "card-reviewer") => p.fact(story, "verdict", "hook", { role, verdict, sha });
const withFacts = (p) => {
  const file = path.join(p.state, "facts.jsonl");
  p.fact = (story, kind, by, data = {}) => fs.appendFileSync(file, `${JSON.stringify({ ts: new Date().toISOString(), story, kind, by, data })}\n`);
  p.facts = (kind) => (fs.existsSync(file) ? fs.readFileSync(file, "utf8").split("\n").filter(Boolean).map(JSON.parse) : []).filter((one) => !kind || one.kind === kind);
  return p;
};

// #730 (docs/features/reviews-and-building.md, "The head an approval counts at"): the approved sha, or only version commits and clean base merges on it
const VERSIONS = { "package.json": '{ "name": "shop", "version": "1.0.0" }\n', ".claude-plugin/plugin.json": '{ "name": "shop", "version": "1.0.0" }\n' };
const commit = (p, files, message) => {
  for (const [file, text] of Object.entries(files)) put(p.wt, file, text);
  gitIn(p.wt, "add", "-A"); gitIn(p.wt, "commit", "-qm", message);
};
const bump = (p, extra = "", version = "1.0.1") => commit(p, Object.fromEntries(Object.keys(VERSIONS).map((file) => [file, `{ "name": "shop", "version": "${version}"${extra} }\n`])), `Version ${version}`);
const onBase = (p) => { put(p.main, "B/base.txt", "moved\n"); p.git("add", "-A"); p.git("commit", "-qm", "base moved"); p.git("push", "-q", "origin", "main"); };
const baseMerge = (p) => { onBase(p); gitIn(p.wt, "merge", "-q", "--no-ff", "--no-edit", "main"); };
/** what lands on top of the approved sha and keeps the approval */
const COUNTS = {
  "a version commit": bump, "a clean merge of the base": baseMerge, "a base merge, then a version commit": (p) => { baseMerge(p); bump(p); },
  "a version commit, then a base merge": (p) => { bump(p); baseMerge(p); },
  "two version commits in a row": (p) => { bump(p); bump(p, "", "1.0.2"); },
};
/** and what ends it */
const STALE = {
  "a code commit": (p) => commit(p, { "A/more.txt": "more\n" }, "more code"),
  "a version commit that changes more than the version": (p) => bump(p, ', "bin": "x.js"'),
  "a base merge with an edit of its own": (p) => {
    onBase(p); gitIn(p.wt, "merge", "-q", "--no-ff", "--no-commit", "main");
    commit(p, { "A/extra.txt": "slipped in\n" }, "Merge main");
  },
  "a merge of another branch": (p) => {
    const branch = gitIn(p.wt, "rev-parse", "--abbrev-ref", "HEAD").trim();
    gitIn(p.wt, "checkout", "-q", "-b", "side"); commit(p, { "A/side.txt": "side\n" }, "side");
    gitIn(p.wt, "checkout", "-q", branch); gitIn(p.wt, "merge", "-q", "--no-ff", "--no-edit", "side");
  },
};
/** the one line that refuses: the approved sha, the head, the reviewer to run */
const refuses = (output, sha, head, role) => assert.ok(output.split(/\r?\n/).some((line) => [sha.slice(0, 7), head.slice(0, 7), role].every((part) => line.includes(part))),
  `one line names ${sha.slice(0, 7)}, ${head.slice(0, 7)} and ${role}:\n${output}`);

module.exports = { say, said, withFacts, VERSIONS, commit, bump, baseMerge, COUNTS, STALE, refuses };
