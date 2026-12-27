// docs/specs/story-three-things.md, "Test plan", Texts (#1192): what trickster ships no longer names a gone command or a
// main story.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT } = require("../helpers/project");

const GONE = [/(?:`|trickster )story (?:done|drop|resolve|delete|triage|sweep|main|upkeep|merge|milestones|step-done|step-undo)\b/,
  /`--(?:parent|tag|milestone|aim|gain)\b|story set [^`\n]*--(?:parent|tag|milestone|size|aim|gain)\b/, /\bmain[- ]stor(?:y|ies)\b/i];

const markdown = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory()
  ? markdown(path.join(dir, entry.name)) : entry.name.endsWith(".md") ? [path.join(dir, entry.name)] : []));

test("texts: no skill, rule or agent names a gone command or a main story", { timeout: 60000 }, () => {
  const named = ["skills", "rules", "agents"].flatMap((folder) => markdown(path.join(ROOT, folder))).flatMap((file) => fs.readFileSync(file, "utf8")
    .split("\n").flatMap((line, at) => (GONE.some((pattern) => pattern.test(line)) ? [`${path.relative(ROOT, file).replace(/\\/g, "/")}:${at + 1}`] : [])));
  assert.deepEqual(named, []);
});
