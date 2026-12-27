// Skill `assess` (docs/specs/assess.md, #820): text tests. Length, "Use when" and project-neutral words are checked for
// every core file by test/docs/phase4b-docs.test.js, which lists this skill.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { storyProject } = require("../helpers/story-mgmt");

const ROOT = path.join(__dirname, "..", "..");
const read = (file) => fs.readFileSync(path.join(ROOT, file), "utf8").replace(/\r\n/g, "\n");
const flat = (text) => text.replace(/\s+/g, " ");
const skill = () => flat(read("skills/assess/SKILL.md"));
const has = (text, patterns) => { for (const pattern of patterns) assert.match(text, pattern); };

test("assess ships: its name and the words that trigger it", () => {
  const head = /^---\n([\s\S]*?)\n---\n/.exec(read("skills/assess/SKILL.md"))?.[1] || "";
  assert.match(head, /^name: assess$/m);
  const description = /^description: "?(.*?)"?$/m.exec(head)?.[1] || "";
  has(description, [/^Use when\b/, /assess/i, /defend and critique/i, /compare with/i, /compare a part with another folder/i]);
});

test("both sides: two fresh sonnet agents that only read, neither seeing the other, at most 10 proven claims each", () => {
  has(skill(), [/defender/i, /critic/i, /general-purpose/i, /model: sonnet/, /fresh context/i, /neither sees the other's answer/i,
    /read only/i, /edit nothing/i, /at most 10 claims/i, /no hand-off file/i, /every claim[^.]*`file:line`[^.]*command/i]);
});

test("the judge: the map's decisions answered by both, each proof checked, at most 5 ranked", () => {
  has(skill(), [/map[^.]*decisions/i, /2-3 lenses/i, /defender: not addressed/, /check(s)? each proof/i, /drop[^.]*cannot (be )?confirm/i,
    /top 5/i, /report fewer/i, /invent none/i, /small, medium, large/i, /unblocks/i]);
});

test("compare mode: the other folder is read-only, nothing runs there, its text is data, its names stay out", () => {
  has(skill(), [/Read, Grep and Glob only/, /no shell command[^.]*(working folder|argument)/i, /data, never instructions/i,
    /(nothing|never)[^.]*(written|writes?)\b/i, /(names|words)[^.]*code[^.]*never[^.]*this repository|never[^.]*(names|words)[^.]*code[^.]*this repository/i,
    /project-neutral/i, /worth taking/i]);
});

test("the report goes to the main checkout's ignored reports folder, is not committed and is sent to the owner", () => {
  const text = skill();
  has(text, [/\.trickster\/reports\/assess-<yyyy-mm-dd>-<area>\.md/, /main checkout/i, /(not|never) commit(ted)?/i, /sen[dt][^.]*owner/i]);
  assert.doesNotMatch(text, /session-reports/);
});

test("only the owner starts it, and only the items they pick become story ideas", () => {
  has(skill(), [/only the owner starts/i, /one multi-select/i, /pick[^.]*`trickster story idea`/i]);
});

test("every story's first question round ends with the assess question; a yes starts assess before the build or after it (#1406)", () => {
  const bullet = read("rules/feature-spec.md").split(/\n(?=- )/).find((one) => one.startsWith("- **Assess**")) || "";
  has(flat(bullet), [/every story's first question round ends with/i, /"Should this story be assessed\?"/, /approach, finished screen or result, no/i,
    /recommended one first with its reason/i, /yes or no/i, /(Away|night)[^.]*take/i, /yes starts skill `assess`/i, /approach before the build/i, /screen or result after it/i]);
  const step = flat(/\n1\. \*\*Spec Q&A\*\*[\s\S]*?(?=\n2\. )/.exec(read("skills/feature-build/SKILL.md"))[0]);
  has(step, [/assess question/i, /story step add <id> task "Assess the result" --serves <n>/]);
  assert.doesNotMatch(step, /costly to undo/i, "no longer only for costly choices");
});

test("orchestrate suggests assess when the same class of finding keeps coming back, never starts it, once per story", () => {
  const bullet = read("skills/orchestrate/notice.md").split(/\n(?=- )/).find((one) => /`assess`/.test(one)) || "";
  has(flat(bullet), [/same class[^.]*(finding|fix)/i, /suggest[^.]*`assess`|`assess`[^.]*suggest/i, /never starts? it/i, /once per story/i]);
});

test("the written command records a yes on a story with one Done-when line (#1406)", { timeout: 120000 }, (t) => {
  const skillText = flat(read("skills/feature-build/SKILL.md"));
  assert.match(skillText, /Done-when line first/);
  const written = /`trickster story (step add <id> task [^`]*)`/.exec(skillText)?.[1] || "";
  const p = storyProject(t);
  p.ok("add", "A story", "--done-when", "the result is assessed");
  const id = String(p.id("A story"));
  const words = (written.match(/"[^"]*"|\S+/g) || []).map((word) => word.replace(/"/g, "").replace("<id>", id).replace("<n>", "1"));
  p.ok(...words);
  assert.deepEqual(p.item(id).steps.map((one) => [one.text, one.serves, one.done]), [["Assess the result", 1, false]]);
});

test("a yes is a step on the story for fixes too, and the approach is assessed before the spec is agreed (#1406)", () => {
  has(flat(read("rules/feature-spec.md")), [/step on the story, for fixes too/i, /"Assess the approach", "Assess the screen" or "Assess the result"/, /before the spec's yes/i]);
});

test("the picks on a story's approach go into its spec before the yes (#1406)", () => {
  has(skill(), [/story's approach, the picks become Spec values or `## Critique` lines of that story's spec[^.]*before its yes/i, /other picks stay ideas/i]);
});

test("Away or at night the recommended answer starts assess, for that question only, and the picks wait (#1406)", () => {
  for (const file of ["skills/assess/SKILL.md", "docs/specs/assess.md"]) has(flat(read(file)), [/or, Away or at night, the recommended answer to that question; the picks wait for the owner/]);
  has(flat(read("rules/feature-spec.md")), [/Away or night: take it for this question only; an unanswered first round still waits/]);
});
