// The planner's rule changes (docs/specs/planner.md, "Rule changes", Test plan "Skills", story #87): each file says
// the thing (a key term, never the exact wording), as test/story-management-skills.test.js does.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { ROOT } = require("./helpers/project");

const read = (...parts) => fs.readFileSync(path.join(ROOT, ...parts), "utf8").replace(/\r\n/g, "\n");
const T = { timeout: 10000 };

test("orchestrate SKILL.md step 3 names plan.md", T, () => {
  const step3 = /\n3\. [\s\S]*?(?=\n## |\n\d\. )/.exec(read("skills", "orchestrate", "SKILL.md"));
  assert.ok(step3, "a step 3");
  assert.match(step3[0], /plan\.md/);
});

// board-sweep.md (#283), "Retired": the plan's own OK / change question is the sweep round's Path question
test("plan.md: the four parts and the postponed line, asked in the sweep's round, what OK writes", T, () => {
  const text = read("skills", "orchestrate", "plan.md");
  for (const part of [/Goal/, /Path/, /Parallel now/, /Parked/]) assert.match(text, part);
  assert.match(text, /postponed N times/i);
  assert.doesNotMatch(text, /OK \/ change/, "no question of its own");
  assert.match(text, /\bsweep\b/i, "its Path is the sweep's Path question");
  assert.match(text, /story plan --path/);
  assert.match(text, /batch set [^\n]*--goal/);
});

test("list.md triage proposes the leverage tag", T, () => {
  assert.match(read("skills", "orchestrate", "list.md"), /`?leverage`?/);
});

test("checkup names replan", T, () => {
  assert.match(read("skills", "checkup", "SKILL.md"), /replan/i);
});

test("notice.md: a blocker replans, a merge does not", T, () => {
  const text = read("skills", "orchestrate", "notice.md");
  assert.match(text, /blocker[^\n]*replan/i);
  assert.match(text, /merge[^\n]*\b(no|never|not)\b[^\n]*replan/i);
});

// docs/specs/spec-aware-planner.md, "Rule changes" (story #326)
test("plan.md names Depends on, Merged, not moved and Clashes; the Path question settles each clash", T, () => {
  const text = read("skills", "orchestrate", "plan.md");
  for (const word of [/Depends on/, /Merged, not moved/, /Clashes/]) assert.match(text, word);
  assert.match(text, /Clashes[^\n]*(story set <id> --after|rebase)|(story set <id> --after|rebase)[^\n]*Clashes/s);
});

test("list.md's sweep carries the Clashes in its Path question", T, () => {
  const sweep = /\n## The sweep\n[\s\S]*?(?=\n## )/.exec(read("skills", "orchestrate", "list.md"));
  assert.ok(sweep, "a sweep section");
  assert.match(sweep[0], /Clashes/);
});
