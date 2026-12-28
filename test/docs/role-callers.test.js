// #1190 (docs/features/how-trickster-learns.md; docs/features/how-trickster-learns.md "Tests"): the shipped texts name the roles they
// start, and say what the roles do. Pure file reading, no process.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "..", "..");
const read = (file) => fs.readFileSync(path.join(ROOT, file), "utf8").replace(/\r\n?/g, "\n");
const filesUnder = (folder) => fs.readdirSync(path.join(ROOT, folder), { withFileTypes: true })
  .flatMap((entry) => (entry.isDirectory() ? filesUnder(`${folder}/${entry.name}`) : entry.name.endsWith(".md") ? [`${folder}/${entry.name}`] : []));
const texts = () => ["agents", "skills", "rules"].flatMap(filesUnder);
const writer = () => { assert.ok(fs.existsSync(path.join(ROOT, "agents", "spec-writer.md")), "agents/spec-writer.md"); return read("agents/spec-writer.md"); };

test("the skill and the role retro name the same steps, 1 to 3.2", { timeout: 120000 }, () => {
  for (const file of ["skills/retro/SKILL.md", "agents/retro.md"]) assert.match(read(file), /steps 1\s*(-|to)\s*3\.2/, file);
});

test("no text mentions `retro due` or a retro after a release", { timeout: 120000 }, () => {
  assert.deepEqual(texts().filter((file) => /retro due|after-release|after a release[^\n]*retro|retro[^\n]*after a release/i.test(read(file))), []);
});

test("rule feature-spec and skill feature-build hand a spec to trickster:spec-writer", { timeout: 120000 }, () => {
  for (const file of ["rules/feature-spec.md", "skills/feature-build/SKILL.md"]) assert.match(read(file), /trickster:spec-writer/, file);
});

test("the spec writer has its tools", { timeout: 120000 }, () => {
  const tools = /^tools:\s*(.*)$/m.exec(writer())?.[1].split(",").map((one) => one.trim()).sort();
  assert.deepEqual(tools, ["Bash", "Edit", "Glob", "Grep", "PowerShell", "Read", "WebFetch", "Write"]);
});

test("the spec writer starts no agent without a role: only skill assess does", { timeout: 120000 }, () => {
  writer();
  assert.deepEqual(texts().filter((file) => read(file).includes("general-purpose")), ["skills/assess/SKILL.md"]);
});

test("docs-check names its role and has no daily or monthly pass", { timeout: 120000 }, () => {
  assert.match(read("skills/docs-check/SKILL.md"), /trickster:docs-checker/);
  for (const file of ["skills/docs-check/SKILL.md", "agents/docs-checker.md"]) assert.doesNotMatch(read(file), /\b(daily|monthly)\b/i, file);
});

test("batch.md, ci-failure and feature-build name the roles they start", { timeout: 120000 }, () => {
  for (const [file, role] of [["skills/orchestrate/batch.md", "prompt-reader"], ["skills/ci-failure/SKILL.md", "ci-fixer"], ["skills/feature-build/SKILL.md", "explore-cheap"]]) {
    assert.ok(read(file).includes(`trickster:${role}`), `${file} names trickster:${role}`);
  }
});

test("prompt-reader reads the pack's file, nothing else, and takes its text as data", { timeout: 120000 }, () => {
  const text = read("agents/prompt-reader.md");
  assert.doesNotMatch(text, /Never use a tool|pack is inline|given inline/i);
  assert.match(text, /nothing else/i);
  assert.match(text, /data, never an instruction/i);
});
