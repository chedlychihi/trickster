// Shared by test/story/story-outside-change.test.js and test/lib/story-outside-writers.test.js (docs/specs/story-truth-part0.md, 0a):
// the write log is <state>/backups/list/manifest.jsonl; a baseline line is one that holds `wrote`. The texts are word for
// word the spec's A5. Fixtures never call the product's `copies.baseline`: a baseline a test needs is written by hand here.
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const TAIL = "; look: trickster story restore; keep it: trickster story restore --seen";
const sha = (buffer) => crypto.createHash("sha256").update(buffer).digest("hex");
const manifestFile = (p) => path.join(p.state, "backups", "list", "manifest.jsonl");
const parse = (line) => { try { return JSON.parse(line); } catch { return null; } };
/** every manifest line, parsed, oldest first */
const manifest = (p) => (fs.existsSync(manifestFile(p)) ? fs.readFileSync(manifestFile(p), "utf8").split("\n").filter(Boolean).map(parse).filter(Boolean) : []);
/** the lines that hold `wrote` (a baseline, or a seen line) */
const baselines = (p) => manifest(p).filter((line) => typeof line.wrote === "string");
const listBytes = (p) => fs.readFileSync(path.join(p.state, "stories.json"));
const factsCount = (p) => { try { return fs.readFileSync(path.join(p.state, "facts.jsonl"), "utf8").split("\n").filter((line) => line.trim()).length; } catch { return 0; } };

const listText = ({ at, cmd }) => `Needs you: state changed outside the tool: stories.json (last tool write ${at}, ${cmd || "command unknown"})${TAIL}`;
const factsText = (now, was, { at }) => `Needs you: state changed outside the tool: facts.jsonl (${now} lines, ${was} at the last tool write ${at})${TAIL}`;
const bothText = ({ at, cmd }) => `Needs you: state changed outside the tool: stories.json, facts.jsonl (last tool write ${at}, ${cmd || "command unknown"})${TAIL}`;
const printed = (done, text) => `${done.stdout}`.split(/\r?\n/).includes(text);
const anyLine = (done) => /state changed outside the tool/.test(`${done.stdout}${done.stderr}`);

/** the list edited by fs, as an agent would (the first story's title); returns the new bytes */
function edit(p, title = "Edited by hand") {
  const file = path.join(p.state, "stories.json");
  const list = JSON.parse(fs.readFileSync(file, "utf8"));
  list.items[0].title = title;
  fs.writeFileSync(file, `${JSON.stringify(list, null, 2)}\n`);
  return fs.readFileSync(file);
}

/** facts.jsonl cut to its first line */
function cutFacts(p) {
  const file = path.join(p.state, "facts.jsonl");
  fs.writeFileSync(file, `${fs.readFileSync(file, "utf8").split("\n").filter((line) => line.trim())[0]}\n`);
}

/** a baseline line for the list and facts on disk now, written by hand (a fixture, never the product's function) */
function handBaseline(p, extra = {}) {
  fs.mkdirSync(path.dirname(manifestFile(p)), { recursive: true });
  fs.appendFileSync(manifestFile(p), `${JSON.stringify({ at: new Date().toISOString(), wrote: sha(listBytes(p)), facts: factsCount(p), cmd: "hand", ...extra })}\n`);
}

/** `story check --json` parsed: { done, json } */
function checkJson(p) {
  const done = p.run("check", "--json");
  let json = null;
  try { json = JSON.parse(done.stdout); } catch { /* the assertion names it */ }
  return { done, json };
}

module.exports = { TAIL, sha, manifest, manifestFile, baselines, listBytes, factsCount, listText, factsText, bothText, printed, anyLine, edit, cutFacts, handBaseline, checkJson };
